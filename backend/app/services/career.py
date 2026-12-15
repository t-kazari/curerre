from datetime import datetime
from typing import List, Tuple
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload, selectinload

from app import models, schemas
from app.core.time import utc_now
from app.services import career_export
from app.services.shared.audit import record_audit_log
from app.services.shared.formatting import (
    _normalize_ym_or_raise,
    _parse_phases,
    _parse_ym,
    _serialize_phases,
    calculate_age,
    calculate_months_inclusive,
    format_duration_ja,
)
from app.services.shared.permissions import (
    check_career_sheet_edit_permission,
    check_career_sheet_view_permission,
)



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
    cp.updated_at = utc_now()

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


def get_career_sheet_with_audit(db: Session, target_user_id: int, viewer: models.User) -> schemas.CareerSheetResponse:
    sheet = get_career_sheet(db, target_user_id=target_user_id, viewer=viewer)
    if viewer.id != target_user_id:
        record_audit_log(
            db,
            operator_id=viewer.id,
            action="VIEW_CAREER_SHEET",
            target_entity="career_sheet",
            target_id=target_user_id,
            details=f"Viewed career sheet of user {target_user_id} (viewer_role={viewer.role})",
        )
    return sheet


def export_career_sheet_file(
    db: Session,
    target_user_id: int,
    viewer: models.User,
    fmt: str,
    masked: bool,
) -> Tuple[bytes, str, str]:
    normalized_fmt = (fmt or "xlsx").strip().lower()
    if normalized_fmt not in ("xlsx", "pdf"):
        raise HTTPException(status_code=400, detail="出力形式は xlsx または pdf を指定してください")

    sheet = get_career_sheet(db, target_user_id=target_user_id, viewer=viewer)
    if normalized_fmt == "xlsx":
        content = career_export.build_career_sheet_xlsx(sheet, masked=masked)
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        content = career_export.build_career_sheet_pdf(sheet, masked=masked)
        media_type = "application/pdf"

    content_disposition = career_export.build_content_disposition(sheet, masked=masked, ext=normalized_fmt)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="EXPORT_CAREER_SHEET",
        target_entity="career_sheet",
        target_id=target_user_id,
        details=f"Exported career sheet of user {target_user_id} (format={normalized_fmt}, masked={masked}, viewer_role={viewer.role})",
    )
    return content, media_type, content_disposition
