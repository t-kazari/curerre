from datetime import date, datetime, timedelta
from typing import Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload, selectinload

from app import models, schemas
from app.core.time import utc_now
from app.services.shared.permissions import get_all_subordinate_ids
from app.services.skills import _recalculate_user_skill_no_commit



def save_user_onboarding(
    db: Session,
    user: models.User,
    payload: schemas.OnboardingUpdateRequest,
) -> models.User:
    """オンボーディング設定（目標・メモ・スキル・資格・メンター・ステータス）を1トランザクションで保存"""
    if payload.action not in ("save_progress", "complete", "skip"):
        raise HTTPException(
            status_code=400,
            detail="不正なアクションです（save_progress / complete / skip のいずれかを指定してください）",
        )

    fields_set = payload.model_fields_set

    # 1. プロフィール項目更新
    if "target_job_type_id" in fields_set:
        if payload.target_job_type_id is not None:
            jt = db.query(models.JobType).filter(models.JobType.id == payload.target_job_type_id).first()
            if not jt:
                raise HTTPException(status_code=404, detail="指定された目標職種が見つかりません")
        user.target_job_type_id = payload.target_job_type_id

    if "target_career_notes" in fields_set:
        user.target_career_notes = payload.target_career_notes

    if "is_mentor" in fields_set and payload.is_mentor is not None:
        user.is_mentor = payload.is_mentor

    if "teams_id" in fields_set:
        user.teams_id = payload.teams_id

    # 2. スキルチェック一括同期・レベル再計算
    updated_skill_count = 0
    if payload.skills is not None:
        for skill_entry in payload.skills:
            valid_item_ids = {
                item.id
                for item in db.query(models.SkillItem)
                .filter(models.SkillItem.skill_id == skill_entry.skill_id)
                .all()
            }
            if not valid_item_ids:
                continue

            db.query(models.UserSkillItem).filter(
                models.UserSkillItem.user_id == user.id,
                models.UserSkillItem.skill_item_id.in_(list(valid_item_ids)),
            ).delete(synchronize_session=False)

            dedup_checked = []
            seen_ids = set()
            for iid in skill_entry.checked_item_ids:
                if iid in valid_item_ids and iid not in seen_ids:
                    seen_ids.add(iid)
                    dedup_checked.append(iid)

            for iid in dedup_checked:
                db.add(models.UserSkillItem(user_id=user.id, skill_item_id=iid))

            db.flush()
            _recalculate_user_skill_no_commit(db, user.id, skill_entry.skill_id)
            updated_skill_count += 1

    # 3. 保有資格同期更新（certifications が None の場合は既存資格を維持）
    updated_cert_count = None
    if payload.certifications is not None:
        valid_cert_ids = {c.id for c in db.query(models.Certification.id).all()}
        incoming_map: Dict[int, Optional[object]] = {}
        for cert_item in payload.certifications:
            if cert_item.certification_id not in valid_cert_ids:
                raise HTTPException(
                    status_code=404,
                    detail=f"指定された資格（ID: {cert_item.certification_id}）が見つかりません",
                )
            incoming_map[cert_item.certification_id] = cert_item.acquired_date

        existing_user_certs = (
            db.query(models.UserCertification)
            .filter(models.UserCertification.user_id == user.id)
            .all()
        )
        existing_by_cert_id = {uc.certification_id: uc for uc in existing_user_certs}

        for cert_id, uc in existing_by_cert_id.items():
            if cert_id not in incoming_map:
                db.delete(uc)
            else:
                uc.acquired_date = incoming_map[cert_id]

        for cert_id, acq_date in incoming_map.items():
            if cert_id not in existing_by_cert_id:
                db.add(
                    models.UserCertification(
                        user_id=user.id,
                        certification_id=cert_id,
                        acquired_date=acq_date,
                    )
                )
        updated_cert_count = len(incoming_map)

    # 4. オンボーディングステータス遷移
    if payload.action == "complete":
        user.onboarding_status = "completed"
        user.onboarding_completed_at = utc_now()
        audit_action = "COMPLETE_ONBOARDING"
    elif payload.action == "skip":
        if user.onboarding_status != "completed":
            user.onboarding_status = "skipped"
        audit_action = "SKIP_ONBOARDING"
    else:
        audit_action = "SAVE_ONBOARDING_PROGRESS"

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action=audit_action,
            target_entity="user",
            target_id=user.id,
            details=(
                f"action={payload.action}, status={user.onboarding_status}, "
                f"target_job_type_id={user.target_job_type_id}, "
                f"skills_updated={updated_skill_count}, certs_synced={updated_cert_count}"
            ),
        )
    )

    db.commit()
    db.refresh(user)
    return user


def get_user_next_actions(db: Session, user: models.User) -> schemas.NextActionsResponse:
    """マイダッシュボード上部のネクストアクション・スキル↔コース相互導線用データを1リクエストで集約返却"""
    # 1. オンボーディング進捗サマリ
    checked_skill_rows = (
        db.query(models.SkillItem.skill_id)
        .join(models.UserSkillItem, models.UserSkillItem.skill_item_id == models.SkillItem.id)
        .filter(models.UserSkillItem.user_id == user.id)
        .distinct()
        .all()
    )
    onboarding_summary = schemas.NextActionOnboardingSummary(
        status=user.onboarding_status or "not_started",
        has_target_job_type=user.target_job_type_id is not None,
        checked_skills_count=len(checked_skill_rows),
    )

    # 2. 公開中コース一覧とユーザー進捗取得
    published_courses = (
        db.query(models.Course)
        .options(
            joinedload(models.Course.skill),
            selectinload(models.Course.lessons),
        )
        .filter(
            models.Course.is_published == True,
            models.Course.is_archived == False,
        )
        .order_by(models.Course.sort_order.asc(), models.Course.id.asc())
        .all()
    )

    completed_lesson_ids = {
        r[0]
        for r in db.query(models.UserLessonProgress.lesson_id)
        .filter(
            models.UserLessonProgress.user_id == user.id,
            models.UserLessonProgress.is_completed == True,
        )
        .all()
    }
    course_prog_map = {
        cp.course_id: cp.status
        for cp in db.query(models.UserCourseProgress)
        .filter(models.UserCourseProgress.user_id == user.id)
        .all()
    }

    in_progress_courses: List[schemas.NextActionInProgressCourse] = []
    skill_course_map: Dict[int, List[schemas.NextActionCourseBrief]] = {}
    all_course_briefs: List[schemas.NextActionCourseBrief] = []

    for c in published_courses:
        active_lessons = [l for l in c.lessons if l.is_published is not False]
        total_lessons = len(active_lessons)
        comp_count = sum(1 for l in active_lessons if l.id in completed_lesson_ids)

        raw_status = course_prog_map.get(c.id, "not_started")
        if raw_status == "completed":
            user_status = "completed"
        elif raw_status == "enrolled" or comp_count > 0:
            user_status = "in_progress"
        else:
            user_status = "not_started"

        progress_pct = 100 if user_status == "completed" else (
            int((comp_count / total_lessons) * 100) if total_lessons > 0 else 0
        )

        brief = schemas.NextActionCourseBrief(
            id=c.id,
            title=c.title,
            skill_id=c.skill_id,
            skill_name=c.skill.name if c.skill else None,
            difficulty_level=c.difficulty_level,
            estimated_minutes=c.estimated_minutes,
            user_status=user_status,
        )
        all_course_briefs.append(brief)
        if c.skill_id is not None:
            skill_course_map.setdefault(c.skill_id, []).append(brief)

        if user_status == "in_progress":
            next_lesson = next((l for l in active_lessons if l.id not in completed_lesson_ids), None)
            in_progress_courses.append(
                schemas.NextActionInProgressCourse(
                    course_id=c.id,
                    title=c.title,
                    skill_id=c.skill_id,
                    skill_name=c.skill.name if c.skill else None,
                    difficulty_level=c.difficulty_level,
                    estimated_minutes=c.estimated_minutes,
                    completed_lessons_count=comp_count,
                    total_lessons_count=total_lessons,
                    progress_percentage=progress_pct,
                    next_lesson_id=next_lesson.id if next_lesson else None,
                    next_lesson_title=next_lesson.title if next_lesson else None,
                )
            )

    in_progress_courses.sort(key=lambda x: (-x.progress_percentage, x.course_id))
    in_progress_courses = in_progress_courses[:3]

    # 3. 目標職種に対するスキルギャップ上位3件＆おすすめコース最大3件
    user_skills_map = {
        us.skill_id: us.level
        for us in db.query(models.UserSkill).filter(models.UserSkill.user_id == user.id).all()
    }

    all_gaps: List[schemas.NextActionSkillGap] = []
    if user.target_job_type_id is not None:
        benchmarks = (
            db.query(models.JobTypeSkill)
            .options(joinedload(models.JobTypeSkill.skill))
            .filter(models.JobTypeSkill.job_type_id == user.target_job_type_id)
            .all()
        )
        for bm in benchmarks:
            curr_lvl = user_skills_map.get(bm.skill_id, 1)
            gap = bm.target_level - curr_lvl
            if gap > 0:
                all_gaps.append(
                    schemas.NextActionSkillGap(
                        skill_id=bm.skill_id,
                        skill_name=bm.skill.name if bm.skill else f"Skill #{bm.skill_id}",
                        current_level=curr_lvl,
                        target_level=bm.target_level,
                        gap=gap,
                        related_courses=skill_course_map.get(bm.skill_id, []),
                    )
                )
        all_gaps.sort(key=lambda g: (-g.gap, -g.target_level, g.skill_id))

    skill_gaps = all_gaps[:3]

    recommended_courses: List[schemas.NextActionCourseBrief] = []
    seen_rec_ids = set()
    for g in all_gaps:
        for cb in skill_course_map.get(g.skill_id, []):
            if cb.user_status == "not_started" and cb.id not in seen_rec_ids:
                seen_rec_ids.add(cb.id)
                recommended_courses.append(cb)
                if len(recommended_courses) >= 3:
                    break
        if len(recommended_courses) >= 3:
            break

    # 目標未設定またはギャップ該当コース不足時は未受講コース（初級優先）をフォールバック
    if len(recommended_courses) < 3:
        diff_rank = {"beginner": 0, "intermediate": 1, "advanced": 2}
        fallback_candidates = sorted(
            [cb for cb in all_course_briefs if cb.user_status == "not_started" and cb.id not in seen_rec_ids],
            key=lambda cb: (diff_rank.get(cb.difficulty_level, 9), cb.id),
        )
        for cb in fallback_candidates:
            seen_rec_ids.add(cb.id)
            recommended_courses.append(cb)
            if len(recommended_courses) >= 3:
                break

    # 4. 直近イベント最大3件（開催前）
    now_utc = utc_now()
    upcoming_event_models = (
        db.query(models.StudyEvent)
        .options(
            joinedload(models.StudyEvent.skill),
            selectinload(models.StudyEvent.participants),
        )
        .filter(
            models.StudyEvent.status == "upcoming",
            models.StudyEvent.start_time >= now_utc,
        )
        .order_by(models.StudyEvent.start_time.asc())
        .limit(3)
        .all()
    )
    upcoming_events: List[schemas.NextActionEventItem] = []
    for ev in upcoming_event_models:
        active_participants = [p for p in ev.participants if p.status == "attending"]
        is_part = any(p.user_id == user.id for p in active_participants)
        upcoming_events.append(
            schemas.NextActionEventItem(
                id=ev.id,
                title=ev.title,
                event_type=ev.event_type,
                start_time=ev.start_time,
                end_time=ev.end_time,
                location_type=ev.location_type,
                skill_id=ev.skill_id,
                skill_name=ev.skill.name if ev.skill else None,
                is_participating=is_part,
                participant_count=len(active_participants),
                capacity=ev.capacity,
            )
        )

    # 5. ロール別サマリ
    subordinate_rels = (
        db.query(models.UserSupervisor)
        .options(joinedload(models.UserSupervisor.subordinate))
        .filter(models.UserSupervisor.supervisor_id == user.id)
        .all()
    )
    subordinates_count = len(subordinate_rels)
    incomplete_sub_count = sum(
        1
        for rel in subordinate_rels
        if rel.subordinate and (rel.subordinate.onboarding_status or "not_started") != "completed"
    )

    draft_courses_count = 0
    pending_drafts_count = 0
    if user.role in ("admin", "manager"):
        draft_courses_count = (
            db.query(models.Course)
            .filter(models.Course.is_published == False, models.Course.is_archived == False)
            .count()
        )
        draft_articles_count = (
            db.query(models.Article)
            .filter(models.Article.is_published == False)
            .count()
        )
        private_snippets_count = (
            db.query(models.CodeSnippet)
            .filter(models.CodeSnippet.is_public == False)
            .count()
        )
        pending_drafts_count = draft_articles_count + private_snippets_count + draft_courses_count
    elif user.role == "creator" or user.is_mentor:
        draft_courses_count = (
            db.query(models.Course)
            .filter(
                models.Course.author_id == user.id,
                models.Course.is_published == False,
                models.Course.is_archived == False,
            )
            .count()
        )

    pending_endorsements_count = 0
    if user.role == "admin":
        pending_endorsements_count = (
            db.query(models.SkillEndorsementRequest)
            .filter(models.SkillEndorsementRequest.status == "pending")
            .count()
        )
    elif user.role == "manager" or subordinates_count > 0:
        all_sub_ids = get_all_subordinate_ids(db, user.id)
        if all_sub_ids:
            pending_endorsements_count = (
                db.query(models.SkillEndorsementRequest)
                .filter(
                    models.SkillEndorsementRequest.status == "pending",
                    models.SkillEndorsementRequest.user_id.in_(list(all_sub_ids)),
                )
                .count()
            )

    overloaded_members_count = 0
    releasing_soon_count = 0
    if user.role in ("admin", "manager", "sales"):
        today = date.today()
        releasing_cutoff = today + timedelta(days=60)
        active_assignments = (
            db.query(
                models.ProjectAssignment.user_id,
                models.ProjectAssignment.allocation_percentage,
                models.ProjectAssignment.end_date,
            )
            .filter(models.ProjectAssignment.status == "active")
            .all()
        )
        alloc_by_user: Dict[int, int] = {}
        for uid, alloc_pct, end_dt in active_assignments:
            alloc_by_user[uid] = alloc_by_user.get(uid, 0) + (alloc_pct or 0)
            if end_dt is not None and today <= end_dt <= releasing_cutoff:
                releasing_soon_count += 1
        overloaded_members_count = sum(1 for total in alloc_by_user.values() if total > 100)

    unassigned_supervisor_users_count = 0
    if user.role in ("admin", "manager"):
        assigned_sub_ids = [
            r[0]
            for r in db.query(models.UserSupervisor.subordinate_id).distinct().all()
        ]
        unassigned_q = db.query(models.User).filter(
            models.User.is_active == True,
            models.User.role != "admin",
        )
        if assigned_sub_ids:
            unassigned_q = unassigned_q.filter(~models.User.id.in_(assigned_sub_ids))
        unassigned_supervisor_users_count = unassigned_q.count()

    role_summary = schemas.NextActionRoleSummary(
        role=user.role,
        subordinates_count=subordinates_count,
        incomplete_onboarding_subordinates_count=incomplete_sub_count,
        draft_courses_count=draft_courses_count,
        pending_drafts_count=pending_drafts_count,
        pending_endorsements_count=pending_endorsements_count,
        overloaded_members_count=overloaded_members_count,
        releasing_soon_count=releasing_soon_count,
        unassigned_supervisor_users_count=unassigned_supervisor_users_count,
    )

    return schemas.NextActionsResponse(
        onboarding=onboarding_summary,
        in_progress_courses=in_progress_courses,
        recommended_courses=recommended_courses,
        upcoming_events=upcoming_events,
        skill_gaps=skill_gaps,
        skill_course_map=skill_course_map,
        role_summary=role_summary,
    )
