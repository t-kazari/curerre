from datetime import datetime
from typing import Dict, List, Optional, Set
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload, selectinload

from app import auth, models, schemas
from app.core.time import utc_now
from app.services.projects import build_all_user_assignment_summaries, get_user_assignment_summary
from app.services.shared.audit import record_audit_log
from app.services.shared.notifications import create_notification
from app.services.shared.permissions import (
    check_access_permission,
    check_career_sheet_view_permission,
    get_all_subordinate_ids,
    is_project_manager_role,
)
from app.services.skills import calculate_and_save_user_skill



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
            selectinload(models.User.user_skills).joinedload(models.UserSkill.endorsed_by),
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
    pending_endorsement_map = {
        req.skill_id: req.id
        for req in db.query(models.SkillEndorsementRequest)
        .filter(
            models.SkillEndorsementRequest.user_id == target_user_id,
            models.SkillEndorsementRequest.status == "pending",
        )
        .all()
    }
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
                endorsed_level=us.endorsed_level if us else None,
                endorsed_by_name=us.endorsed_by.name if (us and us.endorsed_by) else None,
                endorsed_at=us.endorsed_at if us else None,
                endorsement_note=us.endorsement_note if us else None,
                pending_endorsement_id=pending_endorsement_map.get(skill.id),
            )
        )

    # 上司・部下一覧
    supervisors = []
    for rel in target_user.supervisors:
        sup = rel.supervisor
        supervisors.append(
            schemas.SupervisorSimpleResponse(
                id=sup.id,
                name=sup.name,
                name_kana=sup.name_kana,
                email=sup.email,
                department=sup.department,
                role=sup.role,
                is_mentor=sup.is_mentor,
            )
        )

    subordinates = []
    for rel in target_user.subordinates:
        sub = rel.subordinate
        subordinates.append(
            schemas.SupervisorSimpleResponse(
                id=sub.id,
                name=sub.name,
                name_kana=sub.name_kana,
                email=sub.email,
                department=sub.department,
                role=sub.role,
                is_mentor=sub.is_mentor,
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
                    badge=schemas.BadgeResponse.model_validate(ub.badge),
                    earned_at=ub.earned_at,
                )
            )

    return schemas.UserPublicProfile(
        id=target_user.id,
        name=target_user.name,
        name_kana=target_user.name_kana,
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


def build_auth_user_response(
    user: models.User,
    should_show_onboarding: bool = False,
) -> schemas.AuthUserResponse:
    return schemas.AuthUserResponse(
        id=user.id,
        name=user.name,
        name_kana=user.name_kana,
        email=user.email,
        role=user.role,
        department=user.department,
        is_mentor=bool(user.is_mentor),
        onboarding_status=user.onboarding_status or "not_started",
        onboarding_completed_at=user.onboarding_completed_at,
        login_count=user.login_count or 0,
        target_job_type_id=user.target_job_type_id,
        should_show_onboarding=should_show_onboarding,
    )


def authenticate_user(db: Session, email: str, password: str) -> schemas.TokenResponse:
    user = db.query(models.User).filter(models.User.email == email.strip().lower()).first()
    if not user or not auth.verify_password(password, user.hashed_password):
        raise HTTPException(
            status_code=401,
            detail="メールアドレスまたはパスワードが正しくありません",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="このアカウントは無効化されています。管理者にお問い合わせください。",
        )

    prev_login_count = user.login_count or 0
    current_status = user.onboarding_status or "not_started"
    should_show_onboarding = prev_login_count == 0 and current_status == "not_started"

    user.login_count = prev_login_count + 1
    user.last_login_at = utc_now()
    db.commit()
    db.refresh(user)

    access_token = auth.create_access_token(data={"sub": str(user.id)})
    return schemas.TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=build_auth_user_response(user, should_show_onboarding=should_show_onboarding),
    )


def change_user_password(
    db: Session, user: models.User, req: schemas.PasswordChangeRequest
) -> schemas.PasswordChangeResponse:
    if not auth.verify_password(req.current_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="現在のパスワードが正しくありません")

    if len(req.new_password) < 8:
        raise HTTPException(status_code=400, detail="新しいパスワードは8文字以上で入力してください")

    if req.new_password == req.current_password:
        raise HTTPException(
            status_code=400,
            detail="新しいパスワードは現在のパスワードと異なるものを設定してください",
        )

    user.hashed_password = auth.get_password_hash(req.new_password)
    record_audit_log(
        db,
        operator_id=user.id,
        action="CHANGE_PASSWORD",
        target_entity="user",
        target_id=user.id,
        details="User changed password",
    )
    return schemas.PasswordChangeResponse(message="パスワードを変更しました", success=True)


def list_simple_users(db: Session) -> List[models.User]:
    return db.query(models.User).filter(models.User.is_active == True).all()


def list_departments(db: Session) -> List[str]:
    all_depts = (
        db.query(models.Department)
        .order_by(models.Department.sort_order.asc(), models.Department.id.asc())
        .all()
    )
    all_master_names = {d.name.strip() for d in all_depts if d.name and d.name.strip()}

    ordered_depts: List[str] = []
    seen = set()
    for d in all_depts:
        if not d.is_active or not d.name:
            continue
        name = d.name.strip()
        if name and name not in seen:
            seen.add(name)
            ordered_depts.append(name)

    rows = (
        db.query(models.User.department)
        .filter(
            models.User.is_active == True,
            models.User.department.isnot(None),
        )
        .distinct()
        .all()
    )
    unregistered = sorted(
        {
            r[0].strip()
            for r in rows
            if r[0] and r[0].strip() and r[0].strip() not in all_master_names and r[0].strip() not in seen
        }
    )
    ordered_depts.extend(unregistered)
    return ordered_depts


def get_user_skill_history(
    db: Session, user_id: int, viewer_id: int
) -> List[schemas.UserSkillHistoryResponse]:
    if not check_access_permission(db, target_user_id=user_id, viewer_user_id=viewer_id):
        raise HTTPException(status_code=403, detail="履歴を閲覧する権限がありません")

    histories = (
        db.query(models.UserSkillHistory)
        .filter(models.UserSkillHistory.user_id == user_id)
        .order_by(models.UserSkillHistory.created_at.desc())
        .limit(50)
        .all()
    )
    skill_dict = {s.id: s.name for s in db.query(models.Skill).all()}
    return [
        schemas.UserSkillHistoryResponse(
            id=h.id,
            user_id=h.user_id,
            skill_id=h.skill_id,
            skill_name=skill_dict.get(h.skill_id, "不明なスキル"),
            previous_level=h.previous_level,
            new_level=h.new_level,
            previous_point=h.previous_point,
            new_point=h.new_point,
            created_at=h.created_at,
        )
        for h in histories
    ]


def update_user_profile(
    db: Session, user_id: int, viewer_id: int, payload: schemas.UserUpdateProfile
) -> Optional[schemas.UserPublicProfile]:
    viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
    if not viewer or (viewer_id != user_id and viewer.role != "admin"):
        raise HTTPException(status_code=403, detail="プロフィールを更新する権限がありません")

    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="ユーザーが見つかりません")

    if payload.target_job_type_id is not None:
        user.target_job_type_id = payload.target_job_type_id
    if payload.target_career_notes is not None:
        user.target_career_notes = payload.target_career_notes
    if payload.is_mentor is not None:
        user.is_mentor = payload.is_mentor
    if payload.teams_id is not None:
        user.teams_id = payload.teams_id

    record_audit_log(
        db,
        operator_id=viewer_id,
        action="UPDATE_PROFILE",
        target_entity="user",
        target_id=user_id,
        details=f"Updated: target_job_type_id={payload.target_job_type_id}, is_mentor={payload.is_mentor}",
    )
    db.refresh(user)
    return get_user_profile(db, target_user_id=user_id, viewer_user_id=viewer_id)


def update_user_skill_checks(
    db: Session, user_id: int, viewer_id: int, payload: schemas.UserUpdateSkillItems
) -> Optional[schemas.UserPublicProfile]:
    if viewer_id != user_id:
        raise HTTPException(status_code=403, detail="他人のスキルチェックを更新することはできません")

    skill_item_ids = [
        item.id for item in db.query(models.SkillItem).filter(models.SkillItem.skill_id == payload.skill_id).all()
    ]

    db.query(models.UserSkillItem).filter(
        models.UserSkillItem.user_id == user_id,
        models.UserSkillItem.skill_item_id.in_(skill_item_ids),
    ).delete(synchronize_session=False)

    for item_id in payload.checked_item_ids:
        if item_id in skill_item_ids:
            db.add(models.UserSkillItem(user_id=user_id, skill_item_id=item_id))

    db.commit()
    calculate_and_save_user_skill(db, user_id=user_id, skill_id=payload.skill_id)
    return get_user_profile(db, target_user_id=user_id, viewer_user_id=viewer_id)


def send_mentor_gratitude(
    db: Session, sender_id: int, payload: schemas.MentorGratitudeCreate
) -> schemas.MentorGratitudeResponse:
    if sender_id == payload.mentor_id:
        raise HTTPException(status_code=400, detail="自分自身に感謝バッジを贈ることはできません")

    mentor = db.query(models.User).filter(models.User.id == payload.mentor_id).first()
    if not mentor:
        raise HTTPException(status_code=404, detail="メンターが見つかりません")

    gratitude = models.MentorGratitude(
        sender_id=sender_id,
        mentor_id=payload.mentor_id,
        badge_type=payload.badge_type,
        message=payload.message,
    )
    db.add(gratitude)

    record_audit_log(
        db,
        operator_id=sender_id,
        action="SEND_GRATITUDE",
        target_entity="mentor_gratitude",
        target_id=payload.mentor_id,
        details=f"Badge: {payload.badge_type}",
    )
    db.refresh(gratitude)

    sender = db.query(models.User).filter(models.User.id == sender_id).first()
    badge_label = {
        "helpful": "的確な助言",
        "expert": "エキスパート",
        "kind": "親身なサポート",
        "inspiring": "刺激・モチベーション",
        "gold_mentor": "ゴールドメンター",
        "silver_mentor": "シルバーメンター",
        "bronze_mentor": "ブロンズメンター",
        "problem_solver": "問題解決マスター",
        "kind_teacher": "丁寧な指導者",
    }.get(payload.badge_type, payload.badge_type)

    create_notification(
        db,
        user_id=payload.mentor_id,
        sender_id=sender_id,
        notification_type="mentor_gratitude",
        title="メンター感謝バッジを受け取りました",
        message=f"{sender.name if sender else '同僚'} さんから「{badge_label}」バッジと感謝のメッセージが届きました。",
        link_url="/",
    )

    return schemas.MentorGratitudeResponse(
        id=gratitude.id,
        sender_id=sender_id,
        sender_name=sender.name if sender else "匿名社員",
        mentor_id=payload.mentor_id,
        badge_type=gratitude.badge_type,
        message=gratitude.message,
        created_at=gratitude.created_at,
    )


def _require_self_or_admin_for_cert(db: Session, user_id: int, viewer_id: int, error_detail: str) -> None:
    if viewer_id != user_id:
        viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
        if not viewer or viewer.role != "admin":
            raise HTTPException(status_code=403, detail=error_detail)


def add_user_certification(
    db: Session, user_id: int, viewer_id: int, payload: schemas.UserCertificationCreate
) -> Optional[schemas.UserPublicProfile]:
    _require_self_or_admin_for_cert(db, user_id, viewer_id, "資格を追加する権限がありません")
    existing = (
        db.query(models.UserCertification)
        .filter(
            models.UserCertification.user_id == user_id,
            models.UserCertification.certification_id == payload.certification_id,
        )
        .first()
    )
    if not existing:
        user_cert = models.UserCertification(
            user_id=user_id,
            certification_id=payload.certification_id,
            acquired_date=payload.acquired_date,
        )
        db.add(user_cert)
        db.commit()
    return get_user_profile(db, target_user_id=user_id, viewer_user_id=viewer_id)


def delete_user_certification(
    db: Session, user_id: int, user_cert_id: int, viewer_id: int
) -> Optional[schemas.UserPublicProfile]:
    _require_self_or_admin_for_cert(db, user_id, viewer_id, "資格を削除する権限がありません")
    user_cert = (
        db.query(models.UserCertification)
        .filter(
            models.UserCertification.id == user_cert_id,
            models.UserCertification.user_id == user_id,
        )
        .first()
    )
    if user_cert:
        db.delete(user_cert)
        db.commit()
    return get_user_profile(db, target_user_id=user_id, viewer_user_id=viewer_id)


def _matches_availability(summary: schemas.UserAssignmentSummary, availability: str) -> bool:
    if availability == "bench":
        return summary.availability_status == "bench"
    if availability == "partial":
        return summary.availability_status == "partial"
    if availability == "available":
        return summary.availability_status in ("bench", "partial")
    if availability == "full":
        return summary.availability_status == "full"
    if availability == "overloaded":
        return summary.availability_status == "overloaded"
    if availability == "releasing_soon":
        return bool(summary.is_releasing_soon)
    return True


def search_talent(
    db: Session,
    viewer_id: int,
    keyword: Optional[str] = None,
    skill_id: Optional[int] = None,
    min_level: Optional[int] = None,
    certification_id: Optional[int] = None,
    is_mentor_only: Optional[bool] = False,
    department: Optional[str] = None,
    availability: Optional[str] = None,
    project_id: Optional[int] = None,
) -> List[schemas.UserPublicProfile]:
    query = db.query(models.User).filter(models.User.is_active == True)
    if keyword:
        kw = f"%{keyword}%"
        query = query.filter(
            (models.User.name.like(kw))
            | (models.User.name_kana.like(kw))
            | (models.User.email.like(kw))
            | (models.User.department.like(kw))
            | (models.User.target_career_notes.like(kw))
        )
    if department:
        query = query.filter(models.User.department == department)
    if is_mentor_only:
        query = query.filter(models.User.is_mentor == True)

    users = query.all()
    viewer_user = db.query(models.User).filter(models.User.id == viewer_id).first()
    viewer_sub_ids = None
    is_mgr = is_project_manager_role(viewer_user)
    if viewer_user and not is_mgr:
        viewer_sub_ids = get_all_subordinate_ids(db, viewer_user.id)

    preloaded_summaries = build_all_user_assignment_summaries(db) if is_mgr else None

    results = []
    for u in users:
        if skill_id is not None and min_level is not None:
            user_skill = (
                db.query(models.UserSkill)
                .filter(models.UserSkill.user_id == u.id, models.UserSkill.skill_id == skill_id)
                .first()
            )
            lvl = user_skill.level if user_skill else 1
            if lvl < min_level:
                continue

        if certification_id is not None:
            has_cert = (
                db.query(models.UserCertification)
                .filter(
                    models.UserCertification.user_id == u.id,
                    models.UserCertification.certification_id == certification_id,
                )
                .first()
            )
            if not has_cert:
                continue

        if is_mgr and preloaded_summaries is not None:
            summary = preloaded_summaries.get(u.id, schemas.UserAssignmentSummary())
            if availability and not _matches_availability(summary, availability):
                continue
            if project_id is not None and not any(ap.project_id == project_id for ap in summary.active_projects):
                continue

        prof = get_user_profile(
            db,
            target_user_id=u.id,
            viewer_user_id=viewer_id,
            viewer_user=viewer_user,
            viewer_all_subordinate_ids=viewer_sub_ids,
            preloaded_assignment_summaries=preloaded_summaries,
        )
        if prof:
            results.append(prof)

    return results


def _require_admin_or_manager(db: Session, viewer_id: int, error_detail: str) -> None:
    viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
    if not viewer or viewer.role not in ["admin", "manager"]:
        raise HTTPException(status_code=403, detail=error_detail)


def get_all_supervisor_relations(db: Session, viewer_id: int) -> List[schemas.UserPublicProfile]:
    _require_admin_or_manager(db, viewer_id, "組織リレーションの閲覧権限がありません")
    users = db.query(models.User).all()
    profiles = []
    for u in users:
        prof = get_user_profile(db, u.id, viewer_id)
        if prof:
            profiles.append(prof)
    return profiles


def assign_supervisor(
    db: Session, viewer_id: int, payload: schemas.AssignSupervisorRequest
) -> dict:
    _require_admin_or_manager(
        db, viewer_id, "上司部下の割り当て権限がありません（管理職または管理者のみ）"
    )
    existing = (
        db.query(models.UserSupervisor)
        .filter(
            models.UserSupervisor.subordinate_id == payload.subordinate_id,
            models.UserSupervisor.supervisor_id == payload.supervisor_id,
        )
        .first()
    )
    if not existing:
        rel = models.UserSupervisor(
            subordinate_id=payload.subordinate_id,
            supervisor_id=payload.supervisor_id,
        )
        db.add(rel)
        record_audit_log(
            db,
            operator_id=viewer_id,
            action="ASSIGN_SUPERVISOR",
            target_entity="user_supervisor",
            target_id=payload.subordinate_id,
            details=f"Assigned supervisor {payload.supervisor_id}",
        )
    return {"message": "上司を設定しました"}


def unassign_supervisor(
    db: Session, viewer_id: int, payload: schemas.AssignSupervisorRequest
) -> dict:
    _require_admin_or_manager(db, viewer_id, "上司部下の解除権限がありません")
    rel = (
        db.query(models.UserSupervisor)
        .filter(
            models.UserSupervisor.subordinate_id == payload.subordinate_id,
            models.UserSupervisor.supervisor_id == payload.supervisor_id,
        )
        .first()
    )
    if rel:
        db.delete(rel)
        record_audit_log(
            db,
            operator_id=viewer_id,
            action="UNASSIGN_SUPERVISOR",
            target_entity="user_supervisor",
            target_id=payload.subordinate_id,
            details=f"Unassigned supervisor {payload.supervisor_id}",
        )
    return {"message": "上司の割り当てを解除しました"}


def get_user_badges(db: Session, user_id: int) -> List[schemas.UserBadgeResponse]:
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="ユーザーが見つかりません")

    user_badges = (
        db.query(models.UserBadge)
        .filter(models.UserBadge.user_id == user_id)
        .options(joinedload(models.UserBadge.badge))
        .order_by(models.UserBadge.earned_at.desc())
        .all()
    )
    return [
        schemas.UserBadgeResponse(
            id=ub.id,
            badge_id=ub.badge_id,
            badge=schemas.BadgeResponse.model_validate(ub.badge),
            earned_at=ub.earned_at,
        )
        for ub in user_badges
        if ub.badge
    ]
