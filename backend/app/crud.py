from typing import List, Optional, Dict, Set
from datetime import date, datetime, timedelta
import json
import re
from fastapi import HTTPException
from sqlalchemy import or_, desc, asc
from sqlalchemy.orm import Session, joinedload, selectinload
from . import models, schemas


def calculate_and_save_user_skill(db: Session, user_id: int, skill_id: int) -> models.UserSkill:
    # ユーザーがこのスキルでチェックしたアイテム群
    checked_items = (
        db.query(models.SkillItem)
        .join(models.UserSkillItem, models.UserSkillItem.skill_item_id == models.SkillItem.id)
        .filter(
            models.UserSkillItem.user_id == user_id,
            models.SkillItem.skill_id == skill_id,
        )
        .all()
    )
    total_point = sum(item.point for item in checked_items)

    # 閾値を取得
    thresholds = (
        db.query(models.SkillThreshold)
        .filter(models.SkillThreshold.skill_id == skill_id)
        .order_by(models.SkillThreshold.level.asc())
        .all()
    )

    level = 1
    if thresholds:
        for th in thresholds:
            if th.min_point <= total_point:
                level = th.level
    else:
        # デフォルトフォールバック
        if total_point >= 101:
            level = 5
        elif total_point >= 61:
            level = 4
        elif total_point >= 31:
            level = 3
        elif total_point >= 11:
            level = 2
        else:
            level = 1

    user_skill = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == user_id, models.UserSkill.skill_id == skill_id)
        .first()
    )

    prev_level = user_skill.level if user_skill else 1
    prev_point = user_skill.total_point if user_skill else 0

    if not user_skill:
        user_skill = models.UserSkill(
            user_id=user_id,
            skill_id=skill_id,
            total_point=total_point,
            level=level,
        )
        db.add(user_skill)
    else:
        user_skill.total_point = total_point
        user_skill.level = level

    # スキルレベルまたはポイントに変動があった場合、履歴テーブルに追記
    if prev_level != level or prev_point != total_point:
        history = models.UserSkillHistory(
            user_id=user_id,
            skill_id=skill_id,
            previous_level=prev_level,
            new_level=level,
            previous_point=prev_point,
            new_point=total_point,
        )
        db.add(history)

    db.commit()
    db.refresh(user_skill)
    return user_skill


def check_access_permission(db: Session, target_user_id: int, viewer_user_id: int) -> bool:
    if target_user_id == viewer_user_id:
        return True

    viewer = db.query(models.User).filter(models.User.id == viewer_user_id).first()
    if not viewer:
        return False

    # 管理者および管理職は全ユーザーの詳細を閲覧可能
    if viewer.role in ["admin", "manager"]:
        return True

    # viewerがtargetの上司関係にあるか確認
    is_supervisor = (
        db.query(models.UserSupervisor)
        .filter(
            models.UserSupervisor.subordinate_id == target_user_id,
            models.UserSupervisor.supervisor_id == viewer_user_id,
        )
        .first()
    )
    if is_supervisor:
        return True

    return False


def get_all_supervisor_ids(db: Session, subordinate_id: int) -> Set[int]:
    """循環参照対策付き BFS で対象ユーザーの全階層上長IDを再帰取得（SQLite / PostgreSQL 16 両対応）"""
    visited: Set[int] = set()
    frontier: Set[int] = {subordinate_id}
    while frontier:
        rows = (
            db.query(models.UserSupervisor.supervisor_id)
            .filter(models.UserSupervisor.subordinate_id.in_(list(frontier)))
            .all()
        )
        next_frontier = {r[0] for r in rows} - visited - {subordinate_id}
        visited.update(next_frontier)
        frontier = next_frontier
    return visited


def get_all_subordinate_ids(db: Session, supervisor_id: int) -> Set[int]:
    """循環参照対策付き逆方向 BFS で閲覧者配下の全階層部下IDを一括取得（/api/talent N+1 防止用）"""
    visited: Set[int] = set()
    frontier: Set[int] = {supervisor_id}
    while frontier:
        rows = (
            db.query(models.UserSupervisor.subordinate_id)
            .filter(models.UserSupervisor.supervisor_id.in_(list(frontier)))
            .all()
        )
        next_frontier = {r[0] for r in rows} - visited - {supervisor_id}
        visited.update(next_frontier)
        frontier = next_frontier
    return visited


def is_recursive_supervisor(db: Session, subordinate_id: int, potential_supervisor_id: int) -> bool:
    """potential_supervisor_id が subordinate_id の直属または上位階層の上長であるかを判定"""
    if subordinate_id == potential_supervisor_id:
        return False
    return potential_supervisor_id in get_all_supervisor_ids(db, subordinate_id)


def check_career_sheet_view_permission(
    db: Session,
    target_user_id: int,
    viewer_user_id: int,
    viewer: Optional[models.User] = None,
    viewer_all_subordinate_ids: Optional[Set[int]] = None,
) -> bool:
    """業務経歴書の閲覧・出力権限チェック（本人 / admin / manager / sales / 全階層上長）"""
    if target_user_id == viewer_user_id:
        return True
    v = viewer or db.query(models.User).filter(models.User.id == viewer_user_id).first()
    if not v:
        return False
    if v.role in ("admin", "manager", "sales"):
        return True
    if viewer_all_subordinate_ids is not None:
        return target_user_id in viewer_all_subordinate_ids
    return is_recursive_supervisor(db, subordinate_id=target_user_id, potential_supervisor_id=viewer_user_id)


def check_career_sheet_edit_permission(
    db: Session,
    target_user_id: int,
    viewer_user_id: int,
    viewer: Optional[models.User] = None,
) -> bool:
    """業務経歴書の編集権限チェック（本人のみ + 管理者 admin 代理編集可。sales/上長/managerは403）"""
    if target_user_id == viewer_user_id:
        return True
    v = viewer or db.query(models.User).filter(models.User.id == viewer_user_id).first()
    return bool(v and v.role == "admin")


def get_user_profile(
    db: Session,
    target_user_id: int,
    viewer_user_id: int,
    viewer_user: Optional[models.User] = None,
    viewer_all_subordinate_ids: Optional[Set[int]] = None,
    preloaded_assignment_summaries: Optional[Dict[int, schemas.UserAssignmentSummary]] = None,
) -> Optional[schemas.UserPublicProfile]:
    # Eager Loading による N+1 クエリ解消
    target_user = (
        db.query(models.User)
        .options(
            joinedload(models.User.target_job_type),
            joinedload(models.User.user_certifications).joinedload(models.UserCertification.certification),
            joinedload(models.User.supervisors).joinedload(models.UserSupervisor.supervisor),
            joinedload(models.User.subordinates).joinedload(models.UserSupervisor.subordinate),
            joinedload(models.User.received_gratitudes).joinedload(models.MentorGratitude.sender),
            joinedload(models.User.earned_badges).joinedload(models.UserBadge.badge),
            selectinload(models.User.user_skills),
        )
        .filter(models.User.id == target_user_id)
        .first()
    )
    if not target_user:
        return None

    has_full_access = check_access_permission(db, target_user_id, viewer_user_id)
    can_view_career_sheet = check_career_sheet_view_permission(
        db,
        target_user_id=target_user_id,
        viewer_user_id=viewer_user_id,
        viewer=viewer_user,
        viewer_all_subordinate_ids=viewer_all_subordinate_ids,
    )
    if viewer_user is None:
        viewer_user = db.query(models.User).filter(models.User.id == viewer_user_id).first()
    is_mgr_viewer = viewer_user is not None and is_project_manager_role(viewer_user)
    can_view_assignment_summary = (target_user_id == viewer_user_id) or is_mgr_viewer
    if can_view_assignment_summary:
        if preloaded_assignment_summaries is not None and is_mgr_viewer:
            assignment_summary = preloaded_assignment_summaries.get(
                target_user_id,
                schemas.UserAssignmentSummary(),
            )
        else:
            assignment_summary = get_user_assignment_summary(
                db,
                target_user_id,
                include_importance=is_mgr_viewer,
            )
    else:
        assignment_summary = None

    # 資格情報
    certifications = []
    for uc in target_user.user_certifications:
        certifications.append(
            schemas.UserCertificationResponse(
                id=uc.id,
                certification_id=uc.certification_id,
                name=uc.certification.name,
                issuer=uc.certification.issuer,
                acquired_date=uc.acquired_date,
            )
        )

    # スキルサマリを一括ロード
    all_skills = (
        db.query(models.Skill)
        .options(
            joinedload(models.Skill.category),
            selectinload(models.Skill.items),
        )
        .all()
    )
    user_skills_dict = {us.skill_id: us for us in target_user.user_skills}
    checked_items_set = {
        usi.skill_item_id
        for usi in db.query(models.UserSkillItem).filter(models.UserSkillItem.user_id == target_user_id).all()
    }

    skills_summary = []
    for skill in all_skills:
        us = user_skills_dict.get(skill.id)
        level = us.level if us else 1
        total_point = us.total_point if us else 0

        skill_item_ids = [item.id for item in skill.items]
        user_checked = [iid for iid in skill_item_ids if iid in checked_items_set]

        skills_summary.append(
            schemas.UserSkillSummary(
                skill_id=skill.id,
                skill_name=skill.name,
                category_id=skill.category_id,
                category_name=skill.category.name if skill.category else "",
                level=level,
                # フルアクセス権がある場合のみ生データと素点を開示
                total_point=total_point if has_full_access else None,
                checked_item_ids=user_checked if has_full_access else None,
            )
        )

    # 上司・部下一覧
    supervisors = []
    for rel in target_user.supervisors:
        sup = rel.supervisor
        supervisors.append(
            schemas.SupervisorSimpleResponse(
                id=sup.id, name=sup.name, email=sup.email, department=sup.department, role=sup.role, is_mentor=sup.is_mentor
            )
        )

    subordinates = []
    for rel in target_user.subordinates:
        sub = rel.subordinate
        subordinates.append(
            schemas.SupervisorSimpleResponse(
                id=sub.id, name=sub.name, email=sub.email, department=sub.department, role=sub.role, is_mentor=sub.is_mentor
            )
        )

    # 感謝バッジ一覧
    gratitudes = []
    for g in target_user.received_gratitudes:
        gratitudes.append(
            schemas.MentorGratitudeResponse(
                id=g.id,
                sender_id=g.sender_id,
                sender_name=g.sender.name if g.sender else "匿名社員",
                mentor_id=g.mentor_id,
                badge_type=g.badge_type,
                message=g.message,
                created_at=g.created_at,
            )
        )

    # 認定バッジ一覧
    badges = []
    for ub in target_user.earned_badges:
        if ub.badge:
            badges.append(
                schemas.UserBadgeResponse(
                    id=ub.id,
                    badge_id=ub.badge_id,
                    badge=schemas.BadgeResponse.from_orm(ub.badge),
                    earned_at=ub.earned_at,
                )
            )

    return schemas.UserPublicProfile(
        id=target_user.id,
        name=target_user.name,
        email=target_user.email,
        role=target_user.role,
        department=target_user.department,
        target_job_type_id=target_user.target_job_type_id,
        target_job_type_name=target_user.target_job_type.name if target_user.target_job_type else None,
        target_career_notes=target_user.target_career_notes,
        is_mentor=target_user.is_mentor,
        teams_id=target_user.teams_id,
        onboarding_status=target_user.onboarding_status or "not_started",
        onboarding_completed_at=target_user.onboarding_completed_at,
        certifications=certifications,
        skills=skills_summary,
        has_full_access=has_full_access,
        can_view_career_sheet=can_view_career_sheet,
        supervisors=supervisors,
        subordinates=subordinates,
        received_gratitudes=gratitudes,
        earned_badges=badges,
        assignment_summary=assignment_summary,
    )


def record_audit_log(
    db: Session,
    operator_id: Optional[int],
    action: str,
    target_entity: str,
    target_id: Optional[int],
    details: Optional[str] = None,
):
    log = models.AuditLog(
        operator_id=operator_id,
        action=action,
        target_entity=target_entity,
        target_id=target_id,
        details=details,
    )
    db.add(log)
    db.commit()


def get_analytics_summary(db: Session) -> schemas.AnalyticsSummaryResponse:
    users = (
        db.query(models.User)
        .options(
            joinedload(models.User.target_job_type),
            selectinload(models.User.user_skills),
        )
        .all()
    )
    skills = db.query(models.Skill).options(joinedload(models.Skill.category)).all()
    job_types = db.query(models.JobType).options(selectinload(models.JobType.benchmarks)).all()

    total_employees = len(users)
    total_mentors = sum(1 for u in users if u.is_mentor)
    total_gratitude_badges = db.query(models.MentorGratitude).count()

    # 1. スキル分布集計
    skill_distributions = []
    user_skills = db.query(models.UserSkill).all()
    skill_user_map: Dict[int, List[models.UserSkill]] = {}
    for us in user_skills:
        skill_user_map.setdefault(us.skill_id, []).append(us)

    for s in skills:
        us_list = skill_user_map.get(s.id, [])
        level_counts = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
        # 未登録者はLv.1扱い
        registered_uids = {us.user_id for us in us_list}
        unregistered_count = total_employees - len(registered_uids)
        level_counts[1] += unregistered_count

        total_lvl = 1 * unregistered_count
        for us in us_list:
            level_counts[us.level] = level_counts.get(us.level, 0) + 1
            total_lvl += us.level

        avg_lvl = round(total_lvl / total_employees, 2) if total_employees > 0 else 1.0
        skill_distributions.append(
            schemas.SkillDistribution(
                skill_name=s.name,
                category_name=s.category.name if s.category else "",
                avg_level=avg_lvl,
                level_counts=level_counts,
            )
        )

    # 2. 職種別充足率（Capability Readiness）集計
    job_capabilities = []
    for jt in job_types:
        aspiring_users = [u for u in users if u.target_job_type_id == jt.id]
        aspiring_count = len(aspiring_users)

        if aspiring_count == 0 or not jt.benchmarks:
            avg_readiness = 0.0
        else:
            total_readiness = 0.0
            for u in aspiring_users:
                u_skill_map = {us.skill_id: us.level for us in u.user_skills}
                bench_scores = []
                for bm in jt.benchmarks:
                    current_lvl = u_skill_map.get(bm.skill_id, 1)
                    # 目標Lvに対する比率（最大100%）
                    ratio = min(1.0, current_lvl / bm.target_level)
                    bench_scores.append(ratio)
                user_readiness = (sum(bench_scores) / len(bench_scores)) * 100 if bench_scores else 0
                total_readiness += user_readiness
            avg_readiness = round(total_readiness / aspiring_count, 1)

        job_capabilities.append(
            schemas.JobTypeCapability(
                job_type_name=jt.name,
                aspiring_count=aspiring_count,
                avg_readiness_pct=avg_readiness,
            )
        )

    # 3. 部署別スキル平均（カテゴリ別）
    dept_map: Dict[str, Dict[str, List[int]]] = {}
    for u in users:
        dept = u.department or "未配属"
        dept_map.setdefault(dept, {})
        for s in skills:
            cat_name = s.category.name if s.category else "その他"
            us = next((x for x in u.user_skills if x.skill_id == s.id), None)
            lvl = us.level if us else 1
            dept_map[dept].setdefault(cat_name, []).append(lvl)

    dept_skill_averages: Dict[str, Dict[str, float]] = {}
    for dept, cats in dept_map.items():
        dept_skill_averages[dept] = {}
        for cat_name, lvls in cats.items():
            dept_skill_averages[dept][cat_name] = round(sum(lvls) / len(lvls), 2) if lvls else 1.0

    return schemas.AnalyticsSummaryResponse(
        total_employees=total_employees,
        total_mentors=total_mentors,
        total_gratitude_badges=total_gratitude_badges,
        skill_distributions=skill_distributions,
        job_capabilities=job_capabilities,
        department_skill_averages=dept_skill_averages,
    )


def get_analytics_dashboard(db: Session) -> schemas.AnalyticsDashboardResponse:
    # --- 1. 組織・スキル分析 (OrganizationAnalytics) ---
    users = (
        db.query(models.User)
        .options(
            joinedload(models.User.target_job_type),
            selectinload(models.User.user_skills),
        )
        .all()
    )
    skills = db.query(models.Skill).options(joinedload(models.Skill.category)).all()
    job_types = db.query(models.JobType).options(selectinload(models.JobType.benchmarks)).all()

    total_employees = len(users)
    total_mentors = sum(1 for u in users if u.is_mentor)
    total_gratitude_badges = db.query(models.MentorGratitude).count()

    # スキル分布集計
    skill_distributions = []
    user_skills = db.query(models.UserSkill).all()
    skill_user_map: Dict[int, List[models.UserSkill]] = {}
    for us in user_skills:
        skill_user_map.setdefault(us.skill_id, []).append(us)

    for s in skills:
        us_list = skill_user_map.get(s.id, [])
        level_counts = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
        registered_uids = {us.user_id for us in us_list}
        unregistered_count = total_employees - len(registered_uids)
        level_counts[1] += unregistered_count

        total_lvl = 1 * unregistered_count
        for us in us_list:
            level_counts[us.level] = level_counts.get(us.level, 0) + 1
            total_lvl += us.level

        avg_lvl = round(total_lvl / total_employees, 2) if total_employees > 0 else 1.0
        skill_distributions.append(
            schemas.SkillDistribution(
                skill_name=s.name,
                category_name=s.category.name if s.category else "",
                avg_level=avg_lvl,
                level_counts=level_counts,
            )
        )

    # 職種別充足率集計
    user_readiness_map: Dict[int, float] = {}
    job_capabilities = []
    for jt in job_types:
        aspiring_users = [u for u in users if u.target_job_type_id == jt.id]
        aspiring_count = len(aspiring_users)

        if aspiring_count == 0 or not jt.benchmarks:
            avg_readiness = 0.0
        else:
            total_readiness = 0.0
            for u in aspiring_users:
                u_skill_map = {us.skill_id: us.level for us in u.user_skills}
                bench_scores = []
                for bm in jt.benchmarks:
                    current_lvl = u_skill_map.get(bm.skill_id, 1)
                    ratio = min(1.0, current_lvl / bm.target_level)
                    bench_scores.append(ratio)
                u_rd = (sum(bench_scores) / len(bench_scores)) * 100 if bench_scores else 0.0
                user_readiness_map[u.id] = u_rd
                total_readiness += u_rd
            avg_readiness = round(total_readiness / aspiring_count, 1)

        job_capabilities.append(
            schemas.JobTypeCapability(
                job_type_name=jt.name,
                aspiring_count=aspiring_count,
                avg_readiness_pct=avg_readiness,
            )
        )

    # 部署別スキル平均 & 部署別充足率
    dept_users_map: Dict[str, List[models.User]] = {}
    dept_map: Dict[str, Dict[str, List[int]]] = {}
    for u in users:
        dept = u.department or "未配属"
        dept_users_map.setdefault(dept, []).append(u)
        dept_map.setdefault(dept, {})
        for s in skills:
            cat_name = s.category.name if s.category else "その他"
            us = next((x for x in u.user_skills if x.skill_id == s.id), None)
            lvl = us.level if us else 1
            dept_map[dept].setdefault(cat_name, []).append(lvl)

    dept_skill_averages: Dict[str, Dict[str, float]] = {}
    for dept, cats in dept_map.items():
        dept_skill_averages[dept] = {}
        for cat_name, lvls in cats.items():
            dept_skill_averages[dept][cat_name] = round(sum(lvls) / len(lvls), 2) if lvls else 1.0

    department_readiness: List[schemas.DepartmentReadiness] = []
    for dept, d_users in dept_users_map.items():
        readiness_values = [user_readiness_map.get(u.id, 0.0) for u in d_users if u.target_job_type_id is not None]
        avg_dept_rd = round(sum(readiness_values) / len(readiness_values), 1) if readiness_values else 0.0
        department_readiness.append(
            schemas.DepartmentReadiness(
                department_name=dept,
                member_count=len(d_users),
                avg_readiness_pct=avg_dept_rd,
                category_averages=dept_skill_averages.get(dept, {}),
            )
        )
    department_readiness.sort(key=lambda x: x.member_count, reverse=True)

    org_analytics = schemas.OrganizationAnalytics(
        total_employees=total_employees,
        total_mentors=total_mentors,
        total_gratitude_badges=total_gratitude_badges,
        skill_distributions=skill_distributions,
        job_capabilities=job_capabilities,
        department_readiness=department_readiness,
        department_skill_averages=dept_skill_averages,
    )

    # --- 2. 学習・LMS分析 (LearningAnalytics) ---
    all_course_progress = db.query(models.UserCourseProgress).all()
    total_enrollments = len(all_course_progress)
    total_completions = sum(1 for p in all_course_progress if p.status == "completed")
    overall_completion_rate_pct = round((total_completions / total_enrollments) * 100, 1) if total_enrollments > 0 else 0.0
    total_badges_earned = db.query(models.UserBadge).count()

    courses = (
        db.query(models.Course)
        .options(
            selectinload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
            selectinload(models.Course.user_progresses),
            joinedload(models.Course.badge),
            joinedload(models.Course.skill),
        )
        .filter(models.Course.is_archived == False)
        .all()
    )

    badge_earned_counts: Dict[int, int] = {}
    user_badges = db.query(models.UserBadge).all()
    for ub in user_badges:
        badge_earned_counts[ub.badge_id] = badge_earned_counts.get(ub.badge_id, 0) + 1

    course_rankings: List[schemas.CourseLearningAnalytics] = []
    course_completion_pct_map: Dict[int, float] = {}

    for c in courses:
        c_enrolled = len(c.user_progresses)
        c_completed = sum(1 for p in c.user_progresses if p.status == "completed")
        c_rate = round((c_completed / c_enrolled) * 100, 1) if c_enrolled > 0 else 0.0
        course_completion_pct_map[c.id] = c_rate

        track_title = c.track_associations[0].track.title if c.track_associations and c.track_associations[0].track else "単体コース"
        b_count = badge_earned_counts.get(c.badge.id, 0) if c.badge else 0

        course_rankings.append(
            schemas.CourseLearningAnalytics(
                course_id=c.id,
                course_title=c.title,
                track_title=track_title,
                skill_name=c.skill.name if c.skill else None,
                difficulty_level=c.difficulty_level,
                enrolled_count=c_enrolled,
                completed_count=c_completed,
                completion_rate_pct=c_rate,
                badge_name=c.badge.name if c.badge else None,
                badge_awarded_count=b_count,
            )
        )
    course_rankings.sort(key=lambda x: (x.enrolled_count, x.completed_count), reverse=True)

    tracks = (
        db.query(models.LearningTrack)
        .options(
            selectinload(models.LearningTrack.track_courses)
        )
        .filter(models.LearningTrack.is_published == True)
        .all()
    )
    track_analytics: List[schemas.LearningTrackAnalytics] = []
    for t in tracks:
        c_ids = [tc.course_id for tc in t.track_courses]
        c_rates = [course_completion_pct_map.get(cid, 0.0) for cid in c_ids]
        avg_track_rate = round(sum(c_rates) / len(c_rates), 1) if c_rates else 0.0
        track_analytics.append(
            schemas.LearningTrackAnalytics(
                track_id=t.id,
                track_title=t.title,
                courses_count=len(c_ids),
                avg_completion_pct=avg_track_rate,
            )
        )

    learning_analytics = schemas.LearningAnalytics(
        total_enrollments=total_enrollments,
        total_completions=total_completions,
        overall_completion_rate_pct=overall_completion_rate_pct,
        total_badges_earned=total_badges_earned,
        course_rankings=course_rankings,
        track_analytics=track_analytics,
    )

    # --- 3. ナレッジ・社内表彰分析 (KnowledgeAnalytics) ---
    articles = (
        db.query(models.Article)
        .options(
            joinedload(models.Article.author),
            joinedload(models.Article.skill),
            selectinload(models.Article.likes),
        )
        .filter(models.Article.is_published == True)
        .all()
    )
    snippets = (
        db.query(models.CodeSnippet)
        .filter(models.CodeSnippet.is_public == True)
        .all()
    )

    total_articles = len(articles)
    total_snippets = len(snippets)
    total_likes = db.query(models.ArticleLike).count()
    total_views = sum(a.views_count for a in articles)

    # ユーザーごとのナレッジ集計
    user_article_count: Dict[int, int] = {}
    user_views_count: Dict[int, int] = {}
    user_likes_received: Dict[int, int] = {}
    for a in articles:
        user_article_count[a.author_id] = user_article_count.get(a.author_id, 0) + 1
        user_views_count[a.author_id] = user_views_count.get(a.author_id, 0) + a.views_count
        user_likes_received[a.author_id] = user_likes_received.get(a.author_id, 0) + len(a.likes)

    user_snippet_count: Dict[int, int] = {}
    for s in snippets:
        user_snippet_count[s.author_id] = user_snippet_count.get(s.author_id, 0) + 1

    contributors: List[schemas.KnowledgeContributor] = []
    for u in users:
        art_count = user_article_count.get(u.id, 0)
        snip_count = user_snippet_count.get(u.id, 0)
        likes_rec = user_likes_received.get(u.id, 0)
        views_rec = user_views_count.get(u.id, 0)
        score = (art_count * 10) + (likes_rec * 2) + (snip_count * 5)
        
        contributors.append(
            schemas.KnowledgeContributor(
                user_id=u.id,
                name=u.name,
                department=u.department,
                role=u.role,
                articles_count=art_count,
                snippets_count=snip_count,
                likes_received=likes_rec,
                views_received=views_rec,
                contribution_score=score,
                rank=0,
            )
        )

    contributors.sort(
        key=lambda x: (x.contribution_score, x.likes_received, x.articles_count, x.views_received),
        reverse=True
    )
    for idx, c in enumerate(contributors):
        c.rank = idx + 1

    popular_articles_sorted = sorted(articles, key=lambda a: (a.likes_count, a.views_count), reverse=True)[:10]
    popular_articles = [
        schemas.KnowledgeArticlePopular(
            id=a.id,
            title=a.title,
            author_name=a.author.name if a.author else "不明",
            skill_name=a.skill.name if a.skill else None,
            likes_count=a.likes_count,
            views_count=a.views_count,
            created_at=a.created_at,
        )
        for a in popular_articles_sorted
    ]

    mvp_author_user = max(contributors, key=lambda c: c.articles_count) if any(c.articles_count > 0 for c in contributors) else None
    mvp_likes_user = max(contributors, key=lambda c: c.likes_received) if any(c.likes_received > 0 for c in contributors) else None
    mvp_snippet_user = max(contributors, key=lambda c: c.snippets_count) if any(c.snippets_count > 0 for c in contributors) else None

    knowledge_analytics = schemas.KnowledgeAnalytics(
        total_articles=total_articles,
        total_snippets=total_snippets,
        total_likes=total_likes,
        total_views=total_views,
        top_contributors=contributors,
        popular_articles=popular_articles,
        mvp_author_name=mvp_author_user.name if mvp_author_user else None,
        mvp_likes_name=mvp_likes_user.name if mvp_likes_user else None,
        mvp_snippet_name=mvp_snippet_user.name if mvp_snippet_user else None,
    )

    return schemas.AnalyticsDashboardResponse(
        organization=org_analytics,
        learning=learning_analytics,
        knowledge=knowledge_analytics,
    )


# ==========================================
# Phase 2: LMS 学習機能 CRUD
# ==========================================

def apply_skill_linkage(db: Session, user_id: int, skill_item_id: int) -> Optional[schemas.SkillLevelChangeReport]:
    skill_item = db.query(models.SkillItem).filter(models.SkillItem.id == skill_item_id).first()
    if not skill_item:
        return None

    existing = (
        db.query(models.UserSkillItem)
        .filter(models.UserSkillItem.user_id == user_id, models.UserSkillItem.skill_item_id == skill_item_id)
        .first()
    )
    if existing:
        return None

    # スキルレベル再計算前の値を取得
    curr_skill = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == user_id, models.UserSkill.skill_id == skill_item.skill_id)
        .first()
    )
    prev_level = curr_skill.level if curr_skill else 1
    prev_point = curr_skill.total_point if curr_skill else 0

    new_user_item = models.UserSkillItem(user_id=user_id, skill_item_id=skill_item_id)
    db.add(new_user_item)
    db.flush()

    updated_skill = calculate_and_save_user_skill(db, user_id, skill_item.skill_id)

    skill_model = db.query(models.Skill).filter(models.Skill.id == skill_item.skill_id).first()
    skill_name = skill_model.name if skill_model else "スキル"

    return schemas.SkillLevelChangeReport(
        skill_id=skill_item.skill_id,
        skill_name=skill_name,
        previous_level=prev_level,
        new_level=updated_skill.level,
        previous_point=prev_point,
        new_point=updated_skill.total_point,
        unlocked_item_title=skill_item.title,
    )


def award_badge(db: Session, user_id: int, badge_id: int) -> Optional[schemas.BadgeResponse]:
    badge = db.query(models.Badge).filter(models.Badge.id == badge_id).first()
    if not badge:
        return None

    existing = (
        db.query(models.UserBadge)
        .filter(models.UserBadge.user_id == user_id, models.UserBadge.badge_id == badge_id)
        .first()
    )
    if existing:
        return schemas.BadgeResponse.model_validate(badge)

    new_ub = models.UserBadge(user_id=user_id, badge_id=badge_id)
    db.add(new_ub)
    db.commit()
    db.refresh(new_ub)

    create_notification(
        db,
        user_id=user_id,
        sender_id=None,
        notification_type="badge_earned",
        title="認定バッジを獲得しました",
        message=f"「{badge.name}」の認定バッジを獲得しました。おめでとうございます！",
        link_url="/",
    )

    return schemas.BadgeResponse.model_validate(badge)


def get_learning_tracks(
    db: Session,
    user_id: Optional[int] = None,
    skill_id: Optional[int] = None,
) -> List[schemas.LearningTrackResponse]:
    tracks = (
        db.query(models.LearningTrack)
        .filter(models.LearningTrack.is_published == True)
        .order_by(models.LearningTrack.sort_order.asc())
        .options(
            joinedload(models.LearningTrack.target_job_type),
            selectinload(models.LearningTrack.track_courses).joinedload(models.LearningTrackCourse.course).options(
                joinedload(models.Course.skill),
                joinedload(models.Course.badge),
                joinedload(models.Course.quiz),
                selectinload(models.Course.lessons),
            )
        )
        .all()
    )

    # ユーザーの単元進捗セット
    user_completed_lessons = set()
    user_course_statuses = {}
    if user_id:
        completed_records = (
            db.query(models.UserLessonProgress.lesson_id)
            .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.is_completed == True)
            .all()
        )
        user_completed_lessons = {r[0] for r in completed_records}

        course_prog_records = (
            db.query(models.UserCourseProgress)
            .filter(models.UserCourseProgress.user_id == user_id)
            .all()
        )
        user_course_statuses = {cp.course_id: cp.status for cp in course_prog_records}

    result = []
    for t in tracks:
        course_responses = []
        track_completed_courses = 0

        for tc in t.track_courses:
            c = tc.course
            if not c or not c.is_published or c.is_archived:
                continue
            if skill_id is not None and c.skill_id != skill_id:
                continue

            lesson_summaries = []
            comp_count = 0
            for l in c.lessons:
                is_comp = l.id in user_completed_lessons
                if is_comp:
                    comp_count += 1
                lesson_summaries.append(
                    schemas.LessonSummaryResponse(
                        id=l.id,
                        course_id=l.course_id,
                        title=l.title,
                        sort_order=l.sort_order,
                        content_type=l.content_type,
                        is_completed=is_comp,
                    )
                )

            total_lessons = len(c.lessons)
            status = user_course_statuses.get(c.id, "not_started")
            if status == "completed":
                track_completed_courses += 1
            elif comp_count > 0:
                status = "in_progress"

            progress_pct = int((comp_count / total_lessons * 100)) if total_lessons > 0 else 0
            if status == "completed":
                progress_pct = 100

            course_responses.append(
                schemas.CourseDetailResponse(
                    id=c.id,
                    title=c.title,
                    description=c.description,
                    skill_id=c.skill_id,
                    skill_name=c.skill.name if c.skill else None,
                    difficulty_level=c.difficulty_level,
                    estimated_minutes=c.estimated_minutes,
                    sort_order=tc.sort_order,
                    lessons=lesson_summaries,
                    has_quiz=c.quiz is not None,
                    passing_percentage=c.quiz.passing_percentage if c.quiz else None,
                    badge=schemas.BadgeResponse.model_validate(c.badge) if c.badge else None,
                    user_status=status,
                    completed_lessons_count=comp_count,
                    total_lessons_count=total_lessons,
                    progress_percentage=progress_pct,
                )
            )

        total_courses = len(course_responses)
        if skill_id is not None and total_courses == 0:
            continue
        track_progress_pct = int((track_completed_courses / total_courses * 100)) if total_courses > 0 else 0

        result.append(
            schemas.LearningTrackResponse(
                id=t.id,
                title=t.title,
                description=t.description,
                icon_name=t.icon_name or "code",
                target_job_type_id=t.target_job_type_id,
                target_job_type_name=t.target_job_type.name if t.target_job_type else None,
                sort_order=t.sort_order,
                courses=course_responses,
                total_courses_count=total_courses,
                completed_courses_count=track_completed_courses,
                progress_percentage=track_progress_pct,
            )
        )

    # トラックに所属していない独立コース（単体・トピック別コース）の収集
    assigned_course_ids = {
        tc.course_id for tc in db.query(models.LearningTrackCourse.course_id).all()
    }
    unassigned_query = db.query(models.Course).filter(
        models.Course.is_published == True,
        models.Course.is_archived == False,
    )
    if skill_id is not None:
        unassigned_query = unassigned_query.filter(models.Course.skill_id == skill_id)
    if assigned_course_ids:
        unassigned_query = unassigned_query.filter(models.Course.id.notin_(assigned_course_ids))

    unassigned_courses = (
        unassigned_query.options(
            joinedload(models.Course.skill),
            joinedload(models.Course.badge),
            joinedload(models.Course.quiz),
            selectinload(models.Course.lessons),
        )
        .order_by(models.Course.sort_order.asc(), models.Course.id.desc())
        .all()
    )

    if unassigned_courses:
        unassigned_course_responses = []
        unassigned_completed_count = 0
        for c in unassigned_courses:
            lesson_summaries = []
            comp_count = 0
            for l in c.lessons:
                is_comp = l.id in user_completed_lessons
                if is_comp:
                    comp_count += 1
                lesson_summaries.append(
                    schemas.LessonSummaryResponse(
                        id=l.id,
                        course_id=l.course_id,
                        title=l.title,
                        sort_order=l.sort_order,
                        content_type=l.content_type,
                        is_completed=is_comp,
                    )
                )
            total_lessons = len(c.lessons)
            status = user_course_statuses.get(c.id, "not_started")
            if status == "completed":
                unassigned_completed_count += 1
            elif comp_count > 0:
                status = "in_progress"

            progress_pct = int((comp_count / total_lessons * 100)) if total_lessons > 0 else 0
            if status == "completed":
                progress_pct = 100

            unassigned_course_responses.append(
                schemas.CourseDetailResponse(
                    id=c.id,
                    title=c.title,
                    description=c.description,
                    skill_id=c.skill_id,
                    skill_name=c.skill.name if c.skill else None,
                    difficulty_level=c.difficulty_level,
                    estimated_minutes=c.estimated_minutes,
                    sort_order=c.sort_order,
                    lessons=lesson_summaries,
                    has_quiz=c.quiz is not None,
                    passing_percentage=c.quiz.passing_percentage if c.quiz else None,
                    badge=schemas.BadgeResponse.model_validate(c.badge) if c.badge else None,
                    user_status=status,
                    completed_lessons_count=comp_count,
                    total_lessons_count=total_lessons,
                    progress_percentage=progress_pct,
                )
            )

        total_unassigned = len(unassigned_course_responses)
        unassigned_pct = int((unassigned_completed_count / total_unassigned * 100)) if total_unassigned > 0 else 0

        result.append(
            schemas.LearningTrackResponse(
                id=9999,
                title="単体・トピック別スキルアップコース",
                description="特定の職種トラックに限定されない、汎用的なスキルアップや新着の個別コースです。",
                icon_name="sparkles",
                target_job_type_id=None,
                target_job_type_name="全職種共通",
                sort_order=999,
                courses=unassigned_course_responses,
                total_courses_count=total_unassigned,
                completed_courses_count=unassigned_completed_count,
                progress_percentage=unassigned_pct,
            )
        )

    return result


def get_course_detail(db: Session, course_id: int, user_id: Optional[int] = None) -> Optional[schemas.CourseDetailResponse]:
    c = (
        db.query(models.Course)
        .filter(models.Course.id == course_id)
        .options(
            joinedload(models.Course.skill),
            joinedload(models.Course.badge),
            joinedload(models.Course.quiz),
            selectinload(models.Course.lessons),
        )
        .first()
    )
    if not c:
        return None

    user_completed_lessons = set()
    user_status = "not_started"
    if user_id:
        completed_records = (
            db.query(models.UserLessonProgress.lesson_id)
            .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.is_completed == True)
            .all()
        )
        user_completed_lessons = {r[0] for r in completed_records}

        course_prog = (
            db.query(models.UserCourseProgress)
            .filter(models.UserCourseProgress.user_id == user_id, models.UserCourseProgress.course_id == course_id)
            .first()
        )
        if course_prog:
            user_status = course_prog.status

    lesson_summaries = []
    comp_count = 0
    for l in c.lessons:
        is_comp = l.id in user_completed_lessons
        if is_comp:
            comp_count += 1
        lesson_summaries.append(
            schemas.LessonSummaryResponse(
                id=l.id,
                course_id=l.course_id,
                title=l.title,
                sort_order=l.sort_order,
                content_type=l.content_type,
                is_completed=is_comp,
            )
        )

    total_lessons = len(c.lessons)
    if user_status != "completed" and comp_count > 0:
        user_status = "in_progress"

    progress_pct = int((comp_count / total_lessons * 100)) if total_lessons > 0 else 0
    if user_status == "completed":
        progress_pct = 100

    return schemas.CourseDetailResponse(
        id=c.id,
        title=c.title,
        description=c.description,
        skill_id=c.skill_id,
        skill_name=c.skill.name if c.skill else None,
        difficulty_level=c.difficulty_level,
        estimated_minutes=c.estimated_minutes,
        sort_order=c.sort_order,
        lessons=lesson_summaries,
        has_quiz=c.quiz is not None,
        passing_percentage=c.quiz.passing_percentage if c.quiz else None,
        badge=schemas.BadgeResponse.model_validate(c.badge) if c.badge else None,
        user_status=user_status,
        completed_lessons_count=comp_count,
        total_lessons_count=total_lessons,
        progress_percentage=progress_pct,
    )


def get_lesson_detail(db: Session, lesson_id: int, user_id: Optional[int] = None) -> Optional[schemas.LessonDetailResponse]:
    l = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not l:
        return None

    is_completed = False
    if user_id:
        p = (
            db.query(models.UserLessonProgress)
            .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.lesson_id == lesson_id)
            .first()
        )
        if p and p.is_completed:
            is_completed = True

    return schemas.LessonDetailResponse(
        id=l.id,
        course_id=l.course_id,
        title=l.title,
        sort_order=l.sort_order,
        content_type=l.content_type,
        content_body=l.content_body,
        media_url=l.media_url,
        is_completed=is_completed,
        linked_skill_item_id=l.linked_skill_item_id,
    )


def complete_lesson(db: Session, user_id: int, lesson_id: int) -> schemas.LessonCompleteResponse:
    l = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not l:
        raise ValueError("単元が見つかりません")

    # 進捗保存
    prog = (
        db.query(models.UserLessonProgress)
        .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.lesson_id == lesson_id)
        .first()
    )
    if not prog:
        prog = models.UserLessonProgress(
            user_id=user_id,
            lesson_id=lesson_id,
            is_completed=True,
            completed_at=datetime.utcnow(),
        )
        db.add(prog)
    else:
        prog.is_completed = True
        prog.completed_at = datetime.utcnow()

    # コース受講ステータスを in_progress に
    course_prog = (
        db.query(models.UserCourseProgress)
        .filter(models.UserCourseProgress.user_id == user_id, models.UserCourseProgress.course_id == l.course_id)
        .first()
    )
    if not course_prog:
        course_prog = models.UserCourseProgress(
            user_id=user_id,
            course_id=l.course_id,
            status="in_progress",
        )
        db.add(course_prog)

    # スキル自動連動（単元に紐づくスキル項目）
    skill_updates: List[schemas.SkillLevelChangeReport] = []
    if l.linked_skill_item_id:
        update_report = apply_skill_linkage(db, user_id, l.linked_skill_item_id)
        if update_report:
            skill_updates.append(update_report)

    # コース内の全単元が完了しているか確認
    all_lessons = db.query(models.Lesson).filter(models.Lesson.course_id == l.course_id).all()
    completed_lessons = (
        db.query(models.UserLessonProgress)
        .filter(
            models.UserLessonProgress.user_id == user_id,
            models.UserLessonProgress.lesson_id.in_([ls.id for ls in all_lessons]),
            models.UserLessonProgress.is_completed == True,
        )
        .count()
    )

    course_completed = False
    badge_earned = None

    # もしクイズが無いコースで、全単元完了した場合は即コース修了
    course = db.query(models.Course).filter(models.Course.id == l.course_id).first()
    if course and not course.quiz and completed_lessons >= len(all_lessons):
        course_completed = True
        course_prog.status = "completed"
        course_prog.completed_at = datetime.utcnow()

        # コース紐づけのスキル項目もあれば連動
        if course.linked_skill_item_id:
            c_report = apply_skill_linkage(db, user_id, course.linked_skill_item_id)
            if c_report:
                skill_updates.append(c_report)

        # バッジ付与
        if course.badge:
            badge_earned = award_badge(db, user_id, course.badge.id)

    db.commit()

    return schemas.LessonCompleteResponse(
        lesson_id=lesson_id,
        is_completed=True,
        course_completed=course_completed,
        badge_earned=badge_earned,
        skill_updates=skill_updates,
    )


def get_course_quiz(db: Session, course_id: int) -> Optional[schemas.CourseQuizResponse]:
    q = (
        db.query(models.CourseQuiz)
        .filter(models.CourseQuiz.course_id == course_id)
        .options(
            selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices)
        )
        .first()
    )
    if not q:
        return None

    question_responses = []
    for q_item in q.questions:
        choice_responses = []
        for c in q_item.choices:
            choice_responses.append(
                schemas.QuizChoiceResponse(
                    id=c.id,
                    question_id=c.question_id,
                    choice_text=c.choice_text,
                    sort_order=c.sort_order,
                )
            )
        question_responses.append(
            schemas.QuizQuestionResponse(
                id=q_item.id,
                quiz_id=q_item.quiz_id,
                question_text=q_item.question_text,
                sort_order=q_item.sort_order,
                choices=choice_responses,
            )
        )

    return schemas.CourseQuizResponse(
        id=q.id,
        course_id=q.course_id,
        title=q.title,
        passing_percentage=q.passing_percentage,
        questions=question_responses,
    )


def submit_quiz(
    db: Session,
    user_id: int,
    course_id: int,
    submission: schemas.QuizSubmissionRequest,
) -> schemas.QuizSubmissionResponse:
    quiz = (
        db.query(models.CourseQuiz)
        .filter(models.CourseQuiz.course_id == course_id)
        .options(
            selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices)
        )
        .first()
    )
    if not quiz:
        raise ValueError("クイズが見つかりません")

    course = db.query(models.Course).filter(models.Course.id == course_id).first()

    # 解答マッピング
    answers_dict = {a.question_id: a.choice_id for a in submission.answers}

    correct_count = 0
    total_questions = len(quiz.questions)
    evaluations: List[schemas.QuizEvaluationItem] = []

    for q in quiz.questions:
        user_choice_id = answers_dict.get(q.id, -1)
        correct_choice = next((c for c in q.choices if c.is_correct), None)
        correct_choice_id = correct_choice.id if correct_choice else -1
        is_correct = (user_choice_id == correct_choice_id)

        if is_correct:
            correct_count += 1

        evaluations.append(
            schemas.QuizEvaluationItem(
                question_id=q.id,
                question_text=q.question_text,
                user_choice_id=user_choice_id,
                correct_choice_id=correct_choice_id,
                is_correct=is_correct,
                explanation=q.explanation,
            )
        )

    score_pct = int((correct_count / total_questions * 100)) if total_questions > 0 else 0
    is_passed = score_pct >= quiz.passing_percentage

    # 受験ログ保存
    attempt = models.UserQuizAttempt(
        user_id=user_id,
        quiz_id=quiz.id,
        score_percentage=score_pct,
        is_passed=is_passed,
        attempted_at=datetime.utcnow(),
    )
    db.add(attempt)

    badge_earned = None
    skill_updates: List[schemas.SkillLevelChangeReport] = []

    # 合格時の処理
    if is_passed:
        # コース受講ステータスを completed に
        course_prog = (
            db.query(models.UserCourseProgress)
            .filter(models.UserCourseProgress.user_id == user_id, models.UserCourseProgress.course_id == course_id)
            .first()
        )
        if not course_prog:
            course_prog = models.UserCourseProgress(
                user_id=user_id,
                course_id=course_id,
                status="completed",
                completed_at=datetime.utcnow(),
            )
            db.add(course_prog)
        else:
            course_prog.status = "completed"
            course_prog.completed_at = datetime.utcnow()

        # コース配下の全単元を完了済みに更新（整合性担保）
        all_course_lessons = db.query(models.Lesson).filter(models.Lesson.course_id == course_id).all()
        for cl in all_course_lessons:
            lp = (
                db.query(models.UserLessonProgress)
                .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.lesson_id == cl.id)
                .first()
            )
            if not lp:
                lp = models.UserLessonProgress(
                    user_id=user_id,
                    lesson_id=cl.id,
                    is_completed=True,
                    completed_at=datetime.utcnow(),
                )
                db.add(lp)
            elif not lp.is_completed:
                lp.is_completed = True
                lp.completed_at = datetime.utcnow()

            # 単元に紐づくスキル項目も未取得なら自動連動
            if cl.linked_skill_item_id:
                l_report = apply_skill_linkage(db, user_id, cl.linked_skill_item_id)
                if l_report:
                    skill_updates.append(l_report)

        # スキル自動連動（コースに紐づくスキル項目）
        if course and course.linked_skill_item_id:
            c_report = apply_skill_linkage(db, user_id, course.linked_skill_item_id)
            if c_report:
                skill_updates.append(c_report)

        # 認定バッジ自動付与
        if course and course.badge:
            badge_earned = award_badge(db, user_id, course.badge.id)

    db.commit()

    return schemas.QuizSubmissionResponse(
        quiz_id=quiz.id,
        course_id=course_id,
        score_percentage=score_pct,
        passing_percentage=quiz.passing_percentage,
        is_passed=is_passed,
        evaluations=evaluations,
        badge_earned=badge_earned,
        skill_updates=skill_updates,
    )


# ==========================================
# Phase 3: CMS (コース作成・編集) CRUD
# ==========================================

def check_cms_permission(user: models.User, course: Optional[models.Course] = None) -> bool:
    """
    CMS操作権限の検証:
    - admin, manager: 全コースの作成・編集・公開・アーカイブが可能
    - creator:
      - 新規作成は可能
      - 既存コース編集: 自身が作成したコース（author_id == user.id、または初期シード等でauthor_idがNoneのもの）のみ可能
    - is_mentor == True (一般社員でもメンター認定者):
      - コース作成が可能、自身作成コースのみ編集可能
    - 一般社員 (general かつ is_mentor == False): 403 Forbidden
    """
    if user.role in ("admin", "manager"):
        return True

    is_author_eligible = (user.role == "creator") or user.is_mentor

    if not is_author_eligible:
        raise HTTPException(
            status_code=403,
            detail="コース作成・管理（CMS）を利用する権限がありません。管理者、管理職、またはコンテンツ作成者（creator/メンター）のみ利用可能です。",
        )

    if course is not None:
        # 作成者ロールの場合、自分が作成したコースか未割当コースのみ編集可能
        if course.author_id is not None and course.author_id != user.id:
            raise HTTPException(
                status_code=403,
                detail=f"他の作成者（ID: {course.author_id}）が作成したコースを編集・管理する権限はありません。",
            )

    return True


def get_cms_dashboard(db: Session, user: models.User) -> schemas.CmsDashboardResponse:
    """CMSダッシュボード用の一覧およびKPIサマリーを取得"""
    check_cms_permission(user)

    courses = (
        db.query(models.Course)
        .options(
            joinedload(models.Course.author),
            joinedload(models.Course.skill),
            joinedload(models.Course.linked_skill_item),
            joinedload(models.Course.badge),
            joinedload(models.Course.quiz),
            joinedload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
            selectinload(models.Course.lessons),
        )
        .order_by(models.Course.is_archived.asc(), models.Course.id.desc())
        .all()
    )

    total_courses = len(courses)
    published_courses = sum(1 for c in courses if c.is_published and not c.is_archived)
    draft_courses = sum(1 for c in courses if not c.is_published and not c.is_archived)
    total_lessons = sum(len(c.lessons) for c in courses if not c.is_archived)
    badge_courses = sum(1 for c in courses if c.badge is not None and not c.is_archived)

    summaries = []
    for c in courses:
        track = c.track_associations[0].track if c.track_associations else None
        summaries.append(
            schemas.CourseAdminSummary(
                id=c.id,
                title=c.title,
                description=c.description,
                skill_id=c.skill_id,
                skill_name=c.skill.name if c.skill else None,
                difficulty_level=c.difficulty_level,
                estimated_minutes=c.estimated_minutes,
                sort_order=c.sort_order,
                is_published=c.is_published,
                is_archived=c.is_archived,
                author_id=c.author_id,
                author_name=c.author.name if c.author else None,
                track_id=track.id if track else None,
                track_title=track.title if track else None,
                lessons_count=len(c.lessons),
                has_quiz=c.quiz is not None,
                has_badge=c.badge is not None,
                badge_tier=c.badge.badge_tier if c.badge else None,
                badge_name=c.badge.name if c.badge else None,
                linked_skill_item_id=c.linked_skill_item_id,
                linked_skill_item_title=c.linked_skill_item.title if c.linked_skill_item else None,
            )
        )

    return schemas.CmsDashboardResponse(
        total_courses=total_courses,
        published_courses=published_courses,
        draft_courses=draft_courses,
        total_lessons=total_lessons,
        badge_courses=badge_courses,
        courses=summaries,
    )


def get_cms_course_detail(db: Session, course_id: int, user: models.User) -> schemas.CourseAdminDetail:
    """コースの編集用詳細情報（全単元・クイズ設問正解フラグ・バッジ）を取得"""
    course = (
        db.query(models.Course)
        .filter(models.Course.id == course_id)
        .options(
            joinedload(models.Course.author),
            joinedload(models.Course.skill),
            joinedload(models.Course.linked_skill_item),
            joinedload(models.Course.badge),
            joinedload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
            selectinload(models.Course.lessons),
            joinedload(models.Course.quiz).selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices),
        )
        .first()
    )
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    track = course.track_associations[0].track if course.track_associations else None

    # レッスン一覧
    lessons_list = [
        schemas.LessonDetailResponse(
            id=l.id,
            course_id=l.course_id,
            title=l.title,
            sort_order=l.sort_order,
            content_type=l.content_type,
            content_body=l.content_body,
            media_url=l.media_url,
            is_completed=False,
            linked_skill_item_id=l.linked_skill_item_id,
        )
        for l in sorted(course.lessons, key=lambda x: x.sort_order)
    ]

    # クイズ詳細
    quiz_data = None
    if course.quiz:
        questions = []
        for q in sorted(course.quiz.questions, key=lambda x: x.sort_order):
            choices = [
                schemas.QuizChoiceAdmin(
                    id=ch.id,
                    choice_text=ch.choice_text,
                    is_correct=ch.is_correct,
                    sort_order=ch.sort_order,
                )
                for ch in sorted(q.choices, key=lambda x: x.sort_order)
            ]
            questions.append(
                schemas.QuizQuestionAdmin(
                    id=q.id,
                    question_text=q.question_text,
                    explanation=q.explanation,
                    sort_order=q.sort_order,
                    choices=choices,
                )
            )
        quiz_data = schemas.QuizAdminUpsert(
            title=course.quiz.title,
            passing_percentage=course.quiz.passing_percentage,
            questions=questions,
        )

    badge_data = schemas.BadgeResponse.model_validate(course.badge) if course.badge else None

    return schemas.CourseAdminDetail(
        id=course.id,
        title=course.title,
        description=course.description,
        skill_id=course.skill_id,
        skill_name=course.skill.name if course.skill else None,
        difficulty_level=course.difficulty_level,
        estimated_minutes=course.estimated_minutes,
        sort_order=course.sort_order,
        is_published=course.is_published,
        is_archived=course.is_archived,
        author_id=course.author_id,
        author_name=course.author.name if course.author else None,
        track_id=track.id if track else None,
        track_title=track.title if track else None,
        linked_skill_item_id=course.linked_skill_item_id,
        linked_skill_item_title=course.linked_skill_item.title if course.linked_skill_item else None,
        lessons=lessons_list,
        quiz=quiz_data,
        badge=badge_data,
    )


def notify_course_published(db: Session, course: models.Course, sender_id: int):
    """コース公開時に全社員へ通知を発行"""
    users = db.query(models.User).all()
    for u in users:
        if u.id != sender_id:
            create_notification(
                db,
                user_id=u.id,
                sender_id=sender_id,
                notification_type="course_published",
                title="新着コースが公開されました",
                message=f"新しいコース「{course.title}」が公開されました。早速学習を始めてみましょう！",
                link_url=f"/courses/{course.id}",
            )


def create_cms_course(db: Session, user: models.User, data: schemas.CourseCreate) -> models.Course:
    """新規コースを作成"""
    check_cms_permission(user)

    new_course = models.Course(
        title=data.title,
        description=data.description,
        skill_id=data.skill_id,
        difficulty_level=data.difficulty_level,
        estimated_minutes=data.estimated_minutes,
        sort_order=data.sort_order,
        is_published=data.is_published,
        is_archived=False,
        author_id=user.id,
        linked_skill_item_id=data.linked_skill_item_id,
    )
    db.add(new_course)
    db.flush()

    if data.track_id:
        track = db.query(models.LearningTrack).filter(models.LearningTrack.id == data.track_id).first()
        if track:
            max_order = (
                db.query(models.LearningTrackCourse.sort_order)
                .filter(models.LearningTrackCourse.track_id == track.id)
                .order_by(models.LearningTrackCourse.sort_order.desc())
                .first()
            )
            next_sort = (max_order[0] + 1) if max_order else 1
            tc = models.LearningTrackCourse(track_id=track.id, course_id=new_course.id, sort_order=next_sort)
            db.add(tc)

    db.commit()
    db.refresh(new_course)

    if new_course.is_published:
        notify_course_published(db, new_course, sender_id=user.id)

    return new_course


def update_cms_course(db: Session, course_id: int, user: models.User, data: schemas.CourseUpdate) -> models.Course:
    """コース基本情報を更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)
    was_published = course.is_published

    if data.title is not None:
        course.title = data.title
    if data.description is not None:
        course.description = data.description
    if data.skill_id is not None:
        course.skill_id = data.skill_id
    if data.difficulty_level is not None:
        course.difficulty_level = data.difficulty_level
    if data.estimated_minutes is not None:
        course.estimated_minutes = data.estimated_minutes
    if data.sort_order is not None:
        course.sort_order = data.sort_order
    if data.is_published is not None:
        course.is_published = data.is_published
    if data.is_archived is not None:
        course.is_archived = data.is_archived
    if data.linked_skill_item_id is not None:
        course.linked_skill_item_id = data.linked_skill_item_id

    # トラック関連付けの更新
    if data.track_id is not None:
        db.query(models.LearningTrackCourse).filter(models.LearningTrackCourse.course_id == course.id).delete()
        if data.track_id > 0:
            tc = models.LearningTrackCourse(track_id=data.track_id, course_id=course.id, sort_order=course.sort_order)
            db.add(tc)

    db.commit()
    db.refresh(course)

    if not was_published and course.is_published:
        notify_course_published(db, course, sender_id=user.id)

    return course


def toggle_cms_course_publish(db: Session, course_id: int, user: models.User) -> models.Course:
    """公開/下書きの即時切替"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    course.is_published = not course.is_published
    db.commit()
    db.refresh(course)

    if course.is_published:
        notify_course_published(db, course, sender_id=user.id)
        if course.author_id and course.author_id != user.id:
            create_notification(
                db,
                user_id=course.author_id,
                sender_id=user.id,
                notification_type="course_published",
                title="学習コースが承認・公開されました",
                message=f"あなたが作成した学習コース「{course.title}」が {user.name} さんにより承認・公開されました！",
                link_url=f"/courses/{course.id}",
            )

    return course


def archive_cms_course(db: Session, course_id: int, user: models.User) -> models.Course:
    """受講履歴を保持するため物理削除せず、非公開化（アーカイブ）する"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    course.is_archived = True
    course.is_published = False
    db.commit()
    db.refresh(course)
    return course


def unarchive_cms_course(db: Session, course_id: int, user: models.User) -> models.Course:
    """アーカイブを解除し、下書き状態として復元する"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    course.is_archived = False
    course.is_published = False
    db.commit()
    db.refresh(course)
    return course


def create_cms_lesson(db: Session, course_id: int, user: models.User, data: schemas.LessonCreate) -> models.Lesson:
    """単元を追加"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    # 順序の自動採番
    max_order = (
        db.query(models.Lesson.sort_order)
        .filter(models.Lesson.course_id == course.id)
        .order_by(models.Lesson.sort_order.desc())
        .first()
    )
    sort_order = data.sort_order or ((max_order[0] + 1) if max_order else 1)

    lesson = models.Lesson(
        course_id=course.id,
        title=data.title,
        sort_order=sort_order,
        content_type=data.content_type,
        content_body=data.content_body,
        media_url=data.media_url,
        is_published=data.is_published,
        linked_skill_item_id=data.linked_skill_item_id,
    )
    db.add(lesson)
    db.commit()
    db.refresh(lesson)
    return lesson


def update_cms_lesson(db: Session, lesson_id: int, user: models.User, data: schemas.LessonUpdate) -> models.Lesson:
    """単元を更新"""
    lesson = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="指定された単元が見つかりません。")

    course = db.query(models.Course).filter(models.Course.id == lesson.course_id).first()
    check_cms_permission(user, course)

    if data.title is not None:
        lesson.title = data.title
    if data.sort_order is not None:
        lesson.sort_order = data.sort_order
    if data.content_type is not None:
        lesson.content_type = data.content_type
    if data.content_body is not None:
        lesson.content_body = data.content_body
    if data.media_url is not None:
        lesson.media_url = data.media_url
    if data.is_published is not None:
        lesson.is_published = data.is_published
    if data.linked_skill_item_id is not None:
        lesson.linked_skill_item_id = data.linked_skill_item_id

    db.commit()
    db.refresh(lesson)
    return lesson


def reorder_cms_lessons(db: Session, course_id: int, user: models.User, lesson_ids: List[int]) -> bool:
    """単元の並び順を一括更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    for idx, lid in enumerate(lesson_ids):
        db.query(models.Lesson).filter(models.Lesson.id == lid, models.Lesson.course_id == course.id).update(
            {"sort_order": idx + 1}
        )
    db.commit()
    return True


def delete_cms_lesson(db: Session, lesson_id: int, user: models.User) -> bool:
    """単元を削除"""
    lesson = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="指定された単元が見つかりません。")

    course = db.query(models.Course).filter(models.Course.id == lesson.course_id).first()
    check_cms_permission(user, course)

    db.delete(lesson)
    db.commit()
    return True


def get_cms_quiz(db: Session, course_id: int, user: models.User) -> Optional[schemas.QuizAdminUpsert]:
    """管理・編集用クイズデータ（正解フラグ付き）を取得"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    quiz = (
        db.query(models.CourseQuiz)
        .filter(models.CourseQuiz.course_id == course_id)
        .options(
            selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices)
        )
        .first()
    )
    if not quiz:
        return None

    questions = []
    for q in sorted(quiz.questions, key=lambda x: x.sort_order):
        choices = [
            schemas.QuizChoiceAdmin(
                id=ch.id,
                choice_text=ch.choice_text,
                is_correct=ch.is_correct,
                sort_order=ch.sort_order,
            )
            for ch in sorted(q.choices, key=lambda x: x.sort_order)
        ]
        questions.append(
            schemas.QuizQuestionAdmin(
                id=q.id,
                question_text=q.question_text,
                explanation=q.explanation,
                sort_order=q.sort_order,
                choices=choices,
            )
        )

    return schemas.QuizAdminUpsert(
        title=quiz.title,
        passing_percentage=quiz.passing_percentage,
        questions=questions,
    )


def upsert_cms_quiz(db: Session, course_id: int, user: models.User, data: schemas.QuizAdminUpsert) -> schemas.QuizAdminUpsert:
    """クイズおよび設問・選択肢を一括作成・更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    quiz = db.query(models.CourseQuiz).filter(models.CourseQuiz.course_id == course_id).first()
    if not quiz:
        quiz = models.CourseQuiz(
            course_id=course_id,
            title=data.title,
            passing_percentage=data.passing_percentage,
        )
        db.add(quiz)
        db.flush()
    else:
        quiz.title = data.title
        quiz.passing_percentage = data.passing_percentage
        # 既存設問を安全にリセット（または子レコード更新）
        db.query(models.QuizQuestion).filter(models.QuizQuestion.quiz_id == quiz.id).delete()
        db.flush()

    # 設問と選択肢の再構築
    for q_idx, q_in in enumerate(data.questions):
        question = models.QuizQuestion(
            quiz_id=quiz.id,
            question_text=q_in.question_text,
            explanation=q_in.explanation,
            sort_order=q_idx + 1,
        )
        db.add(question)
        db.flush()

        for c_idx, c_in in enumerate(q_in.choices):
            choice = models.QuizChoice(
                question_id=question.id,
                choice_text=c_in.choice_text,
                is_correct=c_in.is_correct,
                sort_order=c_idx + 1,
            )
            db.add(choice)

    db.commit()
    return get_cms_quiz(db, course_id, user)


def upsert_cms_badge(db: Session, course_id: int, user: models.User, data: schemas.BadgeAdminUpsert) -> models.Badge:
    """認定バッジの設定・更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    badge = db.query(models.Badge).filter(models.Badge.id == course.id).first() or (
        db.query(models.Badge).filter(models.Badge.course_id == course_id).first()
    )

    if not badge:
        badge = models.Badge(
            course_id=course_id,
            name=data.name,
            badge_tier=data.badge_tier,
            icon_type=data.icon_type,
            description=data.description,
        )
        db.add(badge)
    else:
        badge.name = data.name
        badge.badge_tier = data.badge_tier
        badge.icon_type = data.icon_type
        badge.description = data.description

    db.commit()
    db.refresh(badge)
    return badge


def delete_cms_badge(db: Session, course_id: int, user: models.User) -> bool:
    """コースのバッジ設定を解除"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    badge = db.query(models.Badge).filter(models.Badge.course_id == course_id).first()
    if badge:
        db.delete(badge)
        db.commit()
    return True


# ==========================================
# Phase 4: ナレッジプラットフォーム CRUD
# ==========================================

def parse_tags_str(tags_str: Optional[str]) -> List[str]:
    if not tags_str:
        return []
    return [t.strip() for t in tags_str.split(",") if t.strip()]


def serialize_tags_list(tags_list: Optional[List[str]]) -> str:
    if not tags_list:
        return ""
    clean_tags = []
    for t in tags_list:
        tag = t.strip().lstrip("#").strip()
        if tag and tag not in clean_tags:
            clean_tags.append(tag)
    return ",".join(clean_tags)


def get_articles(
    db: Session,
    viewer_id: Optional[int] = None,
    skill_id: Optional[int] = None,
    tag: Optional[str] = None,
    query: Optional[str] = None,
    sort_by: str = "latest",  # "latest", "popular", "my"
    author_id: Optional[int] = None,
) -> List[schemas.ArticleSummaryResponse]:
    q = (
        db.query(models.Article)
        .options(
            joinedload(models.Article.author).joinedload(models.User.target_job_type),
            joinedload(models.Article.skill),
        )
    )

    if sort_by == "my" and viewer_id:
        q = q.filter(models.Article.author_id == viewer_id)
    elif author_id:
        q = q.filter(models.Article.author_id == author_id)
        if not viewer_id or viewer_id != author_id:
            q = q.filter(models.Article.is_published == True)
    else:
        q = q.filter(models.Article.is_published == True)

    if skill_id:
        q = q.filter(models.Article.skill_id == skill_id)

    if tag and tag.strip():
        clean_tag = tag.strip().lstrip("#").strip()
        q = q.filter(models.Article.tags.ilike(f"%{clean_tag}%"))

    if query and query.strip():
        search = f"%{query.strip()}%"
        q = q.filter(
            or_(
                models.Article.title.ilike(search),
                models.Article.content.ilike(search),
                models.Article.tags.ilike(search),
            )
        )

    if sort_by == "popular":
        q = q.order_by(models.Article.likes_count.desc(), models.Article.created_at.desc())
    else:
        q = q.order_by(models.Article.created_at.desc())

    articles = q.all()

    liked_article_ids = set()
    bookmarked_article_ids = set()
    if viewer_id:
        liked_records = (
            db.query(models.ArticleLike.article_id)
            .filter(models.ArticleLike.user_id == viewer_id)
            .all()
        )
        liked_article_ids = {r[0] for r in liked_records}

        bookmarked_records = (
            db.query(models.UserBookmark.target_id)
            .filter(
                models.UserBookmark.user_id == viewer_id,
                models.UserBookmark.target_type == "article",
            )
            .all()
        )
        bookmarked_article_ids = {r[0] for r in bookmarked_records}

    results = []
    for a in articles:
        plain_text = re.sub(r"[#*`>|~-]", "", a.content or "").strip()
        excerpt = plain_text[:140] + ("..." if len(plain_text) > 140 else "")

        results.append(
            schemas.ArticleSummaryResponse(
                id=a.id,
                title=a.title,
                excerpt=excerpt,
                author_id=a.author_id,
                author_name=a.author.name if a.author else "不明",
                author_job_type=a.author.target_job_type.name if a.author and a.author.target_job_type else None,
                skill_id=a.skill_id,
                skill_name=a.skill.name if a.skill else None,
                is_published=a.is_published,
                tags=parse_tags_str(a.tags),
                likes_count=a.likes_count,
                views_count=a.views_count,
                has_liked=a.id in liked_article_ids,
                has_bookmarked=a.id in bookmarked_article_ids,
                created_at=a.created_at,
                updated_at=a.updated_at,
            )
        )
    return results


def get_popular_article_ranking(db: Session, limit: int = 5) -> List[schemas.KnowledgeRankingResponse]:
    """社内人気記事ランキング TOP N (スコア = likes * 5 + views)"""
    articles = (
        db.query(models.Article)
        .options(joinedload(models.Article.author))
        .filter(models.Article.is_published == True)
        .all()
    )

    scored_articles = []
    for a in articles:
        score = (a.likes_count or 0) * 5 + (a.views_count or 0)
        scored_articles.append((score, a))

    scored_articles.sort(key=lambda x: (x[0], x[1].likes_count, x[1].created_at), reverse=True)

    ranking = []
    for score, a in scored_articles[:limit]:
        ranking.append(
            schemas.KnowledgeRankingResponse(
                id=a.id,
                title=a.title,
                author_id=a.author_id,
                author_name=a.author.name if a.author else "不明",
                likes_count=a.likes_count,
                views_count=a.views_count,
                score=score,
                tags=parse_tags_str(a.tags),
                created_at=a.created_at,
            )
        )
    return ranking


def get_popular_tags(db: Session, limit: int = 15) -> List[schemas.KnowledgeTagSummary]:
    """記事に付与されたタグを集計し、人気の高い順に返す"""
    articles = db.query(models.Article).filter(models.Article.is_published == True).all()
    tag_counts: Dict[str, int] = {}
    for a in articles:
        tags = parse_tags_str(a.tags)
        for t in tags:
            tag_counts[t] = tag_counts.get(t, 0) + 1

    sorted_tags = sorted(tag_counts.items(), key=lambda x: x[1], reverse=True)[:limit]
    return [schemas.KnowledgeTagSummary(tag=t, count=c) for t, c in sorted_tags]


def get_user_knowledge_badge(db: Session, user_id: int) -> schemas.KnowledgeContributorBadge:
    """ユーザーのナレッジ執筆貢献度バッジ判定"""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    user_name = user.name if user else "不明"

    articles = (
        db.query(models.Article)
        .filter(models.Article.author_id == user_id, models.Article.is_published == True)
        .all()
    )
    article_count = len(articles)
    total_likes = sum(a.likes_count or 0 for a in articles)

    if article_count >= 5 or total_likes >= 20:
        tier = "evangelist"
        label = "トップエバンジェリスト"
    elif article_count >= 2 or total_likes >= 5:
        tier = "specialist"
        label = "ナレッジスペシャリスト"
    elif article_count >= 1:
        tier = "rookie"
        label = "ルーキー執筆者"
    else:
        tier = "none"
        label = "未執筆"

    return schemas.KnowledgeContributorBadge(
        user_id=user_id,
        user_name=user_name,
        article_count=article_count,
        total_likes=total_likes,
        tier=tier,
        label=label,
    )


def get_article_detail(
    db: Session, article_id: int, viewer_id: Optional[int] = None
) -> schemas.ArticleDetailResponse:
    a = (
        db.query(models.Article)
        .filter(models.Article.id == article_id)
        .options(
            joinedload(models.Article.author).joinedload(models.User.target_job_type),
            joinedload(models.Article.skill),
        )
        .first()
    )
    if not a:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")

    if not a.is_published:
        can_view_draft = False
        if viewer_id:
            if viewer_id == a.author_id:
                can_view_draft = True
            else:
                viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
                if viewer and viewer.role in ("admin", "manager"):
                    can_view_draft = True
        if not can_view_draft:
            raise HTTPException(status_code=403, detail="この下書き記事を閲覧する権限がありません。")

    # 下書きプレビュー時は閲覧数を加算しない（公開済み記事のみカウント）
    if a.is_published:
        a.views_count += 1
        db.commit()
        db.refresh(a)

    has_liked = False
    has_bookmarked = False
    if viewer_id:
        has_liked = (
            db.query(models.ArticleLike)
            .filter(models.ArticleLike.article_id == a.id, models.ArticleLike.user_id == viewer_id)
            .first()
            is not None
        )
        has_bookmarked = (
            db.query(models.UserBookmark)
            .filter(
                models.UserBookmark.user_id == viewer_id,
                models.UserBookmark.target_type == "article",
                models.UserBookmark.target_id == a.id,
            )
            .first()
            is not None
        )

    return schemas.ArticleDetailResponse(
        id=a.id,
        title=a.title,
        content=a.content,
        author_id=a.author_id,
        author_name=a.author.name if a.author else "不明",
        author_job_type=a.author.target_job_type.name if a.author and a.author.target_job_type else None,
        skill_id=a.skill_id,
        skill_name=a.skill.name if a.skill else None,
        is_published=a.is_published,
        tags=parse_tags_str(a.tags),
        likes_count=a.likes_count,
        views_count=a.views_count,
        has_liked=has_liked,
        has_bookmarked=has_bookmarked,
        created_at=a.created_at,
        updated_at=a.updated_at,
    )


def create_article(db: Session, user: models.User, data: schemas.ArticleCreate) -> models.Article:
    article = models.Article(
        title=data.title,
        content=data.content,
        author_id=user.id,
        skill_id=data.skill_id,
        is_published=data.is_published,
        tags=serialize_tags_list(data.tags),
    )
    db.add(article)
    db.commit()
    db.refresh(article)
    return article


def update_article(
    db: Session, article_id: int, user: models.User, data: schemas.ArticleUpdate
) -> models.Article:
    article = db.query(models.Article).filter(models.Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")

    if article.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="記事の編集権限がありません。")

    if data.title is not None:
        article.title = data.title
    if data.content is not None:
        article.content = data.content
    if data.skill_id is not None:
        article.skill_id = data.skill_id if data.skill_id > 0 else None
    if data.is_published is not None:
        article.is_published = data.is_published
    if data.tags is not None:
        article.tags = serialize_tags_list(data.tags)

    db.commit()
    db.refresh(article)
    return article


def delete_article(db: Session, article_id: int, user: models.User) -> bool:
    article = db.query(models.Article).filter(models.Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")

    if article.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="記事の削除権限がありません。")

    db.delete(article)
    db.commit()
    return True


def toggle_article_like(db: Session, article_id: int, user: models.User) -> schemas.ArticleLikeResponse:
    article = db.query(models.Article).filter(models.Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")

    existing = (
        db.query(models.ArticleLike)
        .filter(models.ArticleLike.article_id == article_id, models.ArticleLike.user_id == user.id)
        .first()
    )

    if existing:
        db.delete(existing)
        article.likes_count = max(0, article.likes_count - 1)
        has_liked = False
    else:
        like = models.ArticleLike(article_id=article_id, user_id=user.id)
        db.add(like)
        article.likes_count += 1
        has_liked = True

        create_notification(
            db,
            user_id=article.author_id,
            sender_id=user.id,
            notification_type="article_like",
            title="記事に「いいね！」がつきました",
            message=f"{user.name} さんがあなたの記事「{article.title}」にいいね！しました。",
            link_url=f"/knowledge/articles/{article.id}",
        )

    db.commit()
    return schemas.ArticleLikeResponse(
        article_id=article.id,
        likes_count=article.likes_count,
        has_liked=has_liked,
    )


# --- コードスニペット CRUD ---

def get_code_snippets(
    db: Session,
    viewer_id: Optional[int] = None,
    skill_id: Optional[int] = None,
    language: Optional[str] = None,
    query: Optional[str] = None,
    author_id: Optional[int] = None,
) -> List[schemas.CodeSnippetResponse]:
    q = (
        db.query(models.CodeSnippet)
        .options(
            joinedload(models.CodeSnippet.author),
            joinedload(models.CodeSnippet.skill),
        )
    )

    if author_id:
        q = q.filter(models.CodeSnippet.author_id == author_id)
        can_see_private = False
        if viewer_id:
            if viewer_id == author_id:
                can_see_private = True
            else:
                viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
                if viewer and viewer.role in ("admin", "manager"):
                    can_see_private = True
        if not can_see_private:
            q = q.filter(models.CodeSnippet.is_public == True)
    else:
        q = q.filter(models.CodeSnippet.is_public == True)

    if skill_id:
        q = q.filter(models.CodeSnippet.skill_id == skill_id)

    if language and language != "all":
        q = q.filter(models.CodeSnippet.language.ilike(language))

    if query and query.strip():
        search = f"%{query.strip()}%"
        q = q.filter(
            or_(
                models.CodeSnippet.title.ilike(search),
                models.CodeSnippet.description.ilike(search),
                models.CodeSnippet.filename.ilike(search),
                models.CodeSnippet.code_content.ilike(search),
            )
        )

    q = q.order_by(models.CodeSnippet.created_at.desc())
    snippets = q.all()

    bookmarked_snippet_ids = set()
    if viewer_id:
        bookmarked_records = (
            db.query(models.UserBookmark.target_id)
            .filter(
                models.UserBookmark.user_id == viewer_id,
                models.UserBookmark.target_type == "snippet",
            )
            .all()
        )
        bookmarked_snippet_ids = {r[0] for r in bookmarked_records}

    return [
        schemas.CodeSnippetResponse(
            id=s.id,
            title=s.title,
            description=s.description,
            filename=s.filename,
            language=s.language,
            code_content=s.code_content,
            author_id=s.author_id,
            author_name=s.author.name if s.author else "不明",
            skill_id=s.skill_id,
            skill_name=s.skill.name if s.skill else None,
            is_public=s.is_public,
            has_bookmarked=s.id in bookmarked_snippet_ids,
            created_at=s.created_at,
            updated_at=s.updated_at,
        )
        for s in snippets
    ]


def create_code_snippet(
    db: Session, user: models.User, data: schemas.CodeSnippetCreate
) -> models.CodeSnippet:
    snippet = models.CodeSnippet(
        title=data.title,
        description=data.description,
        filename=data.filename,
        language=data.language.lower(),
        code_content=data.code_content,
        author_id=user.id,
        skill_id=data.skill_id if data.skill_id and data.skill_id > 0 else None,
        is_public=data.is_public,
    )
    db.add(snippet)
    db.commit()
    db.refresh(snippet)
    return snippet


def update_code_snippet(
    db: Session, snippet_id: int, user: models.User, data: schemas.CodeSnippetUpdate
) -> models.CodeSnippet:
    snippet = db.query(models.CodeSnippet).filter(models.CodeSnippet.id == snippet_id).first()
    if not snippet:
        raise HTTPException(status_code=404, detail="スニペットが見つかりません。")

    if snippet.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="スニペットの編集権限がありません。")

    if data.title is not None:
        snippet.title = data.title
    if data.description is not None:
        snippet.description = data.description
    if data.filename is not None:
        snippet.filename = data.filename
    if data.language is not None:
        snippet.language = data.language.lower()
    if data.code_content is not None:
        snippet.code_content = data.code_content
    if data.skill_id is not None:
        snippet.skill_id = data.skill_id if data.skill_id > 0 else None
    if data.is_public is not None:
        snippet.is_public = data.is_public

    db.commit()
    db.refresh(snippet)
    return snippet


def delete_code_snippet(db: Session, snippet_id: int, user: models.User) -> bool:
    snippet = db.query(models.CodeSnippet).filter(models.CodeSnippet.id == snippet_id).first()
    if not snippet:
        raise HTTPException(status_code=404, detail="スニペットが見つかりません。")

    if snippet.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="スニペットの削除権限がありません。")

    db.delete(snippet)
    db.commit()
    return True


# ==========================================
# Phase 7: 通知 CRUD 関数
# ==========================================

def create_notification(
    db: Session,
    user_id: int,
    notification_type: str,
    title: str,
    message: str,
    link_url: Optional[str] = None,
    sender_id: Optional[int] = None,
) -> Optional[models.UserNotification]:
    if sender_id is not None and sender_id == user_id:
        return None

    notif = models.UserNotification(
        user_id=user_id,
        sender_id=sender_id,
        notification_type=notification_type,
        title=title,
        message=message,
        link_url=link_url,
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return notif


def get_user_notifications(
    db: Session,
    user_id: int,
    limit: int = 30,
) -> schemas.NotificationListResponse:
    notifs = (
        db.query(models.UserNotification)
        .options(joinedload(models.UserNotification.sender))
        .filter(models.UserNotification.user_id == user_id)
        .order_by(models.UserNotification.created_at.desc())
        .limit(limit)
        .all()
    )

    unread_count = (
        db.query(models.UserNotification)
        .filter(
            models.UserNotification.user_id == user_id,
            models.UserNotification.is_read == False,
        )
        .count()
    )

    res_items = []
    for n in notifs:
        res_items.append(
            schemas.NotificationResponse(
                id=n.id,
                user_id=n.user_id,
                sender_id=n.sender_id,
                sender_name=n.sender.name if n.sender else None,
                notification_type=n.notification_type,
                title=n.title,
                message=n.message,
                link_url=n.link_url,
                is_read=n.is_read,
                created_at=n.created_at,
            )
        )

    return schemas.NotificationListResponse(
        notifications=res_items,
        unread_count=unread_count,
    )


def mark_notification_as_read(db: Session, notification_id: int, user_id: int) -> bool:
    notif = (
        db.query(models.UserNotification)
        .filter(
            models.UserNotification.id == notification_id,
            models.UserNotification.user_id == user_id,
        )
        .first()
    )
    if not notif:
        return False
    notif.is_read = True
    db.commit()
    return True


def mark_all_notifications_as_read(db: Session, user_id: int) -> int:
    rows = (
        db.query(models.UserNotification)
        .filter(
            models.UserNotification.user_id == user_id,
            models.UserNotification.is_read == False,
        )
        .update({"is_read": True})
    )
    db.commit()
    return rows


# ==========================================
# Phase 8: ブックマーク CRUD 関数
# ==========================================

def toggle_bookmark(
    db: Session, user: models.User, target_type: str, target_id: int
) -> schemas.BookmarkToggleResponse:
    target_type = target_type.lower().strip()
    if target_type not in ("article", "snippet"):
        raise HTTPException(status_code=400, detail="無効なtarget_typeです。'article' または 'snippet' を指定してください。")

    # 対象の存在確認
    if target_type == "article":
        article = db.query(models.Article).filter(models.Article.id == target_id).first()
        if not article:
            raise HTTPException(status_code=404, detail="対象の記事が見つかりません。")
        if not article.is_published and article.author_id != user.id and user.role not in ("admin", "manager"):
            raise HTTPException(status_code=403, detail="この下書き記事を保存する権限がありません。")
    elif target_type == "snippet":
        snippet = db.query(models.CodeSnippet).filter(models.CodeSnippet.id == target_id).first()
        if not snippet:
            raise HTTPException(status_code=404, detail="対象のコードスニペットが見つかりません。")
        if not snippet.is_public and snippet.author_id != user.id and user.role not in ("admin", "manager"):
            raise HTTPException(status_code=403, detail="この非公開スニペットを保存する権限がありません。")

    existing = (
        db.query(models.UserBookmark)
        .filter(
            models.UserBookmark.user_id == user.id,
            models.UserBookmark.target_type == target_type,
            models.UserBookmark.target_id == target_id,
        )
        .first()
    )

    if existing:
        db.delete(existing)
        db.commit()
        has_bookmarked = False
    else:
        new_bm = models.UserBookmark(
            user_id=user.id,
            target_type=target_type,
            target_id=target_id,
        )
        db.add(new_bm)
        db.commit()
        has_bookmarked = True

    return schemas.BookmarkToggleResponse(
        target_type=target_type,
        target_id=target_id,
        has_bookmarked=has_bookmarked,
    )


def get_user_bookmarks(
    db: Session, user_id: int, target_type: Optional[str] = None
) -> schemas.BookmarkListResponse:
    q = db.query(models.UserBookmark).filter(models.UserBookmark.user_id == user_id)
    if target_type and target_type in ("article", "snippet"):
        q = q.filter(models.UserBookmark.target_type == target_type)

    bms = q.order_by(models.UserBookmark.created_at.desc()).all()

    article_ids = [b.target_id for b in bms if b.target_type == "article"]
    snippet_ids = [b.target_id for b in bms if b.target_type == "snippet"]

    articles_map = {}
    if article_ids:
        articles = (
            db.query(models.Article)
            .options(
                joinedload(models.Article.author),
                joinedload(models.Article.skill),
            )
            .filter(models.Article.id.in_(article_ids))
            .all()
        )
        articles_map = {a.id: a for a in articles}

    snippets_map = {}
    if snippet_ids:
        snippets = (
            db.query(models.CodeSnippet)
            .options(
                joinedload(models.CodeSnippet.author),
                joinedload(models.CodeSnippet.skill),
            )
            .filter(models.CodeSnippet.id.in_(snippet_ids))
            .all()
        )
        snippets_map = {s.id: s for s in snippets}

    items = []
    for b in bms:
        if b.target_type == "article":
            a = articles_map.get(b.target_id)
            if not a:
                continue
            plain_text = re.sub(r"[#*`>|~-]", "", a.content or "").strip()
            desc = plain_text[:100] + ("..." if len(plain_text) > 100 else "")
            items.append(
                schemas.BookmarkItemResponse(
                    id=b.id,
                    target_type="article",
                    target_id=a.id,
                    title=a.title,
                    description=desc,
                    author_name=a.author.name if a.author else "不明",
                    skill_name=a.skill.name if a.skill else None,
                    detail_url=f"/knowledge/articles/{a.id}",
                    extra_info="技術記事",
                    created_at=b.created_at,
                )
            )
        elif b.target_type == "snippet":
            s = snippets_map.get(b.target_id)
            if not s:
                continue
            items.append(
                schemas.BookmarkItemResponse(
                    id=b.id,
                    target_type="snippet",
                    target_id=s.id,
                    title=s.title,
                    description=s.description,
                    author_name=s.author.name if s.author else "不明",
                    skill_name=s.skill.name if s.skill else None,
                    detail_url=f"/knowledge?tab=snippets",
                    extra_info=s.language.upper(),
                    created_at=b.created_at,
                )
            )

    return schemas.BookmarkListResponse(
        bookmarks=items,
        total_count=len(items),
    )


# ==========================================
# Phase 9: スキル項目・職種要件 CMS CRUD 関数
# ==========================================

# --- 1. スキルカテゴリ (SkillCategory) ---
def create_skill_category(db: Session, data: schemas.SkillCategoryCreate) -> models.SkillCategory:
    existing = db.query(models.SkillCategory).filter(models.SkillCategory.name == data.name.strip()).first()
    if existing:
        raise HTTPException(status_code=400, detail="同名のカテゴリが既に存在します")
    cat = models.SkillCategory(name=data.name.strip(), sort_order=data.sort_order)
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat

def update_skill_category(db: Session, category_id: int, data: schemas.SkillCategoryUpdate) -> models.SkillCategory:
    cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="カテゴリが見つかりません")
    if data.name is not None:
        trimmed = data.name.strip()
        existing = db.query(models.SkillCategory).filter(models.SkillCategory.name == trimmed, models.SkillCategory.id != category_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="同名のカテゴリが既に存在します")
        cat.name = trimmed
    if data.sort_order is not None:
        cat.sort_order = data.sort_order
    db.commit()
    db.refresh(cat)
    return cat

def delete_skill_category(db: Session, category_id: int) -> bool:
    cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="カテゴリが見つかりません")
    db.delete(cat)
    db.commit()
    return True

# --- 2. スキル (Skill) ---
def create_skill(db: Session, data: schemas.SkillCreate) -> models.Skill:
    cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == data.category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="親カテゴリが見つかりません")
    skill = models.Skill(
        category_id=data.category_id,
        name=data.name.strip(),
        description=data.description.strip() if data.description else None,
    )
    db.add(skill)
    db.commit()
    db.refresh(skill)

    # デフォルトのレベル1〜5閾値を自動生成
    default_thresholds = [
        models.SkillThreshold(skill_id=skill.id, level=1, min_point=0, max_point=1),
        models.SkillThreshold(skill_id=skill.id, level=2, min_point=2, max_point=3),
        models.SkillThreshold(skill_id=skill.id, level=3, min_point=4, max_point=5),
        models.SkillThreshold(skill_id=skill.id, level=4, min_point=6, max_point=7),
        models.SkillThreshold(skill_id=skill.id, level=5, min_point=8, max_point=10),
    ]
    db.add_all(default_thresholds)
    db.commit()
    db.refresh(skill)
    return skill

def update_skill(db: Session, skill_id: int, data: schemas.SkillUpdate) -> models.Skill:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")
    if data.category_id is not None:
        cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == data.category_id).first()
        if not cat:
            raise HTTPException(status_code=404, detail="親カテゴリが見つかりません")
        skill.category_id = data.category_id
    if data.name is not None:
        skill.name = data.name.strip()
    if data.description is not None:
        skill.description = data.description.strip()
    db.commit()
    db.refresh(skill)
    return skill

def delete_skill(db: Session, skill_id: int) -> bool:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")
    db.delete(skill)
    db.commit()
    return True

# --- 3. スキル項目 (SkillItem) ---
def create_skill_item(db: Session, skill_id: int, data: schemas.SkillItemCreate) -> models.SkillItem:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")
    item = models.SkillItem(
        skill_id=skill_id,
        title=data.title.strip(),
        point=max(1, data.point),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item

def update_skill_item(db: Session, item_id: int, data: schemas.SkillItemUpdate) -> models.SkillItem:
    item = db.query(models.SkillItem).filter(models.SkillItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="チェック項目が見つかりません")
    if data.title is not None:
        item.title = data.title.strip()
    if data.point is not None:
        item.point = max(1, data.point)
    db.commit()
    db.refresh(item)
    return item

def delete_skill_item(db: Session, item_id: int) -> bool:
    item = db.query(models.SkillItem).filter(models.SkillItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="チェック項目が見つかりません")
    db.delete(item)
    db.commit()
    return True

# --- 4. スキル閾値 (SkillThreshold) ---
def upsert_skill_thresholds(
    db: Session, skill_id: int, data: schemas.SkillThresholdUpsertRequest
) -> List[models.SkillThreshold]:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")

    db.query(models.SkillThreshold).filter(models.SkillThreshold.skill_id == skill_id).delete()
    new_ths = []
    for item in sorted(data.thresholds, key=lambda x: x.level):
        th = models.SkillThreshold(
            skill_id=skill_id,
            level=item.level,
            min_point=item.min_point,
            max_point=item.max_point,
        )
        new_ths.append(th)
        db.add(th)

    db.commit()
    return db.query(models.SkillThreshold).filter(models.SkillThreshold.skill_id == skill_id).order_by(models.SkillThreshold.level.asc()).all()

# --- 5. 職種 (JobType) ---
def create_job_type(db: Session, data: schemas.JobTypeCreate) -> models.JobType:
    existing = db.query(models.JobType).filter(models.JobType.name == data.name.strip()).first()
    if existing:
        raise HTTPException(status_code=400, detail="同名の職種が既に存在します")
    jt = models.JobType(name=data.name.strip(), description=data.description.strip() if data.description else None)
    db.add(jt)
    db.commit()
    db.refresh(jt)
    return jt

def update_job_type(db: Session, job_type_id: int, data: schemas.JobTypeUpdate) -> models.JobType:
    jt = db.query(models.JobType).filter(models.JobType.id == job_type_id).first()
    if not jt:
        raise HTTPException(status_code=404, detail="職種が見つかりません")
    if data.name is not None:
        trimmed = data.name.strip()
        existing = db.query(models.JobType).filter(models.JobType.name == trimmed, models.JobType.id != job_type_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="同名の職種が既に存在します")
        jt.name = trimmed
    if data.description is not None:
        jt.description = data.description.strip()
    db.commit()
    db.refresh(jt)
    return jt

def delete_job_type(db: Session, job_type_id: int) -> bool:
    jt = db.query(models.JobType).filter(models.JobType.id == job_type_id).first()
    if not jt:
        raise HTTPException(status_code=404, detail="職種が見つかりません")
    db.delete(jt)
    db.commit()
    return True

# --- 6. 職種要件・スキル目標ベンチマーク (JobTypeSkill) ---
def upsert_job_type_benchmarks(
    db: Session, job_type_id: int, data: schemas.JobTypeBenchmarksUpsertRequest
) -> List[models.JobTypeSkill]:
    jt = db.query(models.JobType).filter(models.JobType.id == job_type_id).first()
    if not jt:
        raise HTTPException(status_code=404, detail="職種が見つかりません")

    db.query(models.JobTypeSkill).filter(models.JobTypeSkill.job_type_id == job_type_id).delete()

    new_benchmarks = []
    for bm in data.benchmarks:
        if bm.target_level > 0:
            b = models.JobTypeSkill(
                job_type_id=job_type_id,
                skill_id=bm.skill_id,
                target_level=min(5, max(1, bm.target_level)),
            )
            db.add(b)
            new_benchmarks.append(b)

    db.commit()
    return db.query(models.JobTypeSkill).filter(models.JobTypeSkill.job_type_id == job_type_id).all()


# ==========================================
# Phase 10: スキルマトリクス & 全社ヒートマップ CRUD
# ==========================================

def get_skill_matrix(
    db: Session,
    department: Optional[str] = None,
    job_type_id: Optional[int] = None,
) -> schemas.SkillMatrixResponse:
    # 1. 全カテゴリとスキルを取得
    categories_raw = (
        db.query(models.SkillCategory)
        .options(joinedload(models.SkillCategory.skills))
        .order_by(models.SkillCategory.sort_order.asc(), models.SkillCategory.id.asc())
        .all()
    )

    skill_headers: List[schemas.SkillMatrixSkillHeader] = []
    category_summaries: List[schemas.SkillCategorySummary] = []

    for cat in categories_raw:
        cat_skills = sorted(cat.skills, key=lambda s: s.id)
        category_summaries.append(
            schemas.SkillCategorySummary(
                id=cat.id,
                name=cat.name,
                skill_count=len(cat_skills),
            )
        )
        for s in cat_skills:
            skill_headers.append(
                schemas.SkillMatrixSkillHeader(
                    id=s.id,
                    name=s.name,
                    category_id=cat.id,
                    category_name=cat.name,
                )
            )

    # 2. 職種マスタ & 目標ベンチマークマップ
    job_types_raw = db.query(models.JobType).options(joinedload(models.JobType.benchmarks)).all()
    job_type_benchmark_map: Dict[int, Dict[int, int]] = {}
    job_type_list: List[schemas.JobTypeSimple] = []

    for jt in job_types_raw:
        job_type_list.append(schemas.JobTypeSimple(id=jt.id, name=jt.name))
        job_type_benchmark_map[jt.id] = {bm.skill_id: bm.target_level for bm in jt.benchmarks}

    # 3. 社員一覧のクエリ
    q = (
        db.query(models.User)
        .options(
            joinedload(models.User.user_skills),
            joinedload(models.User.target_job_type),
        )
    )

    # フィルター適用
    if department:
        q = q.filter(models.User.department == department)
    if job_type_id:
        q = q.filter(models.User.target_job_type_id == job_type_id)

    users = q.order_by(models.User.id.asc()).all()

    # 全部署一覧（フィルター前の全体から取得）
    all_depts_rows = db.query(models.User.department).distinct().filter(models.User.department != None).all()
    all_depts = sorted([r[0] for r in all_depts_rows if r[0]])

    # 4. マトリクス行の構築
    rows: List[schemas.SkillMatrixRow] = []

    for u in users:
        u_skill_map = {us.skill_id: us.level for us in u.user_skills}
        target_benchmarks = job_type_benchmark_map.get(u.target_job_type_id, {}) if u.target_job_type_id else {}

        cells: Dict[int, schemas.SkillMatrixCell] = {}
        total_level = 0

        for sk in skill_headers:
            lvl = u_skill_map.get(sk.id, 1)  # 未保有時はレベル1
            total_level += lvl
            tgt = target_benchmarks.get(sk.id)
            gap = (lvl - tgt) if tgt is not None else None

            cells[sk.id] = schemas.SkillMatrixCell(
                skill_id=sk.id,
                level=lvl,
                target_level=tgt,
                gap=gap,
            )

        avg_lvl = round(total_level / len(skill_headers), 2) if skill_headers else 1.0

        rows.append(
            schemas.SkillMatrixRow(
                user_id=u.id,
                user_name=u.name,
                email=u.email,
                role=u.role,
                department=u.department or "未配属",
                target_job_type_id=u.target_job_type_id,
                target_job_type_name=u.target_job_type.name if u.target_job_type else None,
                is_mentor=bool(u.is_mentor),
                avg_level=avg_lvl,
                cells=cells,
            )
        )

    return schemas.SkillMatrixResponse(
        skills=skill_headers,
        categories=category_summaries,
        rows=rows,
        departments=all_depts,
        job_types=job_type_list,
        total_users=len(rows),
    )


def get_department_skill_heatmap(db: Session) -> schemas.DepartmentHeatmapResponse:
    # 1. 全スキルヘッダー
    categories_raw = (
        db.query(models.SkillCategory)
        .options(joinedload(models.SkillCategory.skills))
        .order_by(models.SkillCategory.sort_order.asc(), models.SkillCategory.id.asc())
        .all()
    )

    skill_headers: List[schemas.SkillMatrixSkillHeader] = []
    for cat in categories_raw:
        cat_skills = sorted(cat.skills, key=lambda s: s.id)
        for s in cat_skills:
            skill_headers.append(
                schemas.SkillMatrixSkillHeader(
                    id=s.id,
                    name=s.name,
                    category_id=cat.id,
                    category_name=cat.name,
                )
            )

    # 2. 全ユーザー
    users = db.query(models.User).options(joinedload(models.User.user_skills)).all()
    departments_set = {u.department or "未配属" for u in users}
    departments = sorted(list(departments_set))

    # 部署ごとのユーザーマップ
    dept_users: Dict[str, List[models.User]] = {d: [] for d in departments}
    for u in users:
        d = u.department or "未配属"
        dept_users[d].append(u)

    # 3. 部署 × スキルの平均値算出
    cells: List[schemas.DepartmentHeatmapCell] = []
    for dept in departments:
        d_users = dept_users[dept]
        u_count = len(d_users)

        for sk in skill_headers:
            if u_count == 0:
                avg_val = 1.0
            else:
                total_sk_level = 0
                for u in d_users:
                    us = next((x for x in u.user_skills if x.skill_id == sk.id), None)
                    total_sk_level += us.level if us else 1
                avg_val = round(total_sk_level / u_count, 2)

            cells.append(
                schemas.DepartmentHeatmapCell(
                    department=dept,
                    skill_id=sk.id,
                    skill_name=sk.name,
                    category_name=sk.category_name,
                    avg_level=avg_val,
                    user_count=u_count,
                )
            )

    return schemas.DepartmentHeatmapResponse(
        departments=departments,
        skills=skill_headers,
        cells=cells,
    )


# ==========================================
# Step 2: 勉強会チーム ＆ イベント CRUD
# ==========================================

def get_study_groups(db: Session, viewer_id: Optional[int] = None) -> List[schemas.StudyGroupSummaryResponse]:
    """社内勉強会チーム一覧を取得"""
    groups = (
        db.query(models.StudyGroup)
        .filter(models.StudyGroup.is_active == True)
        .options(
            joinedload(models.StudyGroup.category),
            joinedload(models.StudyGroup.leader),
            selectinload(models.StudyGroup.members).joinedload(models.StudyGroupMember.user),
            selectinload(models.StudyGroup.events),
        )
        .order_by(desc(models.StudyGroup.created_at))
        .all()
    )

    now = datetime.utcnow()
    results = []
    for g in groups:
        member_ids = [m.user_id for m in g.members]
        is_member = viewer_id in member_ids if viewer_id else False
        is_leader = (g.leader_id == viewer_id) if viewer_id else False
        upcoming_count = sum(1 for e in g.events if e.end_time >= now)

        results.append(
            schemas.StudyGroupSummaryResponse(
                id=g.id,
                name=g.name,
                description=g.description,
                category_id=g.category_id,
                category_name=g.category.name if g.category else None,
                leader_id=g.leader_id,
                leader_name=g.leader.name if g.leader else "不明",
                icon_name=g.icon_name or "users",
                member_count=len(g.members),
                is_member=is_member,
                is_leader=is_leader,
                upcoming_event_count=upcoming_count,
                created_at=g.created_at,
            )
        )
    return results


def get_study_group_detail(db: Session, group_id: int, viewer_id: Optional[int] = None) -> schemas.StudyGroupDetailResponse:
    """勉強会チーム詳細（メンバー・イベント一覧含む）を取得"""
    g = (
        db.query(models.StudyGroup)
        .filter(models.StudyGroup.id == group_id, models.StudyGroup.is_active == True)
        .options(
            joinedload(models.StudyGroup.category),
            joinedload(models.StudyGroup.leader),
            selectinload(models.StudyGroup.members).joinedload(models.StudyGroupMember.user),
            selectinload(models.StudyGroup.events).joinedload(models.StudyEvent.organizer),
            selectinload(models.StudyGroup.events).joinedload(models.StudyEvent.skill),
            selectinload(models.StudyGroup.events).selectinload(models.StudyEvent.participants).joinedload(models.StudyEventParticipant.user),
        )
        .first()
    )
    if not g:
        raise HTTPException(status_code=404, detail="指定された勉強会チームが見つかりません。")

    now = datetime.utcnow()
    member_ids = [m.user_id for m in g.members]
    is_member = viewer_id in member_ids if viewer_id else False
    is_leader = (g.leader_id == viewer_id) if viewer_id else False
    upcoming_count = sum(1 for e in g.events if e.end_time >= now)

    # メンバー詳細リスト
    member_responses = [
        schemas.StudyGroupMemberResponse(
            id=m.id,
            user_id=m.user_id,
            user_name=m.user.name if m.user else "不明",
            role=m.role,
            department=m.user.department if m.user else None,
            joined_at=m.joined_at,
        )
        for m in g.members
    ]

    # イベント一覧
    event_responses = []
    for e in sorted(g.events, key=lambda x: x.start_time, reverse=True):
        active_participants = [p for p in e.participants if p.status == "attending"]
        p_uids = [p.user_id for p in active_participants]
        is_part = viewer_id in p_uids if viewer_id else False
        is_org = (e.organizer_id == viewer_id) if viewer_id else False
        is_full = bool(e.capacity and len(active_participants) >= e.capacity)

        event_responses.append(
            schemas.StudyEventResponse(
                id=e.id,
                title=e.title,
                description=e.description,
                event_type=e.event_type,
                group_id=e.group_id,
                group_name=g.name,
                organizer_id=e.organizer_id,
                organizer_name=e.organizer.name if e.organizer else "不明",
                start_time=e.start_time,
                end_time=e.end_time,
                location_type=e.location_type,
                location_url=e.location_url,
                capacity=e.capacity,
                skill_id=e.skill_id,
                skill_name=e.skill.name if e.skill else None,
                participant_count=len(active_participants),
                is_participating=is_part,
                is_organizer=is_org,
                is_full=is_full,
                participants=[
                    schemas.StudyEventParticipantResponse(
                        id=p.id,
                        user_id=p.user_id,
                        user_name=p.user.name if p.user else "不明",
                        department=p.user.department if p.user else None,
                        registered_at=p.registered_at,
                    )
                    for p in active_participants
                ],
                created_at=e.created_at,
            )
        )

    return schemas.StudyGroupDetailResponse(
        id=g.id,
        name=g.name,
        description=g.description,
        category_id=g.category_id,
        category_name=g.category.name if g.category else None,
        leader_id=g.leader_id,
        leader_name=g.leader.name if g.leader else "不明",
        icon_name=g.icon_name or "users",
        member_count=len(g.members),
        is_member=is_member,
        is_leader=is_leader,
        upcoming_event_count=upcoming_count,
        created_at=g.created_at,
        members=member_responses,
        events=event_responses,
    )


def create_study_group(db: Session, creator_id: int, data: schemas.StudyGroupCreate) -> schemas.StudyGroupSummaryResponse:
    """社内勉強会チームを新規作成（作成者は自動的にリーダー）"""
    group = models.StudyGroup(
        name=data.name.strip(),
        description=data.description.strip(),
        category_id=data.category_id,
        leader_id=creator_id,
        icon_name=data.icon_name or "users",
        is_active=True,
    )
    db.add(group)
    db.flush()

    # リーダーとしてメンバー登録
    leader_membership = models.StudyGroupMember(
        group_id=group.id,
        user_id=creator_id,
        role="leader",
    )
    db.add(leader_membership)

    record_audit_log(
        db,
        operator_id=creator_id,
        action="CREATE_STUDY_GROUP",
        target_entity="study_group",
        target_id=group.id,
        details=f"Created study group '{group.name}'",
    )
    db.commit()
    db.refresh(group)

    return get_study_group_detail(db, group.id, creator_id)


def join_study_group(db: Session, user_id: int, group_id: int) -> bool:
    """勉強会チームにメンバー参加"""
    group = db.query(models.StudyGroup).filter(models.StudyGroup.id == group_id, models.StudyGroup.is_active == True).first()
    if not group:
        raise HTTPException(status_code=404, detail="勉強会チームが見つかりません。")

    existing = db.query(models.StudyGroupMember).filter(
        models.StudyGroupMember.group_id == group_id,
        models.StudyGroupMember.user_id == user_id,
    ).first()

    if existing:
        return True  # 既に参加中

    member = models.StudyGroupMember(
        group_id=group_id,
        user_id=user_id,
        role="member",
    )
    db.add(member)

    # リーダー宛てに参加通知を送信（自分自身でない場合）
    user = db.query(models.User).filter(models.User.id == user_id).first()
    user_name = user.name if user else "社員"
    if group.leader_id != user_id:
        notif = models.UserNotification(
            user_id=group.leader_id,
            sender_id=user_id,
            notification_type="study_group_join",
            title=f"チーム「{group.name}」に新メンバーが参加しました",
            message=f"{user_name} さんが勉強会チーム【{group.name}】に参加しました！",
            link_url=f"/events?tab=groups&group_id={group.id}",
        )
        db.add(notif)

    record_audit_log(
        db,
        operator_id=user_id,
        action="JOIN_STUDY_GROUP",
        target_entity="study_group",
        target_id=group_id,
        details=f"User {user_id} joined study group '{group.name}'",
    )
    db.commit()
    return True


def leave_study_group(db: Session, user_id: int, group_id: int) -> bool:
    """勉強会チームから脱退（リーダーの場合は脱退不可）"""
    group = db.query(models.StudyGroup).filter(models.StudyGroup.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="勉強会チームが見つかりません。")

    if group.leader_id == user_id:
        raise HTTPException(status_code=400, detail="チームリーダーは脱退できません。解散または管理者に相談してください。")

    member = db.query(models.StudyGroupMember).filter(
        models.StudyGroupMember.group_id == group_id,
        models.StudyGroupMember.user_id == user_id,
    ).first()

    if not member:
        return False

    db.delete(member)
    record_audit_log(
        db,
        operator_id=user_id,
        action="LEAVE_STUDY_GROUP",
        target_entity="study_group",
        target_id=group_id,
        details=f"User {user_id} left study group '{group.name}'",
    )
    db.commit()
    return True


def get_study_events(
    db: Session,
    viewer_id: Optional[int] = None,
    year: Optional[int] = None,
    month: Optional[int] = None,
    group_id: Optional[int] = None,
    skill_id: Optional[int] = None,
    my_events_only: bool = False,
) -> List[schemas.StudyEventResponse]:
    """勉強会イベント一覧を取得（月別・グループ・スキル絞り込み対応）"""
    query = db.query(models.StudyEvent).options(
        joinedload(models.StudyEvent.group),
        joinedload(models.StudyEvent.organizer),
        joinedload(models.StudyEvent.skill),
        selectinload(models.StudyEvent.participants).joinedload(models.StudyEventParticipant.user),
    )

    if group_id:
        query = query.filter(models.StudyEvent.group_id == group_id)
    if skill_id:
        query = query.filter(models.StudyEvent.skill_id == skill_id)

    # 年月絞り込み
    if year and month:
        start_date = datetime(year, month, 1)
        if month == 12:
            end_date = datetime(year + 1, 1, 1)
        else:
            end_date = datetime(year, month + 1, 1)
        query = query.filter(models.StudyEvent.start_time >= start_date, models.StudyEvent.start_time < end_date)

    events = query.order_by(models.StudyEvent.start_time.asc()).all()

    results = []
    for e in events:
        active_participants = [p for p in e.participants if p.status == "attending"]
        p_uids = [p.user_id for p in active_participants]
        is_part = (viewer_id in p_uids) if viewer_id else False
        is_org = (e.organizer_id == viewer_id) if viewer_id else False

        if my_events_only and not (is_part or is_org):
            continue

        is_full = bool(e.capacity and len(active_participants) >= e.capacity)

        results.append(
            schemas.StudyEventResponse(
                id=e.id,
                title=e.title,
                description=e.description,
                event_type=e.event_type,
                group_id=e.group_id,
                group_name=e.group.name if e.group else None,
                organizer_id=e.organizer_id,
                organizer_name=e.organizer.name if e.organizer else "不明",
                start_time=e.start_time,
                end_time=e.end_time,
                location_type=e.location_type,
                location_url=e.location_url,
                capacity=e.capacity,
                skill_id=e.skill_id,
                skill_name=e.skill.name if e.skill else None,
                status=e.status or "upcoming",
                completed_at=e.completed_at,
                participant_count=len(active_participants),
                is_participating=is_part,
                is_organizer=is_org,
                is_full=is_full,
                participants=[
                    schemas.StudyEventParticipantResponse(
                        id=p.id,
                        user_id=p.user_id,
                        user_name=p.user.name if p.user else "不明",
                        department=p.user.department if p.user else None,
                        registered_at=p.registered_at,
                    )
                    for p in active_participants
                ],
                created_at=e.created_at,
            )
        )

    return results


def get_study_event_by_id(db: Session, event_id: int, viewer_id: Optional[int] = None) -> schemas.StudyEventResponse:
    """単一イベントの詳細情報を取得"""
    e = (
        db.query(models.StudyEvent)
        .options(
            joinedload(models.StudyEvent.group),
            joinedload(models.StudyEvent.organizer),
            joinedload(models.StudyEvent.skill),
            selectinload(models.StudyEvent.participants).joinedload(models.StudyEventParticipant.user),
        )
        .filter(models.StudyEvent.id == event_id)
        .first()
    )
    if not e:
        raise HTTPException(status_code=404, detail="イベントが見つかりません。")

    active_participants = [p for p in e.participants if p.status == "attending"]
    p_uids = [p.user_id for p in active_participants]
    is_part = (viewer_id in p_uids) if viewer_id else False
    is_org = (e.organizer_id == viewer_id) if viewer_id else False
    is_full = bool(e.capacity and len(active_participants) >= e.capacity)

    return schemas.StudyEventResponse(
        id=e.id,
        title=e.title,
        description=e.description,
        event_type=e.event_type,
        group_id=e.group_id,
        group_name=e.group.name if e.group else None,
        organizer_id=e.organizer_id,
        organizer_name=e.organizer.name if e.organizer else "不明",
        start_time=e.start_time,
        end_time=e.end_time,
        location_type=e.location_type,
        location_url=e.location_url,
        capacity=e.capacity,
        skill_id=e.skill_id,
        skill_name=e.skill.name if e.skill else None,
        status=e.status or "upcoming",
        completed_at=e.completed_at,
        participant_count=len(active_participants),
        is_participating=is_part,
        is_organizer=is_org,
        is_full=is_full,
        participants=[
            schemas.StudyEventParticipantResponse(
                id=p.id,
                user_id=p.user_id,
                user_name=p.user.name if p.user else "不明",
                department=p.user.department if p.user else None,
                registered_at=p.registered_at,
            )
            for p in active_participants
        ],
        created_at=e.created_at,
    )


def create_study_event(db: Session, organizer_id: int, data: schemas.StudyEventCreate) -> schemas.StudyEventResponse:
    """新規イベント作成（主催者は自動的に参加登録）"""
    if data.end_time <= data.start_time:
        raise HTTPException(status_code=400, detail="終了日時は開始日時より後に設定してください。")

    event = models.StudyEvent(
        title=data.title.strip(),
        description=data.description.strip(),
        event_type=data.event_type,
        group_id=data.group_id,
        organizer_id=organizer_id,
        start_time=data.start_time,
        end_time=data.end_time,
        location_type=data.location_type,
        location_url=data.location_url.strip() if data.location_url else None,
        capacity=data.capacity if data.capacity and data.capacity > 0 else None,
        skill_id=data.skill_id,
    )
    db.add(event)
    db.flush()

    # 主催者を参加登録
    organizer_part = models.StudyEventParticipant(
        event_id=event.id,
        user_id=organizer_id,
        status="attending",
    )
    db.add(organizer_part)

    # グループ紐づけがある場合、グループメンバー全員（主催者除く）に開催通知
    if event.group_id:
        group = db.query(models.StudyGroup).options(selectinload(models.StudyGroup.members)).filter(models.StudyGroup.id == event.group_id).first()
        if group:
            for m in group.members:
                if m.user_id != organizer_id:
                    notif = models.UserNotification(
                        user_id=m.user_id,
                        sender_id=organizer_id,
                        notification_type="study_event_created",
                        title=f"【{group.name}】新しいイベントが企画されました！",
                        message=f"「{event.title}」の参加受付が開始されました（{event.start_time.strftime('%m/%d %H:%M')}〜）",
                        link_url=f"/events?event_id={event.id}",
                    )
                    db.add(notif)

    record_audit_log(
        db,
        operator_id=organizer_id,
        action="CREATE_STUDY_EVENT",
        target_entity="study_event",
        target_id=event.id,
        details=f"Created event '{event.title}' (type={event.event_type})",
    )
    db.commit()
    db.refresh(event)

    return get_study_event_by_id(db, event_id=event.id, viewer_id=organizer_id)


def toggle_event_participation(db: Session, user_id: int, event_id: int) -> dict:
    """イベント参加登録 / キャンセル切り替え"""
    event = (
        db.query(models.StudyEvent)
        .options(
            joinedload(models.StudyEvent.organizer),
            selectinload(models.StudyEvent.participants),
        )
        .filter(models.StudyEvent.id == event_id)
        .first()
    )
    if not event:
        raise HTTPException(status_code=404, detail="指定されたイベントが見つかりません。")

    active_participants = [p for p in event.participants if p.status == "attending"]
    existing_participant = next((p for p in event.participants if p.user_id == user_id), None)

    if existing_participant and existing_participant.status == "attending":
        # 主催者はキャンセル不可
        if event.organizer_id == user_id:
            raise HTTPException(status_code=400, detail="主催者は参加をキャンセルできません。")
        existing_participant.status = "canceled"
        is_participating = False
        action_log = "CANCEL_STUDY_EVENT_PARTICIPATION"
    else:
        # 参加登録: 定員チェック
        if event.capacity and len(active_participants) >= event.capacity:
            raise HTTPException(status_code=400, detail="このイベントは定員に達したため、参加登録できません。")

        if existing_participant:
            existing_participant.status = "attending"
            existing_participant.registered_at = datetime.utcnow()
        else:
            new_p = models.StudyEventParticipant(
                event_id=event_id,
                user_id=user_id,
                status="attending",
            )
            db.add(new_p)

        is_participating = True
        action_log = "REGISTER_STUDY_EVENT_PARTICIPATION"

        # 主催者宛てに参加通知（自分自身でない場合）
        if event.organizer_id != user_id:
            user = db.query(models.User).filter(models.User.id == user_id).first()
            user_name = user.name if user else "社員"
            notif = models.UserNotification(
                user_id=event.organizer_id,
                sender_id=user_id,
                notification_type="study_event_registered",
                title=f"「{event.title}」に参加登録がありました",
                message=f"{user_name} さんが「{event.title}」に参加登録しました！",
                link_url=f"/events?event_id={event.id}",
            )
            db.add(notif)

    record_audit_log(
        db,
        operator_id=user_id,
        action=action_log,
        target_entity="study_event",
        target_id=event_id,
        details=f"User {user_id} toggled participation on event {event_id} (attending={is_participating})",
    )
    db.commit()

    # 最新の参加者数と満席フラグを再計算
    new_active_count = len([p for p in event.participants if p.status == "attending"])
    is_full = bool(event.capacity and new_active_count >= event.capacity)

    return {
        "event_id": event_id,
        "is_participating": is_participating,
        "participant_count": new_active_count,
        "is_full": is_full,
    }


def add_points_to_user_skill(db: Session, user_id: int, skill_id: int, points: int) -> models.UserSkill:
    """ユーザーのスキルにポイントを加算し、レベルを再計算"""
    user_skill = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == user_id, models.UserSkill.skill_id == skill_id)
        .first()
    )
    if not user_skill:
        user_skill = models.UserSkill(
            user_id=user_id,
            skill_id=skill_id,
            total_point=0,
            level=1,
        )
        db.add(user_skill)
        db.flush()

    user_skill.total_point += points

    # 閾値に基づいてレベル再計算
    thresholds = (
        db.query(models.SkillThreshold)
        .filter(models.SkillThreshold.skill_id == skill_id)
        .order_by(models.SkillThreshold.level.asc())
        .all()
    )
    new_level = 1
    if thresholds:
        for th in thresholds:
            if th.min_point <= user_skill.total_point:
                new_level = th.level
    else:
        tp = user_skill.total_point
        if tp >= 101:
            new_level = 5
        elif tp >= 61:
            new_level = 4
        elif tp >= 31:
            new_level = 3
        elif tp >= 11:
            new_level = 2
        else:
            new_level = 1

    user_skill.level = new_level
    return user_skill


def complete_study_event(db: Session, event_id: int, user: models.User) -> schemas.StudyEventCompleteResponse:
    """勉強会イベントの開催完了・実績確定処理（登壇者+2pt/参加者+1pt、登壇バッジ付与、通知送付）"""
    event = (
        db.query(models.StudyEvent)
        .options(
            joinedload(models.StudyEvent.organizer),
            joinedload(models.StudyEvent.skill),
            selectinload(models.StudyEvent.participants).joinedload(models.StudyEventParticipant.user),
        )
        .filter(models.StudyEvent.id == event_id)
        .first()
    )
    if not event:
        raise HTTPException(status_code=404, detail="イベントが見つかりません。")

    if event.organizer_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="イベントの開催完了を確定できるのは主催者または管理者のみです。")

    if event.status == "completed":
        raise HTTPException(status_code=400, detail="このイベントは既に開催完了・実績確定済みです。")

    # ステータス更新
    event.status = "completed"
    event.completed_at = datetime.utcnow()

    organizer_points_added = 0
    participant_points_added = 0
    badge_awarded_name = None

    # スキル加点（イベントにスキルが紐付いている場合）
    if event.skill_id:
        # 主催者（登壇者）: +2pt
        add_points_to_user_skill(db, event.organizer_id, event.skill_id, 2)
        organizer_points_added = 2

        # 参加者: +1pt（主催者除く）
        for p in event.participants:
            if p.status == "attending" and p.user_id != event.organizer_id:
                add_points_to_user_skill(db, p.user_id, event.skill_id, 1)
                participant_points_added = 1

    # 主催者に「勉強会スピーカー」バッジを付与
    speaker_badge = db.query(models.Badge).filter(models.Badge.name == "勉強会スピーカー").first()
    if not speaker_badge:
        speaker_badge = models.Badge(
            name="勉強会スピーカー",
            badge_tier="gold",
            icon_type="award",
            description="社内勉強会やLT会で登壇・主催したナレッジリーダーに授与される称号",
        )
        db.add(speaker_badge)
        db.flush()

    awarded = award_badge(db, event.organizer_id, speaker_badge.id)
    if awarded:
        badge_awarded_name = speaker_badge.name

    # 通知発行
    skill_info = f"（対象スキル: {event.skill.name}）" if event.skill else ""

    # 主催者への通知
    create_notification(
        db,
        user_id=event.organizer_id,
        notification_type="event_completed",
        title="勉強会主催の実績が確定しました",
        message=f"勉強会「{event.title}」の開催を完了しました。登壇ボーナス（+{organizer_points_added}pt）{skill_info}が付与され、「勉強会スピーカー」バッジを獲得しました！",
        link_url=f"/events?event_id={event.id}",
    )

    # 参加者への通知
    updated_participants_count = 0
    for p in event.participants:
        if p.status == "attending" and p.user_id != event.organizer_id:
            updated_participants_count += 1
            create_notification(
                db,
                user_id=p.user_id,
                notification_type="event_completed",
                title="勉強会の参加実績が確定しました",
                message=f"勉強会「{event.title}」の開催が完了し、参加スキルポイント（+{participant_points_added}pt）{skill_info}が付与されました。",
                link_url=f"/events?event_id={event.id}",
            )

    record_audit_log(
        db,
        operator_id=user.id,
        action="COMPLETE_STUDY_EVENT",
        target_entity="study_event",
        target_id=event.id,
        details=f"User {user.id} marked event {event.id} as completed. Org points: +{organizer_points_added}, Part points: +{participant_points_added}",
    )

    db.commit()

    return schemas.StudyEventCompleteResponse(
        event_id=event.id,
        status="completed",
        organizer_id=event.organizer_id,
        organizer_name=event.organizer.name if event.organizer else "不明",
        organizer_points_added=organizer_points_added,
        participant_points_added=participant_points_added,
        participants_updated_count=updated_participants_count,
        badge_awarded_to_organizer=badge_awarded_name,
        message=f"勉強会「{event.title}」の開催完了・実績を確定しました。",
    )


# ==========================================
# Phase 12: オンボーディング ＆ ネクストアクション CRUD
# ==========================================

def _recalculate_user_skill_no_commit(db: Session, user_id: int, skill_id: int) -> models.UserSkill:
    """トランザクション内でコミットせずにスキル合計点・レベル・変動履歴を再計算"""
    checked_items = (
        db.query(models.SkillItem)
        .join(models.UserSkillItem, models.UserSkillItem.skill_item_id == models.SkillItem.id)
        .filter(
            models.UserSkillItem.user_id == user_id,
            models.SkillItem.skill_id == skill_id,
        )
        .all()
    )
    total_point = sum(item.point for item in checked_items)

    thresholds = (
        db.query(models.SkillThreshold)
        .filter(models.SkillThreshold.skill_id == skill_id)
        .order_by(models.SkillThreshold.level.asc())
        .all()
    )

    level = 1
    if thresholds:
        for th in thresholds:
            if th.min_point <= total_point:
                level = th.level
    else:
        if total_point >= 101:
            level = 5
        elif total_point >= 61:
            level = 4
        elif total_point >= 31:
            level = 3
        elif total_point >= 11:
            level = 2
        else:
            level = 1

    user_skill = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == user_id, models.UserSkill.skill_id == skill_id)
        .first()
    )

    prev_level = user_skill.level if user_skill else 1
    prev_point = user_skill.total_point if user_skill else 0

    if not user_skill:
        user_skill = models.UserSkill(
            user_id=user_id,
            skill_id=skill_id,
            total_point=total_point,
            level=level,
        )
        db.add(user_skill)
    else:
        user_skill.total_point = total_point
        user_skill.level = level

    if prev_level != level or prev_point != total_point:
        db.add(
            models.UserSkillHistory(
                user_id=user_id,
                skill_id=skill_id,
                previous_level=prev_level,
                new_level=level,
                previous_point=prev_point,
                new_point=total_point,
            )
        )

    db.flush()
    return user_skill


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
        user.onboarding_completed_at = datetime.utcnow()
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
    now_utc = datetime.utcnow()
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

    role_summary = schemas.NextActionRoleSummary(
        role=user.role,
        subordinates_count=subordinates_count,
        incomplete_onboarding_subordinates_count=incomplete_sub_count,
        draft_courses_count=draft_courses_count,
        pending_drafts_count=pending_drafts_count,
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


# ==========================================
# Phase 13: 業務経歴書（現場アサイン提出用）CRUD
# ==========================================

def calculate_age(birth_date: Optional[date], ref_date: Optional[date] = None) -> Optional[int]:
    """生年月日から基準日時点の満年齢を算出"""
    if not birth_date:
        return None
    ref = ref_date or date.today()
    age = ref.year - birth_date.year
    if (ref.month, ref.day) < (birth_date.month, birth_date.day):
        age -= 1
    return max(0, age)


def _parse_ym(ym: Optional[str]) -> Optional[tuple]:
    if not ym:
        return None
    m = re.match(r"^\s*(\d{4})[-/](\d{1,2})\s*$", ym)
    if not m:
        return None
    year, month = int(m.group(1)), int(m.group(2))
    if not (1 <= month <= 12):
        return None
    return (year, month)


def calculate_months_inclusive(
    start_ym: Optional[str],
    end_ym: Optional[str] = None,
    ref_date: Optional[date] = None,
) -> Optional[int]:
    """期間（YYYY-MM〜YYYY-MM / None=当月）の稼働月数を両端含む (diff + 1) で算出"""
    start_parsed = _parse_ym(start_ym)
    if not start_parsed:
        return None
    sy, sm = start_parsed
    if end_ym:
        end_parsed = _parse_ym(end_ym)
        if not end_parsed:
            return None
        ey, em = end_parsed
    else:
        ref = ref_date or date.today()
        ey, em = ref.year, ref.month

    months = (ey - sy) * 12 + (em - sm) + 1
    return max(0, months)


def format_duration_ja(months: Optional[int]) -> str:
    """月数を '〇年〇ヶ月' 形式へ変換"""
    if months is None:
        return ""
    if months <= 0:
        return "0ヶ月"
    years, rem = divmod(months, 12)
    if years > 0:
        return f"{years}年{rem}ヶ月"
    return f"{rem}ヶ月"


def _parse_phases(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    raw_s = raw.strip()
    if raw_s.startswith("["):
        try:
            parsed = json.loads(raw_s)
            if isinstance(parsed, list):
                return [str(x).strip() for x in parsed if str(x).strip()]
        except Exception:
            pass
    return [p.strip() for p in raw_s.split(",") if p.strip()]


def _serialize_phases(phases: List[str]) -> str:
    cleaned = [p.strip() for p in (phases or []) if p and p.strip()]
    return json.dumps(cleaned, ensure_ascii=False)


def _normalize_ym_or_raise(ym: Optional[str], field_label: str, required: bool = False) -> Optional[str]:
    if ym is None or not str(ym).strip():
        if required:
            raise HTTPException(status_code=400, detail=f"{field_label}は YYYY-MM 形式で入力してください")
        return None
    parsed = _parse_ym(str(ym))
    if not parsed:
        raise HTTPException(status_code=400, detail=f"{field_label}の形式が不正です（YYYY-MM 形式で入力してください）")
    return f"{parsed[0]:04d}-{parsed[1]:02d}"


def get_career_sheet(db: Session, target_user_id: int, viewer: models.User) -> schemas.CareerSheetResponse:
    """閲覧権限チェックの上、業務経歴書データ一式（既存スキル・取得資格自動連携含む）を返却"""
    target_user = (
        db.query(models.User)
        .options(
            joinedload(models.User.target_job_type),
            joinedload(models.User.career_profile),
            selectinload(models.User.career_skills).joinedload(models.UserCareerSkill.skill),
            selectinload(models.User.project_histories),
            selectinload(models.User.user_certifications).joinedload(models.UserCertification.certification),
            selectinload(models.User.user_skills),
        )
        .filter(models.User.id == target_user_id)
        .first()
    )
    if not target_user:
        raise HTTPException(status_code=404, detail="対象ユーザーが見つかりません")

    if not check_career_sheet_view_permission(db, target_user_id=target_user_id, viewer_user_id=viewer.id, viewer=viewer):
        raise HTTPException(
            status_code=403,
            detail="このユーザーの業務経歴書を閲覧する権限がありません（本人・上長・管理職・管理者・営業担当のみ）",
        )

    can_edit = check_career_sheet_edit_permission(db, target_user_id=target_user_id, viewer_user_id=viewer.id, viewer=viewer)

    # 基本情報・自己アピール
    cp = target_user.career_profile
    if cp:
        age = calculate_age(cp.birth_date)
        total_exp_months = calculate_months_inclusive(cp.career_start_ym, None)
        profile_res = schemas.CareerProfileResponse(
            company_name=cp.company_name,
            full_name=cp.full_name or target_user.name,
            full_name_kana=cp.full_name_kana,
            initial=cp.initial,
            employee_code=cp.employee_code,
            gender=cp.gender,
            birth_date=cp.birth_date,
            address_prefecture=cp.address_prefecture,
            address_detail=cp.address_detail,
            nearest_station=cp.nearest_station,
            education=cp.education,
            career_start_ym=cp.career_start_ym,
            self_pr=cp.self_pr,
            age=age,
            total_experience_months=total_exp_months,
            total_experience_label=format_duration_ja(total_exp_months) if total_exp_months is not None else None,
            updated_at=cp.updated_at,
        )
    else:
        profile_res = schemas.CareerProfileResponse(
            full_name=target_user.name,
        )

    # Currere 保有スキル候補一覧（全マスタスキル＋現在Lv/ポイント）
    user_skills_map = {us.skill_id: us for us in target_user.user_skills}
    all_skills = (
        db.query(models.Skill)
        .options(joinedload(models.Skill.category))
        .all()
    )
    currere_skills: List[schemas.CurrereLinkedSkillCandidate] = []
    for sk in all_skills:
        us = user_skills_map.get(sk.id)
        currere_skills.append(
            schemas.CurrereLinkedSkillCandidate(
                skill_id=sk.id,
                skill_name=sk.name,
                category_name=sk.category.name if sk.category else "その他",
                level=us.level if us else 1,
                total_point=us.total_point if us else 0,
            )
        )
    currere_skills.sort(key=lambda x: (-x.total_point, -x.level, x.skill_id))

    # 業務経歴書スキルセット（Currere Lv 自動結合）
    career_skills_sorted = sorted(target_user.career_skills, key=lambda x: (x.sort_order, x.id))
    career_skills_res: List[schemas.CareerSkillResponse] = []
    for cs in career_skills_sorted:
        linked_us = user_skills_map.get(cs.skill_id) if cs.skill_id else None
        career_skills_res.append(
            schemas.CareerSkillResponse(
                id=cs.id,
                skill_id=cs.skill_id,
                skill_name=cs.skill_name,
                category_name=cs.category_name,
                experience_years=cs.experience_years,
                note=cs.note,
                is_visible=bool(cs.is_visible),
                sort_order=cs.sort_order,
                currere_level=linked_us.level if linked_us else (1 if cs.skill_id else None),
            )
        )

    # 取得資格（既存 user_certification 自動連携）
    certifications_res: List[schemas.UserCertificationResponse] = []
    for uc in target_user.user_certifications:
        if uc.certification:
            certifications_res.append(
                schemas.UserCertificationResponse(
                    id=uc.id,
                    certification_id=uc.certification_id,
                    name=uc.certification.name,
                    issuer=uc.certification.issuer,
                    acquired_date=uc.acquired_date,
                )
            )

    # 業務経歴明細（sort_order 昇順、同順なら start_ym 降順＝最新が上）
    projects_sorted = sorted(
        target_user.project_histories,
        key=lambda p: (p.sort_order, -(int(p.start_ym.replace("-", "")) if _parse_ym(p.start_ym) else 0), p.id),
    )
    projects_res: List[schemas.ProjectHistoryResponse] = []
    for ph in projects_sorted:
        dur_months = calculate_months_inclusive(ph.start_ym, ph.end_ym) or 0
        projects_res.append(
            schemas.ProjectHistoryResponse(
                id=ph.id,
                sort_order=ph.sort_order,
                start_ym=ph.start_ym,
                end_ym=ph.end_ym,
                industry=ph.industry,
                project_title=ph.project_title,
                project_summary=ph.project_summary,
                environment=ph.environment,
                languages_tools=ph.languages_tools,
                role_name=ph.role_name,
                team_size=ph.team_size,
                phases=_parse_phases(ph.phases),
                duration_months=dur_months,
                duration_label=format_duration_ja(dur_months),
            )
        )

    return schemas.CareerSheetResponse(
        user_id=target_user.id,
        user_name=target_user.name,
        user_email=target_user.email,
        department=target_user.department,
        role=target_user.role,
        user_department=target_user.department,
        user_role=target_user.role,
        target_job_type_name=target_user.target_job_type.name if target_user.target_job_type else None,
        age=profile_res.age,
        total_experience_months=profile_res.total_experience_months,
        can_view=True,
        can_edit=can_edit,
        profile=profile_res,
        career_skills=career_skills_res,
        currere_skills=currere_skills,
        certifications=certifications_res,
        projects=projects_res,
    )


def save_career_sheet(
    db: Session,
    target_user_id: int,
    viewer: models.User,
    payload: schemas.CareerSheetUpdateRequest,
) -> schemas.CareerSheetResponse:
    """業務経歴書（基本情報・自己PR・スキルセット・業務経歴明細）を1トランザクションで一括保存"""
    target_user = db.query(models.User).filter(models.User.id == target_user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="対象ユーザーが見つかりません")

    if not check_career_sheet_edit_permission(db, target_user_id=target_user_id, viewer_user_id=viewer.id, viewer=viewer):
        raise HTTPException(
            status_code=403,
            detail="業務経歴書を編集する権限がありません（本人または管理者のみ編集可能です）",
        )

    p_in = payload.profile
    norm_career_start_ym = _normalize_ym_or_raise(p_in.career_start_ym, "業務開始年月", required=False)

    # 1. UserCareerProfile Upsert
    cp = db.query(models.UserCareerProfile).filter(models.UserCareerProfile.user_id == target_user_id).first()
    if not cp:
        cp = models.UserCareerProfile(user_id=target_user_id)
        db.add(cp)

    cp.company_name = p_in.company_name
    cp.full_name = p_in.full_name or target_user.name
    cp.full_name_kana = p_in.full_name_kana
    cp.initial = p_in.initial
    cp.employee_code = p_in.employee_code
    cp.gender = p_in.gender
    cp.birth_date = p_in.birth_date
    cp.address_prefecture = p_in.address_prefecture
    cp.address_detail = p_in.address_detail
    cp.nearest_station = p_in.nearest_station
    cp.education = p_in.education
    cp.career_start_ym = norm_career_start_ym
    cp.self_pr = p_in.self_pr
    cp.updated_at = datetime.utcnow()

    # 2. UserCareerSkill 一括置換
    valid_skill_ids = {s.id for s in db.query(models.Skill.id).all()}
    db.query(models.UserCareerSkill).filter(models.UserCareerSkill.user_id == target_user_id).delete(
        synchronize_session=False
    )
    for idx, sk in enumerate(payload.career_skills):
        if not sk.skill_name or not sk.skill_name.strip():
            continue
        linked_id = sk.skill_id if (sk.skill_id is not None and sk.skill_id in valid_skill_ids) else None
        db.add(
            models.UserCareerSkill(
                user_id=target_user_id,
                skill_id=linked_id,
                skill_name=sk.skill_name.strip(),
                category_name=(sk.category_name or "").strip() or None,
                experience_years=max(0.0, float(sk.experience_years)),
                note=(sk.note or "").strip() or None,
                is_visible=bool(sk.is_visible),
                sort_order=sk.sort_order if sk.sort_order is not None else idx,
            )
        )

    # 3. UserProjectHistory 一括置換
    db.query(models.UserProjectHistory).filter(models.UserProjectHistory.user_id == target_user_id).delete(
        synchronize_session=False
    )
    for idx, proj in enumerate(payload.projects):
        norm_start = _normalize_ym_or_raise(proj.start_ym, f"案件{idx + 1}の開始年月", required=True)
        norm_end = _normalize_ym_or_raise(proj.end_ym, f"案件{idx + 1}の終了年月", required=False)
        if norm_end and norm_end < norm_start:
            raise HTTPException(
                status_code=400,
                detail=f"案件{idx + 1}の終了年月は開始年月以降を指定してください",
            )
        db.add(
            models.UserProjectHistory(
                user_id=target_user_id,
                sort_order=proj.sort_order if proj.sort_order is not None else idx,
                start_ym=norm_start,
                end_ym=norm_end,
                industry=(proj.industry or "").strip() or None,
                project_title=(proj.project_title or "").strip() or None,
                project_summary=(proj.project_summary or "").strip(),
                environment=(proj.environment or "").strip() or None,
                languages_tools=(proj.languages_tools or "").strip() or None,
                role_name=(proj.role_name or "").strip() or None,
                team_size=(proj.team_size or "").strip() or None,
                phases=_serialize_phases(proj.phases),
            )
        )

    # 4. 監査ログ記録
    db.add(
        models.AuditLog(
            operator_id=viewer.id,
            action="UPDATE_CAREER_SHEET",
            target_entity="career_sheet",
            target_id=target_user_id,
            details=f"Updated career sheet for user {target_user_id} (skills={len(payload.career_skills)}, projects={len(payload.projects)}, by={viewer.role})",
        )
    )

    db.commit()
    return get_career_sheet(db, target_user_id=target_user_id, viewer=viewer)


# ==========================================
# Phase 14: AIエージェント連携 (MCP / PAT) ＆ 承認レビュー CRUD
# ==========================================

MAX_ACTIVE_API_TOKENS = 5


def _build_token_summary(t: models.UserApiToken, now_utc: Optional[datetime] = None) -> schemas.McpTokenSummary:
    now = now_utc or datetime.utcnow()
    is_expired = t.expires_at is not None and t.expires_at <= now
    is_active = t.revoked_at is None and not is_expired
    return schemas.McpTokenSummary(
        id=t.id,
        name=t.name,
        token_prefix=t.token_prefix,
        expires_at=t.expires_at,
        last_used_at=t.last_used_at,
        revoked_at=t.revoked_at,
        is_active=is_active,
        created_at=t.created_at,
    )


def list_user_api_tokens(db: Session, user: models.User) -> List[schemas.McpTokenSummary]:
    now_utc = datetime.utcnow()
    tokens = (
        db.query(models.UserApiToken)
        .filter(models.UserApiToken.user_id == user.id)
        .order_by(models.UserApiToken.created_at.desc(), models.UserApiToken.id.desc())
        .all()
    )
    return [_build_token_summary(t, now_utc) for t in tokens]


def create_user_api_token(
    db: Session,
    user: models.User,
    req: schemas.McpTokenCreateRequest,
) -> tuple[schemas.McpTokenSummary, str]:
    from . import auth

    name = (req.name or "").strip()
    if not name or len(name) > 100:
        raise HTTPException(status_code=400, detail="トークン名は1〜100文字で入力してください。")

    if req.expires_in_days is None or req.expires_in_days < 1 or req.expires_in_days > 365:
        raise HTTPException(
            status_code=400,
            detail="有効期限は 1〜365 日の範囲で指定してください（無期限トークンは発行できません）。",
        )

    now_utc = datetime.utcnow()
    existing = (
        db.query(models.UserApiToken)
        .filter(models.UserApiToken.user_id == user.id, models.UserApiToken.revoked_at.is_(None))
        .all()
    )
    active_count = sum(1 for t in existing if t.expires_at is None or t.expires_at > now_utc)
    if active_count >= MAX_ACTIVE_API_TOKENS:
        raise HTTPException(
            status_code=400,
            detail=f"有効なAPIトークンの上限（{MAX_ACTIVE_API_TOKENS}本）に達しています。不要なトークンを失効させてから再発行してください。",
        )

    plain_token, token_prefix, token_hash = auth.generate_pat_token()
    expires_at = now_utc + timedelta(days=req.expires_in_days)

    token_row = models.UserApiToken(
        user_id=user.id,
        name=name,
        token_prefix=token_prefix,
        token_hash=token_hash,
        expires_at=expires_at,
    )
    db.add(token_row)
    db.flush()

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="CREATE_API_TOKEN",
            target_entity="user_api_token",
            target_id=token_row.id,
            details=f"Issued PAT '{name}' (prefix={token_prefix}, expires_in_days={req.expires_in_days})",
        )
    )
    db.commit()
    db.refresh(token_row)
    return _build_token_summary(token_row, now_utc), plain_token


def revoke_user_api_token(db: Session, user: models.User, token_id: int) -> schemas.McpTokenRevokeResponse:
    token_row = (
        db.query(models.UserApiToken)
        .filter(models.UserApiToken.id == token_id, models.UserApiToken.user_id == user.id)
        .first()
    )
    if not token_row:
        raise HTTPException(status_code=404, detail="指定されたAPIトークンが見つかりません。")

    now_utc = datetime.utcnow()
    if token_row.revoked_at is None:
        token_row.revoked_at = now_utc
        db.add(
            models.AuditLog(
                operator_id=user.id,
                action="REVOKE_API_TOKEN",
                target_entity="user_api_token",
                target_id=token_row.id,
                details=f"Revoked PAT '{token_row.name}' (prefix={token_row.token_prefix})",
            )
        )
        db.commit()
        db.refresh(token_row)

    return schemas.McpTokenRevokeResponse(
        message="APIトークンを失効させました。",
        id=token_row.id,
        revoked_at=token_row.revoked_at,
    )


def get_admin_drafts(db: Session, user: models.User) -> schemas.AdminDraftsResponse:
    """承認者（manager / admin）向けに全ユーザーの下書き記事・非公開スニペット・下書きコースを一括取得"""
    if user.role not in ("admin", "manager"):
        raise HTTPException(
            status_code=403,
            detail="下書きレビュー・承認一覧を閲覧する権限がありません（管理職または管理者のみ）。",
        )

    # 1. 下書き記事 (is_published == False)
    draft_articles = (
        db.query(models.Article)
        .options(
            joinedload(models.Article.author).joinedload(models.User.target_job_type),
            joinedload(models.Article.skill),
        )
        .filter(models.Article.is_published == False)
        .order_by(models.Article.updated_at.desc(), models.Article.id.desc())
        .all()
    )
    article_res: List[schemas.ArticleSummaryResponse] = []
    for a in draft_articles:
        plain_text = re.sub(r"[#*`>|~-]", "", a.content or "").strip()
        excerpt = plain_text[:140] + ("..." if len(plain_text) > 140 else "")
        article_res.append(
            schemas.ArticleSummaryResponse(
                id=a.id,
                title=a.title,
                excerpt=excerpt,
                author_id=a.author_id,
                author_name=a.author.name if a.author else "不明",
                author_job_type=a.author.target_job_type.name if a.author and a.author.target_job_type else None,
                skill_id=a.skill_id,
                skill_name=a.skill.name if a.skill else None,
                is_published=a.is_published,
                tags=parse_tags_str(a.tags),
                likes_count=a.likes_count,
                views_count=a.views_count,
                has_liked=False,
                has_bookmarked=False,
                created_at=a.created_at,
                updated_at=a.updated_at,
            )
        )

    # 2. 非公開スニペット (is_public == False)
    private_snippets = (
        db.query(models.CodeSnippet)
        .options(
            joinedload(models.CodeSnippet.author),
            joinedload(models.CodeSnippet.skill),
        )
        .filter(models.CodeSnippet.is_public == False)
        .order_by(models.CodeSnippet.updated_at.desc(), models.CodeSnippet.id.desc())
        .all()
    )
    snippet_res: List[schemas.CodeSnippetResponse] = [
        schemas.CodeSnippetResponse(
            id=s.id,
            title=s.title,
            description=s.description,
            filename=s.filename,
            language=s.language,
            code_content=s.code_content,
            author_id=s.author_id,
            author_name=s.author.name if s.author else "不明",
            skill_id=s.skill_id,
            skill_name=s.skill.name if s.skill else None,
            is_public=s.is_public,
            has_bookmarked=False,
            created_at=s.created_at,
            updated_at=s.updated_at,
        )
        for s in private_snippets
    ]

    # 3. 下書き学習コース (is_published == False, is_archived == False)
    draft_courses = (
        db.query(models.Course)
        .options(
            joinedload(models.Course.author),
            joinedload(models.Course.skill),
            joinedload(models.Course.linked_skill_item),
            joinedload(models.Course.badge),
            joinedload(models.Course.quiz),
            joinedload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
            selectinload(models.Course.lessons),
        )
        .filter(models.Course.is_published == False, models.Course.is_archived == False)
        .order_by(models.Course.id.desc())
        .all()
    )
    course_res: List[schemas.CourseAdminSummary] = []
    for c in draft_courses:
        track = c.track_associations[0].track if c.track_associations else None
        course_res.append(
            schemas.CourseAdminSummary(
                id=c.id,
                title=c.title,
                description=c.description,
                skill_id=c.skill_id,
                skill_name=c.skill.name if c.skill else None,
                difficulty_level=c.difficulty_level,
                estimated_minutes=c.estimated_minutes,
                sort_order=c.sort_order,
                is_published=c.is_published,
                is_archived=c.is_archived,
                author_id=c.author_id,
                author_name=c.author.name if c.author else None,
                track_id=track.id if track else None,
                track_title=track.title if track else None,
                lessons_count=len(c.lessons),
                has_quiz=c.quiz is not None,
                has_badge=c.badge is not None,
                badge_tier=c.badge.badge_tier if c.badge else None,
                badge_name=c.badge.name if c.badge else None,
                linked_skill_item_id=c.linked_skill_item_id,
                linked_skill_item_title=c.linked_skill_item.title if c.linked_skill_item else None,
            )
        )

    counts = schemas.AdminDraftCounts(
        articles=len(article_res),
        snippets=len(snippet_res),
        courses=len(course_res),
        total=len(article_res) + len(snippet_res) + len(course_res),
    )
    return schemas.AdminDraftsResponse(
        articles=article_res,
        snippets=snippet_res,
        courses=course_res,
        counts=counts,
        total_count=counts.total,
    )


def publish_or_toggle_article(
    db: Session,
    article_id: int,
    user: models.User,
    target_state: Optional[bool] = None,
) -> schemas.ArticlePublishResponse:
    article = db.query(models.Article).filter(models.Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")

    if article.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="この記事を公開・非公開にする権限がありません。")

    new_state = target_state if target_state is not None else (not article.is_published)
    was_published = article.is_published
    article.is_published = new_state
    article.updated_at = datetime.utcnow()

    is_approval = new_state and not was_published and article.author_id != user.id
    audit_action = "APPROVE_PUBLISH_ARTICLE" if is_approval else "TOGGLE_ARTICLE_PUBLISH"
    db.add(
        models.AuditLog(
            operator_id=user.id,
            action=audit_action,
            target_entity="article",
            target_id=article.id,
            details=f"Set is_published={new_state} for article '{article.title}' (by={user.role})",
        )
    )
    db.commit()
    db.refresh(article)

    if is_approval:
        create_notification(
            db,
            user_id=article.author_id,
            sender_id=user.id,
            notification_type="article_published",
            title="技術記事が承認・公開されました",
            message=f"下書き記事「{article.title}」が {user.name} さんにより承認・公開されました！",
            link_url=f"/knowledge/articles/{article.id}",
        )

    msg = "技術記事を公開しました。" if new_state else "技術記事を下書き（非公開）に戻しました。"
    return schemas.ArticlePublishResponse(
        id=article.id,
        title=article.title,
        is_published=article.is_published,
        message=msg,
    )


def publish_or_toggle_snippet(
    db: Session,
    snippet_id: int,
    user: models.User,
    target_state: Optional[bool] = None,
) -> schemas.SnippetPublishResponse:
    snippet = db.query(models.CodeSnippet).filter(models.CodeSnippet.id == snippet_id).first()
    if not snippet:
        raise HTTPException(status_code=404, detail="スニペットが見つかりません。")

    if snippet.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="このスニペットを公開・非公開にする権限がありません。")

    new_state = target_state if target_state is not None else (not snippet.is_public)
    was_public = snippet.is_public
    snippet.is_public = new_state
    snippet.updated_at = datetime.utcnow()

    is_approval = new_state and not was_public and snippet.author_id != user.id
    audit_action = "APPROVE_PUBLISH_SNIPPET" if is_approval else "TOGGLE_SNIPPET_PUBLISH"
    db.add(
        models.AuditLog(
            operator_id=user.id,
            action=audit_action,
            target_entity="code_snippet",
            target_id=snippet.id,
            details=f"Set is_public={new_state} for snippet '{snippet.title}' (by={user.role})",
        )
    )
    db.commit()
    db.refresh(snippet)

    if is_approval:
        create_notification(
            db,
            user_id=snippet.author_id,
            sender_id=user.id,
            notification_type="snippet_published",
            title="コードスニペットが承認・公開されました",
            message=f"非公開スニペット「{snippet.title}」が {user.name} さんにより承認・公開されました！",
            link_url="/knowledge",
        )

    msg = "コードスニペットを公開しました。" if new_state else "コードスニペットを非公開に戻しました。"
    return schemas.SnippetPublishResponse(
        id=snippet.id,
        title=snippet.title,
        is_public=snippet.is_public,
        message=msg,
    )


# --- MCP バックエンド専用ツール CRUD（多層公開安全ガード・二重ロック実装） ---

def mcp_list_skills(db: Session) -> list:
    categories = (
        db.query(models.SkillCategory)
        .options(selectinload(models.SkillCategory.skills))
        .order_by(models.SkillCategory.sort_order.asc())
        .all()
    )
    return [
        {
            "category_id": cat.id,
            "category_name": cat.name,
            "skills": [
                {
                    "skill_id": sk.id,
                    "name": sk.name,
                    "description": sk.description,
                }
                for sk in cat.skills
            ],
        }
        for cat in categories
    ]


def mcp_search_articles(
    db: Session,
    query: Optional[str] = None,
    skill_id: Optional[int] = None,
    tag: Optional[str] = None,
    limit: int = 10,
) -> list:
    """公開済み技術記事のみを検索（他者の下書きは絶対に露出しない）"""
    safe_limit = max(1, min(limit, 50))
    q = (
        db.query(models.Article)
        .options(joinedload(models.Article.author), joinedload(models.Article.skill))
        .filter(models.Article.is_published == True)
    )
    if skill_id:
        q = q.filter(models.Article.skill_id == skill_id)
    if tag and tag.strip():
        clean_tag = tag.strip().lstrip("#").strip()
        q = q.filter(models.Article.tags.ilike(f"%{clean_tag}%"))
    if query and query.strip():
        s = f"%{query.strip()}%"
        q = q.filter(
            or_(
                models.Article.title.ilike(s),
                models.Article.content.ilike(s),
                models.Article.tags.ilike(s),
            )
        )
    articles = q.order_by(models.Article.created_at.desc()).limit(safe_limit).all()
    return [
        {
            "id": a.id,
            "title": a.title,
            "excerpt": re.sub(r"[#*`>|~-]", "", a.content or "").strip()[:160],
            "author_name": a.author.name if a.author else "不明",
            "skill_id": a.skill_id,
            "skill_name": a.skill.name if a.skill else None,
            "tags": parse_tags_str(a.tags),
            "likes_count": a.likes_count,
            "is_published": True,
            "created_at": a.created_at.isoformat(),
        }
        for a in articles
    ]


def mcp_get_article(db: Session, user: models.User, article_id: int) -> dict:
    """公開済み記事または本人の下書き記事のみ取得（他者の下書きは admin でも MCP では拒否）"""
    a = (
        db.query(models.Article)
        .options(joinedload(models.Article.author), joinedload(models.Article.skill))
        .filter(models.Article.id == article_id)
        .first()
    )
    if not a:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")
    if not a.is_published and a.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者の下書き記事は MCP 経由では閲覧できません。")
    return {
        "id": a.id,
        "title": a.title,
        "content": a.content,
        "author_id": a.author_id,
        "author_name": a.author.name if a.author else "不明",
        "skill_id": a.skill_id,
        "skill_name": a.skill.name if a.skill else None,
        "tags": parse_tags_str(a.tags),
        "is_published": a.is_published,
        "likes_count": a.likes_count,
        "created_at": a.created_at.isoformat(),
        "updated_at": a.updated_at.isoformat(),
    }


def mcp_search_snippets(
    db: Session,
    query: Optional[str] = None,
    skill_id: Optional[int] = None,
    language: Optional[str] = None,
    limit: int = 10,
) -> list:
    """公開済みコードスニペットのみ検索（他者の非公開スニペットは絶対に露出しない）"""
    safe_limit = max(1, min(limit, 50))
    q = (
        db.query(models.CodeSnippet)
        .options(joinedload(models.CodeSnippet.author), joinedload(models.CodeSnippet.skill))
        .filter(models.CodeSnippet.is_public == True)
    )
    if skill_id:
        q = q.filter(models.CodeSnippet.skill_id == skill_id)
    if language and language.strip():
        q = q.filter(models.CodeSnippet.language.ilike(language.strip()))
    if query and query.strip():
        s = f"%{query.strip()}%"
        q = q.filter(
            or_(
                models.CodeSnippet.title.ilike(s),
                models.CodeSnippet.description.ilike(s),
                models.CodeSnippet.filename.ilike(s),
                models.CodeSnippet.code_content.ilike(s),
            )
        )
    snippets = q.order_by(models.CodeSnippet.created_at.desc()).limit(safe_limit).all()
    return [
        {
            "id": s.id,
            "title": s.title,
            "description": s.description,
            "filename": s.filename,
            "language": s.language,
            "author_name": s.author.name if s.author else "不明",
            "skill_id": s.skill_id,
            "skill_name": s.skill.name if s.skill else None,
            "is_public": True,
            "created_at": s.created_at.isoformat(),
        }
        for s in snippets
    ]


def mcp_get_snippet(db: Session, user: models.User, snippet_id: int) -> dict:
    """公開済みスニペットまたは本人の非公開スニペットのみ取得"""
    s = (
        db.query(models.CodeSnippet)
        .options(joinedload(models.CodeSnippet.author), joinedload(models.CodeSnippet.skill))
        .filter(models.CodeSnippet.id == snippet_id)
        .first()
    )
    if not s:
        raise HTTPException(status_code=404, detail="スニペットが見つかりません。")
    if not s.is_public and s.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者の非公開スニペットは MCP 経由では閲覧できません。")
    return {
        "id": s.id,
        "title": s.title,
        "description": s.description,
        "filename": s.filename,
        "language": s.language,
        "code_content": s.code_content,
        "author_id": s.author_id,
        "author_name": s.author.name if s.author else "不明",
        "skill_id": s.skill_id,
        "skill_name": s.skill.name if s.skill else None,
        "is_public": s.is_public,
        "created_at": s.created_at.isoformat(),
        "updated_at": s.updated_at.isoformat(),
    }


def mcp_search_courses(
    db: Session,
    query: Optional[str] = None,
    skill_id: Optional[int] = None,
    limit: int = 10,
) -> dict:
    """公開済みコースおよびトラック一覧を検索"""
    safe_limit = max(1, min(limit, 50))
    q = (
        db.query(models.Course)
        .options(
            joinedload(models.Course.skill),
            joinedload(models.Course.quiz),
            selectinload(models.Course.lessons),
            selectinload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
        )
        .filter(models.Course.is_published == True, models.Course.is_archived == False)
    )
    if skill_id:
        q = q.filter(models.Course.skill_id == skill_id)
    if query and query.strip():
        s = f"%{query.strip()}%"
        q = q.filter(
            or_(
                models.Course.title.ilike(s),
                models.Course.description.ilike(s),
            )
        )
    courses = q.order_by(models.Course.sort_order.asc(), models.Course.id.desc()).limit(safe_limit).all()
    tracks = (
        db.query(models.LearningTrack)
        .filter(models.LearningTrack.is_published == True)
        .order_by(models.LearningTrack.sort_order.asc())
        .all()
    )
    return {
        "tracks": [{"id": t.id, "title": t.title, "description": t.description} for t in tracks],
        "courses": [
            {
                "id": c.id,
                "title": c.title,
                "description": c.description,
                "skill_id": c.skill_id,
                "skill_name": c.skill.name if c.skill else None,
                "difficulty_level": c.difficulty_level,
                "estimated_minutes": c.estimated_minutes,
                "lessons_count": len(c.lessons),
                "has_quiz": c.quiz is not None,
                "track_id": c.track_associations[0].track.id if c.track_associations and c.track_associations[0].track else None,
                "track_title": c.track_associations[0].track.title if c.track_associations and c.track_associations[0].track else None,
                "is_published": True,
            }
            for c in courses
        ],
    }


def mcp_get_course_detail(db: Session, user: models.User, course_id: int) -> dict:
    """公開済みコースまたは本人の下書きコースの詳細を取得"""
    c = (
        db.query(models.Course)
        .options(
            joinedload(models.Course.skill),
            joinedload(models.Course.quiz).selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices),
            selectinload(models.Course.lessons),
            selectinload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
        )
        .filter(models.Course.id == course_id, models.Course.is_archived == False)
        .first()
    )
    if not c:
        raise HTTPException(status_code=404, detail="コースが見つかりません。")
    if not c.is_published and c.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者の下書きコースは MCP 経由では閲覧できません。")

    quiz_info = None
    if c.quiz:
        quiz_info = {
            "id": c.quiz.id,
            "title": c.quiz.title,
            "passing_percentage": c.quiz.passing_percentage,
            "questions_count": len(c.quiz.questions),
        }
        # 本人の下書きコースのみ設問詳細を返却（公開コースの正解漏洩を防止）
        if not c.is_published and c.author_id == user.id:
            quiz_info["questions"] = [
                {
                    "id": q.id,
                    "question_text": q.question_text,
                    "explanation": q.explanation,
                    "sort_order": q.sort_order,
                    "choices": [
                        {"id": ch.id, "choice_text": ch.choice_text, "is_correct": ch.is_correct}
                        for ch in q.choices
                    ],
                }
                for q in c.quiz.questions
            ]

    return {
        "id": c.id,
        "title": c.title,
        "description": c.description,
        "skill_id": c.skill_id,
        "skill_name": c.skill.name if c.skill else None,
        "difficulty_level": c.difficulty_level,
        "estimated_minutes": c.estimated_minutes,
        "is_published": c.is_published,
        "author_id": c.author_id,
        "lessons": [
            {
                "id": l.id,
                "title": l.title,
                "sort_order": l.sort_order,
                "content_type": l.content_type,
                "content_body": l.content_body,
                "media_url": l.media_url,
            }
            for l in sorted(c.lessons, key=lambda x: (x.sort_order, x.id))
        ],
        "quiz": quiz_info,
    }


def mcp_list_my_drafts(db: Session, user: models.User) -> dict:
    """呼び出し元本人が作成した未公開下書き一覧のみを返却"""
    articles = (
        db.query(models.Article)
        .filter(models.Article.author_id == user.id, models.Article.is_published == False)
        .order_by(models.Article.updated_at.desc())
        .all()
    )
    snippets = (
        db.query(models.CodeSnippet)
        .filter(models.CodeSnippet.author_id == user.id, models.CodeSnippet.is_public == False)
        .order_by(models.CodeSnippet.updated_at.desc())
        .all()
    )
    courses = (
        db.query(models.Course)
        .options(selectinload(models.Course.lessons), joinedload(models.Course.quiz))
        .filter(
            models.Course.author_id == user.id,
            models.Course.is_published == False,
            models.Course.is_archived == False,
        )
        .order_by(models.Course.id.desc())
        .all()
    )
    return {
        "user": {"id": user.id, "name": user.name, "role": user.role, "is_mentor": bool(user.is_mentor)},
        "articles": [
            {
                "id": a.id,
                "title": a.title,
                "skill_id": a.skill_id,
                "tags": parse_tags_str(a.tags),
                "is_published": False,
                "updated_at": a.updated_at.isoformat(),
            }
            for a in articles
        ],
        "snippets": [
            {
                "id": s.id,
                "title": s.title,
                "filename": s.filename,
                "language": s.language,
                "skill_id": s.skill_id,
                "is_public": False,
                "updated_at": s.updated_at.isoformat(),
            }
            for s in snippets
        ],
        "courses": [
            {
                "id": c.id,
                "title": c.title,
                "skill_id": c.skill_id,
                "difficulty_level": c.difficulty_level,
                "lessons_count": len(c.lessons),
                "has_quiz": c.quiz is not None,
                "is_published": False,
            }
            for c in courses
        ],
    }


def mcp_create_article_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    data: schemas.McpArticleDraftCreate,
) -> dict:
    """技術記事を下書き（is_published=False 強制）で新規作成"""
    article = models.Article(
        title=data.title.strip(),
        content=data.content,
        author_id=user.id,
        skill_id=data.skill_id if data.skill_id and data.skill_id > 0 else None,
        is_published=False,  # 絶対ルール：ハードコードで下書き強制
        tags=serialize_tags_list(data.tags),
    )
    db.add(article)
    db.flush()
    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_CREATE_ARTICLE_DRAFT",
            target_entity="article",
            target_id=article.id,
            details=f"MCP created draft article '{article.title}' (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(article)
    return {
        "id": article.id,
        "title": article.title,
        "is_published": False,
        "status": "draft",
        "review_path": f"/knowledge/articles/{article.id}",
        "message": "技術記事を下書き（非公開）として保存しました。公開はWeb画面で承認者による確認後に実施してください。",
    }


def mcp_update_article_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    article_id: int,
    data: schemas.McpArticleDraftUpdate,
) -> dict:
    """本人の下書き記事のみ更新（公開済み・他者記事は admin でも MCP では 403 拒否）"""
    article = db.query(models.Article).filter(models.Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")
    if article.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者の記事は MCP 経由では更新できません。")
    if article.is_published:
        raise HTTPException(status_code=403, detail="公開済みの記事は MCP 経由では更新できません。Web画面から編集してください。")

    if data.title is not None:
        article.title = data.title.strip()
    if data.content is not None:
        article.content = data.content
    if data.skill_id is not None:
        article.skill_id = data.skill_id if data.skill_id > 0 else None
    if data.tags is not None:
        article.tags = serialize_tags_list(data.tags)
    article.is_published = False  # 二重ロック
    article.updated_at = datetime.utcnow()

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_UPDATE_ARTICLE_DRAFT",
            target_entity="article",
            target_id=article.id,
            details=f"MCP updated draft article '{article.title}' (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(article)
    return {
        "id": article.id,
        "title": article.title,
        "is_published": False,
        "status": "draft",
        "review_path": f"/knowledge/articles/{article.id}",
        "message": "下書き記事を更新しました（非公開のまま維持されています）。",
    }


def mcp_create_snippet_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    data: schemas.McpSnippetDraftCreate,
) -> dict:
    """コードスニペットを非公開（is_public=False 強制）で新規作成"""
    snippet = models.CodeSnippet(
        title=data.title.strip(),
        description=data.description,
        filename=data.filename.strip(),
        language=data.language.strip().lower(),
        code_content=data.code_content,
        author_id=user.id,
        skill_id=data.skill_id if data.skill_id and data.skill_id > 0 else None,
        is_public=False,  # 絶対ルール：ハードコードで非公開強制
    )
    db.add(snippet)
    db.flush()
    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_CREATE_SNIPPET_DRAFT",
            target_entity="code_snippet",
            target_id=snippet.id,
            details=f"MCP created private snippet '{snippet.title}' (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(snippet)
    return {
        "id": snippet.id,
        "title": snippet.title,
        "filename": snippet.filename,
        "language": snippet.language,
        "is_public": False,
        "status": "private_draft",
        "review_path": "/admin/reviews",
        "message": "コードスニペットを非公開（下書き）として保存しました。公開はWeb画面で承認者による確認後に実施してください。",
    }


def mcp_update_snippet_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    snippet_id: int,
    data: schemas.McpSnippetDraftUpdate,
) -> dict:
    """本人の非公開スニペットのみ更新（公開済み・他者スニペットは admin でも MCP では 403 拒否）"""
    snippet = db.query(models.CodeSnippet).filter(models.CodeSnippet.id == snippet_id).first()
    if not snippet:
        raise HTTPException(status_code=404, detail="スニペットが見つかりません。")
    if snippet.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者のスニペットは MCP 経由では更新できません。")
    if snippet.is_public:
        raise HTTPException(status_code=403, detail="公開済みのスニペットは MCP 経由では更新できません。Web画面から編集してください。")

    if data.title is not None:
        snippet.title = data.title.strip()
    if data.description is not None:
        snippet.description = data.description
    if data.filename is not None:
        snippet.filename = data.filename.strip()
    if data.language is not None:
        snippet.language = data.language.strip().lower()
    if data.code_content is not None:
        snippet.code_content = data.code_content
    if data.skill_id is not None:
        snippet.skill_id = data.skill_id if data.skill_id > 0 else None
    snippet.is_public = False  # 二重ロック
    snippet.updated_at = datetime.utcnow()

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_UPDATE_SNIPPET_DRAFT",
            target_entity="code_snippet",
            target_id=snippet.id,
            details=f"MCP updated private snippet '{snippet.title}' (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(snippet)
    return {
        "id": snippet.id,
        "title": snippet.title,
        "is_public": False,
        "status": "private_draft",
        "message": "非公開スニペットを更新しました（非公開のまま維持されています）。",
    }


def mcp_create_course_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    data: schemas.McpCourseDraftCreate,
) -> dict:
    """学習コースを下書き（is_published=False 強制）で新規作成（既存CMS権限: creator/manager/admin/is_mentor）"""
    check_cms_permission(user)

    course = models.Course(
        title=data.title.strip(),
        description=data.description,
        skill_id=data.skill_id if data.skill_id and data.skill_id > 0 else None,
        difficulty_level=data.difficulty_level or "intermediate",
        estimated_minutes=max(5, int(data.estimated_minutes or 30)),
        sort_order=0,
        is_published=False,  # 絶対ルール：ハードコードで下書き強制
        is_archived=False,
        author_id=user.id,
    )
    db.add(course)
    db.flush()

    if data.track_id:
        track = db.query(models.LearningTrack).filter(models.LearningTrack.id == data.track_id).first()
        if not track:
            raise HTTPException(status_code=404, detail="指定されたラーニングトラックが見つかりません。")
        max_order = (
            db.query(models.LearningTrackCourse)
            .filter(models.LearningTrackCourse.track_id == track.id)
            .count()
        )
        db.add(
            models.LearningTrackCourse(
                track_id=track.id,
                course_id=course.id,
                sort_order=max_order + 1,
            )
        )

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_CREATE_COURSE_DRAFT",
            target_entity="course",
            target_id=course.id,
            details=f"MCP created draft course '{course.title}' (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(course)
    return {
        "id": course.id,
        "title": course.title,
        "is_published": False,
        "status": "draft",
        "review_path": f"/admin/courses/{course.id}/edit",
        "message": "学習コースを下書き（非公開）として作成しました。単元やクイズを追加後、Web画面で承認・公開してください。",
    }


def _assert_own_draft_course_for_mcp(db: Session, user: models.User, course_id: int) -> models.Course:
    check_cms_permission(user)
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="コースが見つかりません。")
    if course.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者のコースは MCP 経由では編集できません。")
    if course.is_published or course.is_archived:
        raise HTTPException(status_code=403, detail="公開済みまたはアーカイブ済みのコースは MCP 経由では編集できません。")
    return course


def mcp_add_lesson_to_course_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    course_id: int,
    data: schemas.McpLessonDraftCreate,
) -> dict:
    """本人の下書きコースへ単元を追加（公開済み・他者コースは 403 拒否）"""
    course = _assert_own_draft_course_for_mcp(db, user, course_id)

    sort_order = data.sort_order
    if sort_order is None:
        existing_cnt = db.query(models.Lesson).filter(models.Lesson.course_id == course.id).count()
        sort_order = existing_cnt + 1

    lesson = models.Lesson(
        course_id=course.id,
        title=data.title.strip(),
        sort_order=sort_order,
        content_type=data.content_type or "markdown",
        content_body=data.content_body,
        media_url=data.media_url,
        is_published=True,  # 単元自体はコース公開時に表示される構成（コース自体が is_published=False で保護）
    )
    db.add(lesson)
    db.flush()
    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_ADD_LESSON_DRAFT",
            target_entity="lesson",
            target_id=lesson.id,
            details=f"MCP added lesson '{lesson.title}' to draft course {course.id} (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(lesson)
    return {
        "id": lesson.id,
        "course_id": course.id,
        "title": lesson.title,
        "sort_order": lesson.sort_order,
        "course_is_published": False,
        "message": "下書きコースに単元を追加しました。",
    }


def mcp_upsert_quiz_for_course_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    course_id: int,
    data: schemas.McpQuizDraftUpsert,
) -> dict:
    """本人の下書きコースへ修了クイズを設定・更新（公開済み・他者コースは 403 拒否）"""
    course = _assert_own_draft_course_for_mcp(db, user, course_id)

    if not data.questions:
        raise HTTPException(status_code=400, detail="クイズには1問以上の設問を指定してください。")
    for idx, q in enumerate(data.questions, start=1):
        if len(q.choices) < 2:
            raise HTTPException(status_code=400, detail=f"設問{idx}には2つ以上の選択肢を指定してください。")
        if not any(ch.is_correct for ch in q.choices):
            raise HTTPException(status_code=400, detail=f"設問{idx}には1つ以上の正解選択肢を指定してください。")

    quiz = db.query(models.CourseQuiz).filter(models.CourseQuiz.course_id == course.id).first()
    if quiz:
        quiz.title = data.title.strip()
        quiz.passing_percentage = max(1, min(100, int(data.passing_percentage)))
        # 既存設問を置換
        for old_q in list(quiz.questions):
            db.delete(old_q)
        db.flush()
    else:
        quiz = models.CourseQuiz(
            course_id=course.id,
            title=data.title.strip(),
            passing_percentage=max(1, min(100, int(data.passing_percentage))),
        )
        db.add(quiz)
        db.flush()

    for q_idx, q_in in enumerate(data.questions, start=1):
        q_row = models.QuizQuestion(
            quiz_id=quiz.id,
            question_text=q_in.question_text,
            explanation=q_in.explanation,
            sort_order=q_in.sort_order if q_in.sort_order else q_idx,
        )
        db.add(q_row)
        db.flush()
        for c_idx, ch_in in enumerate(q_in.choices, start=1):
            db.add(
                models.QuizChoice(
                    question_id=q_row.id,
                    choice_text=ch_in.choice_text,
                    is_correct=bool(ch_in.is_correct),
                    sort_order=ch_in.sort_order if ch_in.sort_order else c_idx,
                )
            )

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_UPSERT_QUIZ_DRAFT",
            target_entity="course_quiz",
            target_id=course.id,
            details=f"MCP upserted quiz '{quiz.title}' ({len(data.questions)} questions) for draft course {course.id} (token={token.token_prefix})",
        )
    )
    db.commit()
    return {
        "quiz_id": quiz.id,
        "course_id": course.id,
        "title": quiz.title,
        "passing_percentage": quiz.passing_percentage,
        "questions_count": len(data.questions),
        "course_is_published": False,
        "message": "下書きコースに修了クイズを設定しました。",
    }


# ==========================================
# Phase 15: 現場・参画プロジェクト管理 CRUD
# ==========================================

PROJECT_MANAGER_ROLES = ("admin", "manager", "sales")
RELEASE_SOON_DAYS = 60


def is_project_manager_role(user: Optional[models.User]) -> bool:
    return bool(user and user.role in PROJECT_MANAGER_ROLES)


def _require_project_manager(user: models.User):
    if not is_project_manager_role(user):
        raise HTTPException(
            status_code=403,
            detail="この操作には営業担当（sales）・管理職（manager）・管理者（admin）のいずれかの権限が必要です。",
        )


def _parse_json_str_list(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    raw_s = raw.strip()
    if raw_s.startswith("["):
        try:
            parsed = json.loads(raw_s)
            if isinstance(parsed, list):
                return [str(x).strip() for x in parsed if str(x).strip()]
        except Exception:
            pass
    return [x.strip() for x in raw_s.split(",") if x.strip()]


def _serialize_json_str_list(items: Optional[List[str]]) -> str:
    seen = set()
    cleaned: List[str] = []
    for item in items or []:
        s = str(item).strip()
        if s and s not in seen:
            seen.add(s)
            cleaned.append(s)
    return json.dumps(cleaned, ensure_ascii=False)


def _validate_date_range(start_d: Optional[date], end_d: Optional[date], label: str):
    if start_d and end_d and end_d < start_d:
        raise HTTPException(status_code=400, detail=f"{label}の終了日は開始日以降を指定してください。")


def _calc_release_status(status: str, end_d: Optional[date], today: Optional[date] = None) -> tuple[Optional[int], bool]:
    if status != "active" or end_d is None:
        return (None, False)
    ref = today or date.today()
    days_left = (end_d - ref).days
    return (days_left, days_left <= RELEASE_SOON_DAYS)


def _classify_availability(total_pct: int) -> str:
    if total_pct <= 0:
        return "bench"
    if total_pct < 100:
        return "partial"
    if total_pct == 100:
        return "full"
    return "overloaded"


def _build_project_skill_items(project: models.Project) -> List[schemas.ProjectSkillItem]:
    items: List[schemas.ProjectSkillItem] = []
    for ps in project.project_skills or []:
        if ps.skill:
            items.append(
                schemas.ProjectSkillItem(
                    skill_id=ps.skill.id,
                    skill_name=ps.skill.name,
                    category_name=ps.skill.category.name if ps.skill.category else "",
                )
            )
    items.sort(key=lambda x: x.skill_id)
    return items


def _build_assignment_response(
    assignment: models.ProjectAssignment,
    include_financials: bool,
    include_importance: Optional[bool] = None,
    today: Optional[date] = None,
) -> schemas.ProjectAssignmentResponse:
    project = assignment.project
    account = project.account if project else None
    user = assignment.user
    show_imp = include_financials if include_importance is None else include_importance
    days_left, releasing_soon = _calc_release_status(assignment.status, assignment.end_date, today=today)
    skills = _build_project_skill_items(project) if project else []
    custom_techs = _parse_json_str_list(project.custom_technologies if project else None)
    resolved_account_name = account.name if account else (project.client_name if project else None)

    return schemas.ProjectAssignmentResponse(
        id=assignment.id,
        project_id=assignment.project_id,
        project_name=project.name if project else "",
        account_id=project.account_id if project else None,
        account_name=resolved_account_name,
        account_importance=(account.importance if account else "B") if show_imp else None,
        project_importance=(project.importance if project else "B") if show_imp else None,
        project_status=project.status if project else "active",
        project_contract_type=project.contract_type if project else "ses",
        project_work_style=project.work_style if project else "hybrid",
        project_client_name=resolved_account_name,
        user_id=assignment.user_id,
        user_name=user.name if user else "",
        user_department=user.department if user else None,
        user_role=user.role if user else "general",
        status=assignment.status,
        allocation_percentage=assignment.allocation_percentage,
        role_name=assignment.role_name,
        phases=_parse_phases(assignment.phases),
        start_date=assignment.start_date,
        end_date=assignment.end_date,
        days_until_release=days_left,
        is_releasing_soon=releasing_soon,
        billing_unit_price=assignment.billing_unit_price if include_financials else None,
        cost_unit_price=assignment.cost_unit_price if include_financials else None,
        work_memo=assignment.work_memo,
        skills=skills,
        custom_technologies=custom_techs,
        environment=project.environment if project else None,
        industry=project.industry if project else None,
        project_description=project.description if project else None,
        created_at=assignment.created_at,
        updated_at=assignment.updated_at,
    )


def _build_project_response(
    project: models.Project,
    today: Optional[date] = None,
) -> schemas.ProjectResponse:
    skills = _build_project_skill_items(project)
    custom_techs = _parse_json_str_list(project.custom_technologies)
    account = project.account
    account_name = account.name if account else (project.client_name or "")
    account_importance = account.importance if account else "B"
    account_industry = account.industry if account else None
    account_is_inhouse = bool(account.is_inhouse) if account else False

    assignment_responses = [
        _build_assignment_response(a, include_financials=True, include_importance=True, today=today)
        for a in (project.assignments or [])
    ]

    active_list = [a for a in assignment_responses if a.status == "active"]
    active_member_count = len({a.user_id for a in active_list})
    total_allocation_fte = round(sum(a.allocation_percentage for a in active_list) / 100.0, 2)
    releasing_soon_count = sum(1 for a in active_list if a.is_releasing_soon)

    monthly_revenue = sum(
        int(round((a.billing_unit_price or 0) * (a.allocation_percentage / 100.0)))
        for a in active_list
        if a.billing_unit_price
    )
    monthly_cost = sum(
        int(round((a.cost_unit_price or 0) * (a.allocation_percentage / 100.0)))
        for a in active_list
        if a.cost_unit_price
    )
    monthly_gross_profit = monthly_revenue - monthly_cost if (monthly_revenue or monthly_cost) else 0
    gross_margin_pct = (
        round((monthly_gross_profit / monthly_revenue) * 100.0, 1)
        if monthly_revenue > 0
        else None
    )

    return schemas.ProjectResponse(
        id=project.id,
        account_id=project.account_id,
        account_name=account_name,
        account_importance=account_importance,
        account_industry=account_industry,
        account_is_inhouse=account_is_inhouse,
        name=project.name,
        client_name=account_name,
        industry=project.industry,
        importance=project.importance,
        status=project.status,
        contract_type=project.contract_type,
        work_style=project.work_style,
        location=project.location,
        start_date=project.start_date,
        end_date=project.end_date,
        contract_amount=project.contract_amount,
        sales_owner_id=project.sales_owner_id,
        sales_owner_name=project.sales_owner.name if project.sales_owner else None,
        manager_id=project.manager_id,
        manager_name=project.manager.name if project.manager else None,
        skills=skills,
        custom_technologies=custom_techs,
        environment=project.environment,
        description=project.description,
        internal_notes=project.internal_notes,
        assignments=assignment_responses,
        active_member_count=active_member_count,
        total_allocation_fte=total_allocation_fte,
        releasing_soon_count=releasing_soon_count,
        monthly_revenue_estimate=monthly_revenue,
        monthly_cost_estimate=monthly_cost,
        monthly_gross_profit=monthly_gross_profit,
        gross_margin_pct=gross_margin_pct,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


def _sort_project_responses(items: List[schemas.ProjectResponse]) -> List[schemas.ProjectResponse]:
    importance_rank = {"S": 0, "A": 1, "B": 2, "C": 3}
    return sorted(
        items,
        key=lambda p: (
            0 if p.status == "active" else (1 if p.status == "planned" else 2),
            importance_rank.get(p.importance, 9),
            -p.id,
        ),
    )


def _build_account_response(
    account: models.ClientAccount,
    project_responses: List[schemas.ProjectResponse],
) -> schemas.AccountResponse:
    sorted_projects = _sort_project_responses(project_responses)
    active_projs = [p for p in sorted_projects if p.status == "active"]
    active_member_ids = {
        a.user_id
        for p in active_projs
        for a in p.assignments
        if a.status == "active"
    }
    monthly_rev = sum(p.monthly_revenue_estimate for p in active_projs)
    contract_total = sum(p.contract_amount or 0 for p in active_projs if p.contract_amount)

    return schemas.AccountResponse(
        id=account.id,
        name=account.name,
        importance=account.importance,
        industry=account.industry,
        is_inhouse=bool(account.is_inhouse),
        sales_owner_id=account.sales_owner_id,
        sales_owner_name=account.sales_owner.name if account.sales_owner else None,
        location=account.location,
        website_url=account.website_url,
        description=account.description,
        internal_notes=account.internal_notes,
        projects=sorted_projects,
        project_count=len(sorted_projects),
        active_project_count=len(active_projs),
        active_member_count=len(active_member_ids),
        monthly_revenue_estimate=monthly_rev,
        contract_amount_total=contract_total,
        created_at=account.created_at,
        updated_at=account.updated_at,
    )


def _sort_account_responses(items: List[schemas.AccountResponse]) -> List[schemas.AccountResponse]:
    importance_rank = {"S": 0, "A": 1, "B": 2, "C": 3}
    return sorted(
        items,
        key=lambda a: (
            1 if a.is_inhouse else 0,
            importance_rank.get(a.importance, 9),
            a.id,
        ),
    )


def _query_account_with_relations(db: Session, account_id: int) -> Optional[models.ClientAccount]:
    return (
        db.query(models.ClientAccount)
        .options(
            joinedload(models.ClientAccount.sales_owner),
            joinedload(models.ClientAccount.projects).joinedload(models.Project.sales_owner),
            joinedload(models.ClientAccount.projects).joinedload(models.Project.manager),
            joinedload(models.ClientAccount.projects)
            .joinedload(models.Project.project_skills)
            .joinedload(models.ProjectSkill.skill)
            .joinedload(models.Skill.category),
            joinedload(models.ClientAccount.projects)
            .joinedload(models.Project.assignments)
            .joinedload(models.ProjectAssignment.user),
        )
        .filter(models.ClientAccount.id == account_id)
        .first()
    )


def get_accounts(db: Session, viewer: models.User) -> List[schemas.AccountResponse]:
    _require_project_manager(viewer)
    today = date.today()
    accounts = (
        db.query(models.ClientAccount)
        .options(
            joinedload(models.ClientAccount.sales_owner),
            joinedload(models.ClientAccount.projects).joinedload(models.Project.sales_owner),
            joinedload(models.ClientAccount.projects).joinedload(models.Project.manager),
            joinedload(models.ClientAccount.projects)
            .joinedload(models.Project.project_skills)
            .joinedload(models.ProjectSkill.skill)
            .joinedload(models.Skill.category),
            joinedload(models.ClientAccount.projects)
            .joinedload(models.Project.assignments)
            .joinedload(models.ProjectAssignment.user),
        )
        .all()
    )
    responses = [
        _build_account_response(
            acc,
            [_build_project_response(p, today=today) for p in (acc.projects or [])],
        )
        for acc in accounts
    ]
    return _sort_account_responses(responses)


def create_account(
    db: Session,
    data: schemas.AccountCreate,
    viewer: models.User,
) -> schemas.AccountResponse:
    _require_project_manager(viewer)
    clean_name = data.name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="アカウント名を入力してください。")

    dup = db.query(models.ClientAccount).filter(models.ClientAccount.name == clean_name).first()
    if dup:
        raise HTTPException(status_code=400, detail="同じ名称のアカウントが既に存在します。")

    acc = models.ClientAccount(
        name=clean_name,
        importance=data.importance,
        industry=(data.industry or "").strip() or None,
        is_inhouse=bool(data.is_inhouse),
        sales_owner_id=data.sales_owner_id,
        location=(data.location or "").strip() or None,
        website_url=(data.website_url or "").strip() or None,
        description=(data.description or "").strip() or None,
        internal_notes=(data.internal_notes or "").strip() or None,
    )
    db.add(acc)
    db.flush()
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CREATE_ACCOUNT",
        target_entity="client_account",
        target_id=acc.id,
        details=f"Created client_account '{acc.name}' (importance={acc.importance})",
    )
    db.commit()
    loaded = _query_account_with_relations(db, acc.id)
    return _build_account_response(loaded, [])


def update_account(
    db: Session,
    account_id: int,
    data: schemas.AccountUpdate,
    viewer: models.User,
) -> schemas.AccountResponse:
    _require_project_manager(viewer)
    acc = db.query(models.ClientAccount).filter(models.ClientAccount.id == account_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="指定されたアカウントが見つかりません。")

    fields_set = data.model_fields_set
    if "name" in fields_set and data.name is not None:
        clean_name = data.name.strip()
        if not clean_name:
            raise HTTPException(status_code=400, detail="アカウント名を入力してください。")
        dup = (
            db.query(models.ClientAccount)
            .filter(models.ClientAccount.name == clean_name, models.ClientAccount.id != account_id)
            .first()
        )
        if dup:
            raise HTTPException(status_code=400, detail="同じ名称のアカウントが既に存在します。")
        acc.name = clean_name
        db.query(models.Project).filter(models.Project.account_id == account_id).update(
            {"client_name": clean_name}, synchronize_session=False
        )
    if "importance" in fields_set and data.importance is not None:
        acc.importance = data.importance
    if "industry" in fields_set:
        acc.industry = (data.industry or "").strip() or None
    if "is_inhouse" in fields_set and data.is_inhouse is not None:
        acc.is_inhouse = bool(data.is_inhouse)
    if "sales_owner_id" in fields_set:
        acc.sales_owner_id = data.sales_owner_id
    if "location" in fields_set:
        acc.location = (data.location or "").strip() or None
    if "website_url" in fields_set:
        acc.website_url = (data.website_url or "").strip() or None
    if "description" in fields_set:
        acc.description = (data.description or "").strip() or None
    if "internal_notes" in fields_set:
        acc.internal_notes = (data.internal_notes or "").strip() or None

    record_audit_log(
        db,
        operator_id=viewer.id,
        action="UPDATE_ACCOUNT",
        target_entity="client_account",
        target_id=acc.id,
        details=f"Updated client_account '{acc.name}'",
    )
    db.commit()
    loaded = _query_account_with_relations(db, acc.id)
    today = date.today()
    proj_resps = [_build_project_response(p, today=today) for p in (loaded.projects or [])]
    return _build_account_response(loaded, proj_resps)


def delete_account(
    db: Session,
    account_id: int,
    viewer: models.User,
) -> dict:
    _require_project_manager(viewer)
    acc = db.query(models.ClientAccount).filter(models.ClientAccount.id == account_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="指定されたアカウントが見つかりません。")
    child_count = db.query(models.Project).filter(models.Project.account_id == account_id).count()
    if child_count > 0:
        raise HTTPException(
            status_code=400,
            detail="配下に案件が存在するアカウントは削除できません。先に案件を削除するか別アカウントへ移動してください。",
        )
    title = acc.name
    db.delete(acc)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="DELETE_ACCOUNT",
        target_entity="client_account",
        target_id=account_id,
        details=f"Deleted client_account '{title}'",
    )
    db.commit()
    return {"message": f"アカウント「{title}」を削除しました。"}


def _sync_project_skills(db: Session, project_id: int, skill_ids: List[int]):
    db.query(models.ProjectSkill).filter(models.ProjectSkill.project_id == project_id).delete(
        synchronize_session=False
    )
    unique_ids = []
    seen = set()
    for sid in skill_ids or []:
        if sid not in seen:
            seen.add(sid)
            unique_ids.append(sid)
    if not unique_ids:
        return
    valid_skills = {
        s.id
        for s in db.query(models.Skill.id).filter(models.Skill.id.in_(unique_ids)).all()
    }
    for sid in unique_ids:
        if sid in valid_skills:
            db.add(models.ProjectSkill(project_id=project_id, skill_id=sid))


def _query_project_with_relations(db: Session, project_id: int) -> Optional[models.Project]:
    return (
        db.query(models.Project)
        .options(
            joinedload(models.Project.account),
            joinedload(models.Project.sales_owner),
            joinedload(models.Project.manager),
            joinedload(models.Project.project_skills).joinedload(models.ProjectSkill.skill).joinedload(models.Skill.category),
            joinedload(models.Project.assignments).joinedload(models.ProjectAssignment.user),
        )
        .filter(models.Project.id == project_id)
        .first()
    )


def build_all_user_assignment_summaries(
    db: Session,
    today: Optional[date] = None,
    include_importance: bool = True,
) -> Dict[int, schemas.UserAssignmentSummary]:
    """全社員のアクティブ・予定アサインを1回のクエリで集計（N+1防止）"""
    ref = today or date.today()
    assignments = (
        db.query(models.ProjectAssignment)
        .options(
            joinedload(models.ProjectAssignment.project).joinedload(models.Project.account)
        )
        .filter(models.ProjectAssignment.status.in_(["active", "planned"]))
        .all()
    )
    by_user: Dict[int, List[models.ProjectAssignment]] = {}
    for a in assignments:
        by_user.setdefault(a.user_id, []).append(a)

    summaries: Dict[int, schemas.UserAssignmentSummary] = {}
    for uid, rows in by_user.items():
        active_rows = [r for r in rows if r.status == "active"]
        planned_rows = [r for r in rows if r.status == "planned"]
        total_pct = sum(r.allocation_percentage for r in active_rows)
        briefs: List[schemas.UserActiveProjectBrief] = []
        release_dates: List[date] = []
        any_soon = False

        for r in active_rows:
            proj = r.project
            acc = proj.account if proj else None
            days_left, is_soon = _calc_release_status(r.status, r.end_date, today=ref)
            if r.end_date:
                release_dates.append(r.end_date)
            if is_soon:
                any_soon = True
            briefs.append(
                schemas.UserActiveProjectBrief(
                    assignment_id=r.id,
                    project_id=r.project_id,
                    project_name=proj.name if proj else "",
                    account_name=acc.name if acc else (proj.client_name if proj else None),
                    account_importance=(acc.importance if acc else "B") if include_importance else None,
                    importance=(proj.importance if proj else "B") if include_importance else None,
                    allocation_percentage=r.allocation_percentage,
                    role_name=r.role_name,
                    work_style=proj.work_style if proj else "hybrid",
                    end_date=r.end_date,
                    days_until_release=days_left,
                    is_releasing_soon=is_soon,
                )
            )
        summaries[uid] = schemas.UserAssignmentSummary(
            total_allocation_pct=total_pct,
            active_project_count=len(active_rows),
            planned_project_count=len(planned_rows),
            availability_status=_classify_availability(total_pct),
            nearest_release_date=min(release_dates) if release_dates else None,
            is_releasing_soon=any_soon,
            active_projects=briefs,
        )
    return summaries


def get_user_assignment_summary(
    db: Session,
    user_id: int,
    include_importance: bool = False,
) -> schemas.UserAssignmentSummary:
    ref = date.today()
    rows = (
        db.query(models.ProjectAssignment)
        .options(
            joinedload(models.ProjectAssignment.project).joinedload(models.Project.account)
        )
        .filter(
            models.ProjectAssignment.user_id == user_id,
            models.ProjectAssignment.status.in_(["active", "planned"]),
        )
        .all()
    )
    active_rows = [r for r in rows if r.status == "active"]
    planned_rows = [r for r in rows if r.status == "planned"]
    total_pct = sum(r.allocation_percentage for r in active_rows)
    briefs: List[schemas.UserActiveProjectBrief] = []
    release_dates: List[date] = []
    any_soon = False
    for r in active_rows:
        proj = r.project
        acc = proj.account if proj else None
        days_left, is_soon = _calc_release_status(r.status, r.end_date, today=ref)
        if r.end_date:
            release_dates.append(r.end_date)
        if is_soon:
            any_soon = True
        briefs.append(
            schemas.UserActiveProjectBrief(
                assignment_id=r.id,
                project_id=r.project_id,
                project_name=proj.name if proj else "",
                account_name=acc.name if acc else (proj.client_name if proj else None),
                account_importance=(acc.importance if acc else "B") if include_importance else None,
                importance=(proj.importance if proj else "B") if include_importance else None,
                allocation_percentage=r.allocation_percentage,
                role_name=r.role_name,
                work_style=proj.work_style if proj else "hybrid",
                end_date=r.end_date,
                days_until_release=days_left,
                is_releasing_soon=is_soon,
            )
        )
    return schemas.UserAssignmentSummary(
        total_allocation_pct=total_pct,
        active_project_count=len(active_rows),
        planned_project_count=len(planned_rows),
        availability_status=_classify_availability(total_pct),
        nearest_release_date=min(release_dates) if release_dates else None,
        is_releasing_soon=any_soon,
        active_projects=briefs,
    )


def get_project_dashboard(
    db: Session,
    viewer: models.User,
    keyword: Optional[str] = None,
    account_id: Optional[int] = None,
    account_importance: Optional[str] = None,
    importance: Optional[str] = None,
    status: Optional[str] = None,
    contract_type: Optional[str] = None,
    skill_id: Optional[int] = None,
) -> schemas.ProjectDashboardResponse:
    _require_project_manager(viewer)
    today = date.today()

    all_accounts = (
        db.query(models.ClientAccount)
        .options(joinedload(models.ClientAccount.sales_owner))
        .all()
    )

    all_projects = (
        db.query(models.Project)
        .options(
            joinedload(models.Project.account),
            joinedload(models.Project.sales_owner),
            joinedload(models.Project.manager),
            joinedload(models.Project.project_skills).joinedload(models.ProjectSkill.skill).joinedload(models.Skill.category),
            joinedload(models.Project.assignments).joinedload(models.ProjectAssignment.user),
        )
        .all()
    )

    all_project_responses = _sort_project_responses([_build_project_response(p, today=today) for p in all_projects])

    # フィルタ適用（表示用案件一覧）
    filtered_projects = all_project_responses
    kw = keyword.strip().lower() if (keyword and keyword.strip()) else None
    if kw:
        filtered_projects = [
            p
            for p in filtered_projects
            if kw in p.name.lower()
            or kw in p.account_name.lower()
            or kw in (p.client_name or "").lower()
            or kw in (p.industry or "").lower()
            or kw in (p.account_industry or "").lower()
            or kw in (p.description or "").lower()
            or any(kw in t.lower() for t in p.custom_technologies)
            or any(kw in s.skill_name.lower() for s in p.skills)
            or any(kw in a.user_name.lower() for a in p.assignments)
        ]
    if account_id is not None:
        filtered_projects = [p for p in filtered_projects if p.account_id == account_id]
    if account_importance and account_importance.strip():
        acc_imp = account_importance.strip()
        filtered_projects = [p for p in filtered_projects if p.account_importance == acc_imp]
    if importance and importance.strip():
        imp = importance.strip()
        filtered_projects = [p for p in filtered_projects if p.importance == imp]
    if status and status.strip():
        st = status.strip()
        filtered_projects = [p for p in filtered_projects if p.status == st]
    if contract_type and contract_type.strip():
        ct = contract_type.strip()
        filtered_projects = [p for p in filtered_projects if p.contract_type == ct]
    if skill_id is not None:
        filtered_projects = [p for p in filtered_projects if any(s.skill_id == skill_id for s in p.skills)]

    # アカウントツリー構築
    projects_by_acc: Dict[int, List[schemas.ProjectResponse]] = {}
    for p in filtered_projects:
        projects_by_acc.setdefault(p.account_id, []).append(p)

    has_project_filter = any(
        [
            bool(importance and importance.strip()),
            bool(status and status.strip()),
            bool(contract_type and contract_type.strip()),
            skill_id is not None,
        ]
    )

    account_responses: List[schemas.AccountResponse] = []
    for acc in all_accounts:
        if account_id is not None and acc.id != account_id:
            continue
        if account_importance and account_importance.strip() and acc.importance != account_importance.strip():
            continue
        child_projs = projects_by_acc.get(acc.id, [])
        if kw:
            acc_matches_kw = (
                kw in acc.name.lower()
                or kw in (acc.industry or "").lower()
                or kw in (acc.description or "").lower()
            )
            if not acc_matches_kw and not child_projs:
                continue
        elif has_project_filter and not child_projs:
            continue
        account_responses.append(_build_account_response(acc, child_projs))
    account_responses = _sort_account_responses(account_responses)

    # メンバー軸の稼働状況（全社集計）
    all_users = db.query(models.User).order_by(models.User.id.asc()).all()
    all_assignments = [a for p in all_project_responses for a in p.assignments]
    releasing_soon = sorted(
        [a for a in all_assignments if a.status == "active" and a.is_releasing_soon],
        key=lambda x: (x.days_until_release if x.days_until_release is not None else 9999),
    )

    member_utilizations: List[schemas.MemberUtilizationSummary] = []
    for u in all_users:
        u_active = [a for a in all_assignments if a.user_id == u.id and a.status == "active"]
        u_planned = [a for a in all_assignments if a.user_id == u.id and a.status == "planned"]
        total_pct = sum(a.allocation_percentage for a in u_active)
        rel_dates = [a.end_date for a in u_active if a.end_date is not None]
        any_soon = any(a.is_releasing_soon for a in u_active)
        member_utilizations.append(
            schemas.MemberUtilizationSummary(
                user_id=u.id,
                user_name=u.name,
                email=u.email,
                department=u.department,
                role=u.role,
                total_allocation_pct=total_pct,
                active_project_count=len(u_active),
                planned_project_count=len(u_planned),
                availability_status=_classify_availability(total_pct),
                nearest_release_date=min(rel_dates) if rel_dates else None,
                is_releasing_soon=any_soon,
                active_assignments=u_active,
            )
        )

    active_projects_all = [p for p in all_project_responses if p.status == "active"]
    kpis = schemas.ProjectDashboardKpis(
        account_count=len(all_accounts),
        high_importance_account_count=sum(1 for a in all_accounts if a.importance in ("S", "A")),
        active_project_count=len(active_projects_all),
        high_importance_count=sum(1 for p in active_projects_all if p.importance in ("S", "A")),
        bench_member_count=sum(1 for m in member_utilizations if m.availability_status == "bench"),
        partial_member_count=sum(1 for m in member_utilizations if m.availability_status == "partial"),
        overloaded_member_count=sum(1 for m in member_utilizations if m.availability_status == "overloaded"),
        releasing_soon_count=len(releasing_soon),
        monthly_ses_revenue_total=sum(p.monthly_revenue_estimate for p in active_projects_all),
        contract_amount_total=sum(p.contract_amount or 0 for p in active_projects_all if p.contract_amount),
    )

    return schemas.ProjectDashboardResponse(
        kpis=kpis,
        accounts=account_responses,
        projects=filtered_projects,
        member_utilizations=member_utilizations,
        releasing_soon=releasing_soon,
    )


def get_project_detail(db: Session, project_id: int, viewer: models.User) -> schemas.ProjectResponse:
    _require_project_manager(viewer)
    project = _query_project_with_relations(db, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="指定された現場・案件が見つかりません。")
    return _build_project_response(project)


def create_project(db: Session, data: schemas.ProjectCreate, viewer: models.User) -> schemas.ProjectResponse:
    _require_project_manager(viewer)
    _validate_date_range(data.start_date, data.end_date, "案件期間")

    account = db.query(models.ClientAccount).filter(models.ClientAccount.id == data.account_id).first()
    if not account:
        raise HTTPException(status_code=404, detail="指定されたアカウントが見つかりません。")

    resolved_industry = (data.industry or "").strip() or account.industry

    project = models.Project(
        account_id=account.id,
        name=data.name.strip(),
        client_name=account.name,
        industry=resolved_industry,
        importance=data.importance,
        status=data.status,
        contract_type=data.contract_type,
        work_style=data.work_style,
        location=(data.location or "").strip() or None,
        start_date=data.start_date,
        end_date=data.end_date,
        contract_amount=data.contract_amount,
        sales_owner_id=data.sales_owner_id,
        manager_id=data.manager_id,
        custom_technologies=_serialize_json_str_list(data.custom_technologies),
        environment=(data.environment or "").strip() or None,
        description=(data.description or "").strip() or None,
        internal_notes=(data.internal_notes or "").strip() or None,
    )
    db.add(project)
    db.flush()
    _sync_project_skills(db, project.id, data.skill_ids)

    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CREATE_PROJECT",
        target_entity="project",
        target_id=project.id,
        details=f"Created project '{project.name}' under account {account.id} (importance={project.importance})",
    )
    db.commit()
    return get_project_detail(db, project.id, viewer)


def update_project(db: Session, project_id: int, data: schemas.ProjectUpdate, viewer: models.User) -> schemas.ProjectResponse:
    _require_project_manager(viewer)
    project = db.query(models.Project).filter(models.Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="指定された現場・案件が見つかりません。")

    new_start = data.start_date if data.start_date is not None else project.start_date
    new_end = data.end_date if data.end_date is not None else project.end_date
    _validate_date_range(new_start, new_end, "案件期間")

    fields_set = data.model_fields_set
    target_account = None
    if "account_id" in fields_set and data.account_id is not None:
        target_account = db.query(models.ClientAccount).filter(models.ClientAccount.id == data.account_id).first()
        if not target_account:
            raise HTTPException(status_code=404, detail="指定されたアカウントが見つかりません。")
        project.account_id = target_account.id
        project.client_name = target_account.name
    else:
        target_account = db.query(models.ClientAccount).filter(models.ClientAccount.id == project.account_id).first()
        if target_account:
            project.client_name = target_account.name

    if "name" in fields_set and data.name is not None:
        project.name = data.name.strip()
    if "industry" in fields_set:
        project.industry = (data.industry or "").strip() or (target_account.industry if target_account else None)
    elif not project.industry and target_account and target_account.industry:
        project.industry = target_account.industry
    if "importance" in fields_set and data.importance is not None:
        project.importance = data.importance
    if "status" in fields_set and data.status is not None:
        project.status = data.status
    if "contract_type" in fields_set and data.contract_type is not None:
        project.contract_type = data.contract_type
    if "work_style" in fields_set and data.work_style is not None:
        project.work_style = data.work_style
    if "location" in fields_set:
        project.location = (data.location or "").strip() or None
    if "start_date" in fields_set:
        project.start_date = data.start_date
    if "end_date" in fields_set:
        project.end_date = data.end_date
    if "contract_amount" in fields_set:
        project.contract_amount = data.contract_amount
    if "sales_owner_id" in fields_set:
        project.sales_owner_id = data.sales_owner_id
    if "manager_id" in fields_set:
        project.manager_id = data.manager_id
    if "custom_technologies" in fields_set:
        project.custom_technologies = _serialize_json_str_list(data.custom_technologies)
    if "environment" in fields_set:
        project.environment = (data.environment or "").strip() or None
    if "description" in fields_set:
        project.description = (data.description or "").strip() or None
    if "internal_notes" in fields_set:
        project.internal_notes = (data.internal_notes or "").strip() or None
    if "skill_ids" in fields_set and data.skill_ids is not None:
        _sync_project_skills(db, project.id, data.skill_ids)

    record_audit_log(
        db,
        operator_id=viewer.id,
        action="UPDATE_PROJECT",
        target_entity="project",
        target_id=project.id,
        details=f"Updated project '{project.name}'",
    )
    db.commit()
    return get_project_detail(db, project.id, viewer)


def delete_project(db: Session, project_id: int, viewer: models.User) -> dict:
    _require_project_manager(viewer)
    project = db.query(models.Project).filter(models.Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="指定された現場・案件が見つかりません。")
    title = project.name
    db.delete(project)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="DELETE_PROJECT",
        target_entity="project",
        target_id=project_id,
        details=f"Deleted project '{title}'",
    )
    db.commit()
    return {"message": f"案件「{title}」を削除しました。"}


def create_project_assignment(
    db: Session,
    project_id: int,
    data: schemas.ProjectAssignmentCreate,
    viewer: models.User,
) -> schemas.ProjectAssignmentResponse:
    _require_project_manager(viewer)
    project = db.query(models.Project).filter(models.Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="指定された現場・案件が見つかりません。")
    target_user = db.query(models.User).filter(models.User.id == data.user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="指定された社員が見つかりません。")
    _validate_date_range(data.start_date, data.end_date, "参画期間")

    row = models.ProjectAssignment(
        project_id=project_id,
        user_id=data.user_id,
        status=data.status,
        allocation_percentage=data.allocation_percentage,
        role_name=(data.role_name or "").strip() or None,
        phases=_serialize_phases(data.phases),
        start_date=data.start_date,
        end_date=data.end_date,
        billing_unit_price=data.billing_unit_price,
        cost_unit_price=data.cost_unit_price,
        work_memo=(data.work_memo or "").strip() or None,
    )
    db.add(row)
    db.flush()
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CREATE_PROJECT_ASSIGNMENT",
        target_entity="project_assignment",
        target_id=row.id,
        details=f"Assigned user {target_user.id} to project {project_id} ({row.allocation_percentage}%)",
    )
    db.commit()

    loaded = (
        db.query(models.ProjectAssignment)
        .options(
            joinedload(models.ProjectAssignment.user),
            joinedload(models.ProjectAssignment.project).joinedload(models.Project.account),
            joinedload(models.ProjectAssignment.project)
            .joinedload(models.Project.project_skills)
            .joinedload(models.ProjectSkill.skill)
            .joinedload(models.Skill.category),
        )
        .filter(models.ProjectAssignment.id == row.id)
        .first()
    )
    return _build_assignment_response(loaded, include_financials=True, include_importance=True)


def update_project_assignment(
    db: Session,
    assignment_id: int,
    data: schemas.ProjectAssignmentUpdate,
    viewer: models.User,
) -> schemas.ProjectAssignmentResponse:
    _require_project_manager(viewer)
    row = db.query(models.ProjectAssignment).filter(models.ProjectAssignment.id == assignment_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="指定されたアサイン情報が見つかりません。")

    new_start = data.start_date if data.start_date is not None else row.start_date
    new_end = data.end_date if data.end_date is not None else row.end_date
    _validate_date_range(new_start, new_end, "参画期間")

    fields_set = data.model_fields_set
    if "status" in fields_set and data.status is not None:
        row.status = data.status
    if "allocation_percentage" in fields_set and data.allocation_percentage is not None:
        row.allocation_percentage = data.allocation_percentage
    if "role_name" in fields_set:
        row.role_name = (data.role_name or "").strip() or None
    if "phases" in fields_set and data.phases is not None:
        row.phases = _serialize_phases(data.phases)
    if "start_date" in fields_set and data.start_date is not None:
        row.start_date = data.start_date
    if "end_date" in fields_set:
        row.end_date = data.end_date
    if "billing_unit_price" in fields_set:
        row.billing_unit_price = data.billing_unit_price
    if "cost_unit_price" in fields_set:
        row.cost_unit_price = data.cost_unit_price
    if "work_memo" in fields_set:
        row.work_memo = (data.work_memo or "").strip() or None

    record_audit_log(
        db,
        operator_id=viewer.id,
        action="UPDATE_PROJECT_ASSIGNMENT",
        target_entity="project_assignment",
        target_id=row.id,
        details=f"Updated assignment {row.id} (status={row.status}, pct={row.allocation_percentage}%)",
    )
    db.commit()

    loaded = (
        db.query(models.ProjectAssignment)
        .options(
            joinedload(models.ProjectAssignment.user),
            joinedload(models.ProjectAssignment.project).joinedload(models.Project.account),
            joinedload(models.ProjectAssignment.project)
            .joinedload(models.Project.project_skills)
            .joinedload(models.ProjectSkill.skill)
            .joinedload(models.Skill.category),
        )
        .filter(models.ProjectAssignment.id == row.id)
        .first()
    )
    return _build_assignment_response(loaded, include_financials=True, include_importance=True)


def delete_project_assignment(db: Session, assignment_id: int, viewer: models.User) -> dict:
    _require_project_manager(viewer)
    row = db.query(models.ProjectAssignment).filter(models.ProjectAssignment.id == assignment_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="指定されたアサイン情報が見つかりません。")
    db.delete(row)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="DELETE_PROJECT_ASSIGNMENT",
        target_entity="project_assignment",
        target_id=assignment_id,
        details=f"Deleted assignment {assignment_id}",
    )
    db.commit()
    return {"message": "アサイン情報を削除しました。"}


def get_my_projects(db: Session, user: models.User) -> schemas.MyProjectsResponse:
    """認証中ユーザー本人の参画プロジェクト一覧（金額・社内メモは強制除外、非管理職は重要度も除外）"""
    rows = (
        db.query(models.ProjectAssignment)
        .options(
            joinedload(models.ProjectAssignment.user),
            joinedload(models.ProjectAssignment.project).joinedload(models.Project.account),
            joinedload(models.ProjectAssignment.project)
            .joinedload(models.Project.project_skills)
            .joinedload(models.ProjectSkill.skill)
            .joinedload(models.Skill.category),
        )
        .filter(models.ProjectAssignment.user_id == user.id)
        .order_by(models.ProjectAssignment.start_date.desc(), models.ProjectAssignment.id.desc())
        .all()
    )
    today = date.today()
    show_imp = is_project_manager_role(user)
    items = [
        _build_assignment_response(
            r,
            include_financials=False,
            include_importance=show_imp,
            today=today,
        )
        for r in rows
    ]
    active = [i for i in items if i.status == "active"]
    planned = [i for i in items if i.status == "planned"]
    ended = [i for i in items if i.status == "ended"]
    total_pct = sum(i.allocation_percentage for i in active)
    return schemas.MyProjectsResponse(
        total_allocation_pct=total_pct,
        availability_status=_classify_availability(total_pct),
        active_assignments=active,
        planned_assignments=planned,
        ended_assignments=ended,
    )


def update_my_assignment_note(
    db: Session,
    assignment_id: int,
    data: schemas.ProjectAssignmentSelfUpdate,
    user: models.User,
) -> schemas.ProjectAssignmentResponse:
    """一般社員本人が自分の参画アサインの業務メモ・担当フェーズのみ更新"""
    row = (
        db.query(models.ProjectAssignment)
        .options(
            joinedload(models.ProjectAssignment.user),
            joinedload(models.ProjectAssignment.project).joinedload(models.Project.account),
            joinedload(models.ProjectAssignment.project)
            .joinedload(models.Project.project_skills)
            .joinedload(models.ProjectSkill.skill)
            .joinedload(models.Skill.category),
        )
        .filter(models.ProjectAssignment.id == assignment_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="指定されたアサイン情報が見つかりません。")
    if row.user_id != user.id and not is_project_manager_role(user):
        raise HTTPException(status_code=403, detail="他社員の業務メモを更新する権限がありません。")

    fields_set = data.model_fields_set
    if "work_memo" in fields_set:
        row.work_memo = (data.work_memo or "").strip() or None
    if "phases" in fields_set and data.phases is not None:
        row.phases = _serialize_phases(data.phases)

    record_audit_log(
        db,
        operator_id=user.id,
        action="UPDATE_MY_ASSIGNMENT_NOTE",
        target_entity="project_assignment",
        target_id=row.id,
        details=f"Updated self work_memo/phases on assignment {row.id}",
    )
    db.commit()
    db.refresh(row)
    is_mgr = is_project_manager_role(user)
    return _build_assignment_response(row, include_financials=is_mgr, include_importance=is_mgr)


def import_assignment_to_career_sheet(
    db: Session,
    target_user_id: int,
    assignment_id: int,
    viewer: models.User,
) -> schemas.ProjectHistoryResponse:
    """参画案件を業務経歴書へワンクリック取り込み（顧客実名は守秘義務のため絶対に含めない）"""
    if not check_career_sheet_edit_permission(db, target_user_id=target_user_id, viewer_user_id=viewer.id, viewer=viewer):
        raise HTTPException(status_code=403, detail="このユーザーの業務経歴書を編集する権限がありません。")

    assignment = (
        db.query(models.ProjectAssignment)
        .options(
            joinedload(models.ProjectAssignment.project)
            .joinedload(models.Project.project_skills)
            .joinedload(models.ProjectSkill.skill),
            joinedload(models.ProjectAssignment.project)
            .joinedload(models.Project.assignments),
        )
        .filter(
            models.ProjectAssignment.id == assignment_id,
            models.ProjectAssignment.user_id == target_user_id,
        )
        .first()
    )
    if not assignment or not assignment.project:
        raise HTTPException(status_code=404, detail="取り込み対象の参画プロジェクトが見つかりません。")

    proj = assignment.project
    start_ym = assignment.start_date.strftime("%Y-%m")
    end_ym = assignment.end_date.strftime("%Y-%m") if (assignment.end_date and assignment.status == "ended") else None

    # スキル＋自由技術を重複なしで結合
    tech_tokens: List[str] = []
    seen_tech = set()
    for ps in proj.project_skills or []:
        if ps.skill and ps.skill.name and ps.skill.name not in seen_tech:
            seen_tech.add(ps.skill.name)
            tech_tokens.append(ps.skill.name)
    for ct in _parse_json_str_list(proj.custom_technologies):
        if ct not in seen_tech:
            seen_tech.add(ct)
            tech_tokens.append(ct)
    languages_tools = ", ".join(tech_tokens) if tech_tokens else None

    summary_parts = [s for s in [(proj.description or "").strip(), (assignment.work_memo or "").strip()] if s]
    project_summary = "\n".join(summary_parts) if summary_parts else f"{proj.name} の開発・運用業務を担当。"

    active_member_count = len({a.user_id for a in (proj.assignments or []) if a.status == "active"})
    team_size = f"{active_member_count}名" if active_member_count > 0 else None

    # 先頭へ追加するため既存の sort_order を後ろへずらす
    existing_histories = (
        db.query(models.UserProjectHistory)
        .filter(models.UserProjectHistory.user_id == target_user_id)
        .all()
    )
    for eh in existing_histories:
        eh.sort_order = (eh.sort_order or 0) + 1

    new_history = models.UserProjectHistory(
        user_id=target_user_id,
        sort_order=0,
        start_ym=start_ym,
        end_ym=end_ym,
        industry=(proj.industry or "").strip() or None,
        project_title=proj.name,
        project_summary=project_summary,
        environment=(proj.environment or "").strip() or None,
        languages_tools=languages_tools,
        role_name=(assignment.role_name or "").strip() or None,
        team_size=team_size,
        phases=_serialize_phases(_parse_phases(assignment.phases)),
    )
    db.add(new_history)
    db.flush()

    record_audit_log(
        db,
        operator_id=viewer.id,
        action="IMPORT_ASSIGNMENT_TO_CAREER",
        target_entity="career_sheet",
        target_id=target_user_id,
        details=f"Imported assignment {assignment.id} (project {proj.id}) to career sheet (client_name excluded)",
    )
    db.commit()
    db.refresh(new_history)

    dur_months = calculate_months_inclusive(new_history.start_ym, new_history.end_ym) or 0
    return schemas.ProjectHistoryResponse(
        id=new_history.id,
        sort_order=new_history.sort_order,
        start_ym=new_history.start_ym,
        end_ym=new_history.end_ym,
        industry=new_history.industry,
        project_title=new_history.project_title,
        project_summary=new_history.project_summary,
        environment=new_history.environment,
        languages_tools=new_history.languages_tools,
        role_name=new_history.role_name,
        team_size=new_history.team_size,
        phases=_parse_phases(new_history.phases),
        duration_months=dur_months,
        duration_label=format_duration_ja(dur_months),
    )









