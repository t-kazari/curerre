from datetime import date, datetime
import io
import re
from typing import Dict, List, Optional, Tuple
import zipfile
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload, selectinload

from app import models, schemas
from app.core.time import utc_now
from app.services import career_export
from app.services.shared.audit import record_audit_log
from app.services.shared.formatting import (
    _parse_json_str_list,
    _normalize_ym_or_raise,
    _parse_phases,
    _parse_ym,
    _serialize_phases,
    calculate_age,
    calculate_months_inclusive,
    format_duration_ja,
)
from app.services.shared.permissions import (
    _require_project_manager,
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
            full_name_kana=cp.full_name_kana or target_user.name_kana,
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
            full_name_kana=target_user.name_kana,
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
                source_assignment_id=ph.source_assignment_id,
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
    valid_assignment_ids = {
        a.id
        for a in db.query(models.ProjectAssignment.id)
        .filter(models.ProjectAssignment.user_id == target_user_id)
        .all()
    }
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
        source_aid = (
            proj.source_assignment_id
            if (proj.source_assignment_id is not None and proj.source_assignment_id in valid_assignment_ids)
            else None
        )
        db.add(
            models.UserProjectHistory(
                user_id=target_user_id,
                source_assignment_id=source_aid,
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


def _collect_forbidden_client_names(proj: Optional[models.Project]) -> List[str]:
    if not proj:
        return []
    is_inhouse = bool(proj.account and proj.account.is_inhouse)
    if is_inhouse:
        return []
    names: List[str] = []
    if proj.account and proj.account.name:
        names.append(proj.account.name.strip())
    if proj.client_name:
        names.append(proj.client_name.strip())
    return sorted({n for n in names if len(n) >= 2}, key=len, reverse=True)


def _scrub_client_names(text: Optional[str], forbidden_names: List[str]) -> Optional[str]:
    if text is None:
        return None
    cleaned = text.strip()
    if not cleaned:
        return None
    for name in forbidden_names:
        if name and name in cleaned:
            cleaned = cleaned.replace(name, "クライアント企業")
    return cleaned


def build_assignment_career_proposal(assignment: models.ProjectAssignment) -> schemas.ProjectHistoryInput:
    """参画アサインから顧客実名・アカウント名を完全に除外した業務経歴明細案を生成する"""
    proj = assignment.project
    forbidden = _collect_forbidden_client_names(proj)

    start_ym = assignment.start_date.strftime("%Y-%m")
    end_ym = assignment.end_date.strftime("%Y-%m") if (assignment.end_date and assignment.status == "ended") else None

    tech_tokens: List[str] = []
    seen_tech = set()
    for ps in sorted(proj.project_skills or [], key=lambda item: item.skill_id):
        if ps.skill and ps.skill.name and ps.skill.name not in seen_tech:
            seen_tech.add(ps.skill.name)
            tech_tokens.append(ps.skill.name)
    for ct in _parse_json_str_list(proj.custom_technologies):
        scrubbed_ct = _scrub_client_names(ct, forbidden)
        if scrubbed_ct and scrubbed_ct not in seen_tech:
            seen_tech.add(scrubbed_ct)
            tech_tokens.append(scrubbed_ct)
    languages_tools = ", ".join(tech_tokens) if tech_tokens else None

    proj_title = _scrub_client_names(proj.name, forbidden)
    desc_part = _scrub_client_names(proj.description, forbidden)
    memo_part = _scrub_client_names(assignment.work_memo, forbidden)
    summary_parts = [s for s in [desc_part, memo_part] if s]
    project_summary = "\n".join(summary_parts) if summary_parts else f"{proj_title or '担当案件'} の開発・運用業務を担当。"

    active_member_count = len({a.user_id for a in (proj.assignments or []) if a.status == "active"})
    team_size = f"{active_member_count}名" if active_member_count > 0 else None

    return schemas.ProjectHistoryInput(
        sort_order=0,
        start_ym=start_ym,
        end_ym=end_ym,
        industry=_scrub_client_names(proj.industry, forbidden),
        project_title=proj_title,
        project_summary=project_summary,
        environment=_scrub_client_names(proj.environment, forbidden),
        languages_tools=languages_tools,
        role_name=_scrub_client_names(assignment.role_name, forbidden),
        team_size=team_size,
        phases=_parse_phases(assignment.phases),
        source_assignment_id=assignment.id,
    )


def _diff_history_fields(existing: models.UserProjectHistory, proposed: schemas.ProjectHistoryInput) -> List[str]:
    changed: List[str] = []
    comparisons = [
        ("start_ym", (existing.start_ym or "") != (proposed.start_ym or "")),
        ("end_ym", (existing.end_ym or None) != (proposed.end_ym or None)),
        ("industry", (existing.industry or None) != (proposed.industry or None)),
        ("project_title", (existing.project_title or None) != (proposed.project_title or None)),
        ("project_summary", (existing.project_summary or "").strip() != (proposed.project_summary or "").strip()),
        ("environment", (existing.environment or None) != (proposed.environment or None)),
        ("languages_tools", (existing.languages_tools or None) != (proposed.languages_tools or None)),
        ("role_name", (existing.role_name or None) != (proposed.role_name or None)),
        ("team_size", (existing.team_size or None) != (proposed.team_size or None)),
        ("phases", _parse_phases(existing.phases) != (proposed.phases or [])),
    ]
    for field_name, is_diff in comparisons:
        if is_diff:
            changed.append(field_name)
    return changed


def upsert_assignment_history_no_commit(
    db: Session,
    target_user_id: int,
    assignment: models.ProjectAssignment,
    shift_existing: bool = True,
    new_sort_order: int = 0,
) -> Tuple[models.UserProjectHistory, bool]:
    """source_assignment_id をキーに業務経歴明細を Upsert する（コミットは呼び出し側）"""
    proposed = build_assignment_career_proposal(assignment)
    existing = (
        db.query(models.UserProjectHistory)
        .filter(
            models.UserProjectHistory.user_id == target_user_id,
            models.UserProjectHistory.source_assignment_id == assignment.id,
        )
        .first()
    )
    if existing:
        existing.start_ym = proposed.start_ym
        existing.end_ym = proposed.end_ym
        existing.industry = proposed.industry
        existing.project_title = proposed.project_title
        existing.project_summary = proposed.project_summary
        existing.environment = proposed.environment
        existing.languages_tools = proposed.languages_tools
        existing.role_name = proposed.role_name
        existing.team_size = proposed.team_size
        existing.phases = _serialize_phases(proposed.phases)
        existing.updated_at = utc_now()
        db.flush()
        return existing, False

    if shift_existing:
        existing_histories = (
            db.query(models.UserProjectHistory)
            .filter(models.UserProjectHistory.user_id == target_user_id)
            .all()
        )
        for eh in existing_histories:
            eh.sort_order = (eh.sort_order or 0) + 1

    new_history = models.UserProjectHistory(
        user_id=target_user_id,
        source_assignment_id=assignment.id,
        sort_order=new_sort_order,
        start_ym=proposed.start_ym,
        end_ym=proposed.end_ym,
        industry=proposed.industry,
        project_title=proposed.project_title,
        project_summary=proposed.project_summary,
        environment=proposed.environment,
        languages_tools=proposed.languages_tools,
        role_name=proposed.role_name,
        team_size=proposed.team_size,
        phases=_serialize_phases(proposed.phases),
    )
    db.add(new_history)
    db.flush()
    return new_history, True


def _load_user_assignments_for_sync(
    db: Session,
    target_user_id: int,
    assignment_ids: Optional[List[int]] = None,
) -> List[models.ProjectAssignment]:
    query = (
        db.query(models.ProjectAssignment)
        .options(
            joinedload(models.ProjectAssignment.project).joinedload(models.Project.account),
            joinedload(models.ProjectAssignment.project)
            .joinedload(models.Project.project_skills)
            .joinedload(models.ProjectSkill.skill)
            .joinedload(models.Skill.category),
            joinedload(models.ProjectAssignment.project).joinedload(models.Project.assignments),
        )
        .filter(models.ProjectAssignment.user_id == target_user_id)
    )
    if assignment_ids is not None:
        if not assignment_ids:
            return []
        query = query.filter(models.ProjectAssignment.id.in_(assignment_ids))
    return query.order_by(models.ProjectAssignment.start_date.desc(), models.ProjectAssignment.id.desc()).all()


def _build_suggested_career_skills(
    assignments: List[models.ProjectAssignment],
    existing_career_skills: List[models.UserCareerSkill],
    user_skills_map: Dict[int, models.UserSkill],
) -> List[schemas.CareerSyncSuggestedSkill]:
    existing_skill_ids = {cs.skill_id for cs in existing_career_skills if cs.skill_id is not None}
    existing_skill_names = {(cs.skill_name or "").strip().lower() for cs in existing_career_skills if cs.skill_name}

    skill_agg: Dict[int, dict] = {}
    for a in assignments:
        proj = a.project
        if not proj:
            continue
        forbidden = _collect_forbidden_client_names(proj)
        safe_proj_name = _scrub_client_names(proj.name, forbidden) or proj.name
        start_ym = a.start_date.strftime("%Y-%m")
        end_ym = a.end_date.strftime("%Y-%m") if (a.end_date and a.status == "ended") else None
        months = calculate_months_inclusive(start_ym, end_ym) or 1

        for ps in proj.project_skills or []:
            sk = ps.skill
            if not sk:
                continue
            if sk.id in existing_skill_ids or sk.name.strip().lower() in existing_skill_names:
                continue
            entry = skill_agg.get(sk.id)
            if not entry:
                entry = {
                    "skill": sk,
                    "months": 0,
                    "project_names": [],
                }
                skill_agg[sk.id] = entry
            entry["months"] += months
            if safe_proj_name and safe_proj_name not in entry["project_names"]:
                entry["project_names"].append(safe_proj_name)

    suggested: List[schemas.CareerSyncSuggestedSkill] = []
    for sid, entry in skill_agg.items():
        sk = entry["skill"]
        us = user_skills_map.get(sid)
        suggested_years = round(max(0.5, entry["months"] / 12.0), 1)
        suggested.append(
            schemas.CareerSyncSuggestedSkill(
                skill_id=sid,
                skill_name=sk.name,
                category_name=sk.category.name if sk.category else "その他",
                currere_level=us.level if us else 1,
                suggested_experience_years=suggested_years,
                source_project_names=entry["project_names"],
            )
        )
    suggested.sort(key=lambda s: (-s.suggested_experience_years, s.skill_id))
    return suggested


def get_career_sync_preview(
    db: Session,
    target_user_id: int,
    viewer: models.User,
) -> schemas.CareerSyncPreviewResponse:
    """参画アサインと業務経歴書の差分プレビュー＆未登録スキル候補を返却（本人/admin限定）"""
    target_user = (
        db.query(models.User)
        .options(
            selectinload(models.User.career_skills),
            selectinload(models.User.project_histories),
            selectinload(models.User.user_skills),
        )
        .filter(models.User.id == target_user_id)
        .first()
    )
    if not target_user:
        raise HTTPException(status_code=404, detail="対象ユーザーが見つかりません")
    if not check_career_sheet_edit_permission(db, target_user_id=target_user_id, viewer_user_id=viewer.id, viewer=viewer):
        raise HTTPException(
            status_code=403,
            detail="業務経歴書を同期する権限がありません（本人または管理者のみ操作可能です）",
        )

    history_by_aid: Dict[int, models.UserProjectHistory] = {
        ph.source_assignment_id: ph
        for ph in target_user.project_histories
        if ph.source_assignment_id is not None
    }
    all_assignments = _load_user_assignments_for_sync(db, target_user_id)
    target_assignments = [
        a for a in all_assignments if a.project and (a.status in ("active", "ended") or a.id in history_by_aid)
    ]

    items: List[schemas.CareerSyncAssignmentPreview] = []
    new_count = 0
    outdated_count = 0
    synced_count = 0

    for a in target_assignments:
        proposed = build_assignment_career_proposal(a)
        existing = history_by_aid.get(a.id)
        if not existing:
            sync_status = "new"
            changed_fields = [
                f
                for f in (
                    "start_ym",
                    "end_ym",
                    "industry",
                    "project_title",
                    "project_summary",
                    "environment",
                    "languages_tools",
                    "role_name",
                    "team_size",
                    "phases",
                )
                if getattr(proposed, f)
            ]
            existing_id = None
            new_count += 1
        else:
            changed_fields = _diff_history_fields(existing, proposed)
            sync_status = "outdated" if changed_fields else "synced"
            existing_id = existing.id
            if sync_status == "outdated":
                outdated_count += 1
            else:
                synced_count += 1

        items.append(
            schemas.CareerSyncAssignmentPreview(
                assignment_id=a.id,
                project_id=a.project_id,
                project_name=proposed.project_title or a.project.name,
                assignment_status=a.status,
                status=sync_status,
                existing_history_id=existing_id,
                changed_fields=changed_fields,
                proposed=proposed,
            )
        )

    user_skills_map = {us.skill_id: us for us in target_user.user_skills}
    suggested_skills = _build_suggested_career_skills(
        target_assignments,
        target_user.career_skills,
        user_skills_map,
    )

    return schemas.CareerSyncPreviewResponse(
        user_id=target_user_id,
        new_count=new_count,
        outdated_count=outdated_count,
        synced_count=synced_count,
        assignments=items,
        suggested_skills=suggested_skills,
    )


def sync_career_assignments(
    db: Session,
    target_user_id: int,
    viewer: models.User,
    payload: Optional[schemas.CareerSyncAssignmentsRequest] = None,
) -> schemas.CareerSheetResponse:
    """選択または全アサインを業務経歴書へ一括 Upsert 同期し、未登録スキルを補完する"""
    target_user = (
        db.query(models.User)
        .options(
            selectinload(models.User.career_skills),
            selectinload(models.User.project_histories),
            selectinload(models.User.user_skills),
        )
        .filter(models.User.id == target_user_id)
        .first()
    )
    if not target_user:
        raise HTTPException(status_code=404, detail="対象ユーザーが見つかりません")
    if not check_career_sheet_edit_permission(db, target_user_id=target_user_id, viewer_user_id=viewer.id, viewer=viewer):
        raise HTTPException(
            status_code=403,
            detail="業務経歴書を同期する権限がありません（本人または管理者のみ操作可能です）",
        )

    assignment_ids = payload.assignment_ids if payload is not None else None
    sync_skills = payload.sync_skills if payload is not None else True

    all_matching = _load_user_assignments_for_sync(db, target_user_id, assignment_ids=assignment_ids)
    if assignment_ids is None:
        existing_aids = {ph.source_assignment_id for ph in target_user.project_histories if ph.source_assignment_id}
        target_assignments = [
            a for a in all_matching if a.project and (a.status in ("active", "ended") or a.id in existing_aids)
        ]
    else:
        target_assignments = [a for a in all_matching if a.project]

    existing_by_aid = {
        ph.source_assignment_id: ph
        for ph in target_user.project_histories
        if ph.source_assignment_id is not None
    }
    new_assignments = [a for a in target_assignments if a.id not in existing_by_aid]
    update_assignments = [a for a in target_assignments if a.id in existing_by_aid]

    # 新規追加分がある場合のみ既存経歴の sort_order を後ろへずらす
    if new_assignments:
        shift_count = len(new_assignments)
        for eh in target_user.project_histories:
            eh.sort_order = (eh.sort_order or 0) + shift_count

    created_count = 0
    updated_count = 0
    for idx, a in enumerate(new_assignments):
        upsert_assignment_history_no_commit(
            db,
            target_user_id=target_user_id,
            assignment=a,
            shift_existing=False,
            new_sort_order=idx,
        )
        created_count += 1
    for a in update_assignments:
        upsert_assignment_history_no_commit(
            db,
            target_user_id=target_user_id,
            assignment=a,
            shift_existing=False,
        )
        updated_count += 1

    added_skills_count = 0
    if sync_skills and target_assignments:
        user_skills_map = {us.skill_id: us for us in target_user.user_skills}
        suggested_skills = _build_suggested_career_skills(
            target_assignments,
            target_user.career_skills,
            user_skills_map,
        )
        next_order = max((cs.sort_order for cs in target_user.career_skills), default=-1) + 1
        for idx, sk in enumerate(suggested_skills):
            db.add(
                models.UserCareerSkill(
                    user_id=target_user_id,
                    skill_id=sk.skill_id,
                    skill_name=sk.skill_name,
                    category_name=sk.category_name or None,
                    experience_years=sk.suggested_experience_years,
                    note="参画案件から自動補完",
                    is_visible=True,
                    sort_order=next_order + idx,
                )
            )
            added_skills_count += 1

    record_audit_log(
        db,
        operator_id=viewer.id,
        action="SYNC_CAREER_ASSIGNMENTS",
        target_entity="career_sheet",
        target_id=target_user_id,
        details=(
            f"Synced career assignments for user {target_user_id} "
            f"(created={created_count}, updated={updated_count}, added_skills={added_skills_count})"
        ),
    )
    db.commit()
    return get_career_sheet(db, target_user_id=target_user_id, viewer=viewer)


def generate_career_pr_draft(
    db: Session,
    target_user_id: int,
    viewer: models.User,
) -> schemas.CareerPrDraftResponse:
    """保有スキル・資格・参画経歴・目標職種から顧客実名を含まない日本語自己PRたたき台を生成"""
    target_user = (
        db.query(models.User)
        .options(
            joinedload(models.User.target_job_type),
            joinedload(models.User.career_profile),
            selectinload(models.User.career_skills).joinedload(models.UserCareerSkill.skill),
            selectinload(models.User.user_skills).joinedload(models.UserSkill.skill),
            selectinload(models.User.user_certifications).joinedload(models.UserCertification.certification),
            selectinload(models.User.project_histories),
            selectinload(models.User.project_assignments)
            .joinedload(models.ProjectAssignment.project)
            .joinedload(models.Project.account),
        )
        .filter(models.User.id == target_user_id)
        .first()
    )
    if not target_user:
        raise HTTPException(status_code=404, detail="対象ユーザーが見つかりません")
    if not check_career_sheet_edit_permission(db, target_user_id=target_user_id, viewer_user_id=viewer.id, viewer=viewer):
        raise HTTPException(
            status_code=403,
            detail="自己PRたたき台を生成する権限がありません（本人または管理者のみ操作可能です）",
        )

    forbidden_names: List[str] = []
    for a in target_user.project_assignments:
        forbidden_names.extend(_collect_forbidden_client_names(a.project))
    forbidden_names = sorted(set(forbidden_names), key=len, reverse=True)

    # 経験年数
    cp = target_user.career_profile
    total_exp_label: Optional[str] = None
    if cp and cp.career_start_ym:
        months = calculate_months_inclusive(cp.career_start_ym, None)
        if months:
            total_exp_label = format_duration_ja(months)
    if not total_exp_label and target_user.project_histories:
        summed = sum(calculate_months_inclusive(ph.start_ym, ph.end_ym) or 0 for ph in target_user.project_histories)
        if summed > 0:
            total_exp_label = format_duration_ja(summed)

    # 得意スキル（経歴書スキル＋Currereスキル上位）
    skill_highlights: List[str] = []
    seen_skill_names = set()
    for cs in sorted(target_user.career_skills, key=lambda s: (-float(s.experience_years or 0), s.sort_order)):
        if cs.is_visible and cs.skill_name:
            name = cs.skill_name.strip()
            if name and name.lower() not in seen_skill_names:
                seen_skill_names.add(name.lower())
                yrs = f"（{int(cs.experience_years) if float(cs.experience_years).is_integer() else cs.experience_years}年）" if cs.experience_years else ""
                skill_highlights.append(f"{name}{yrs}")
        if len(skill_highlights) >= 5:
            break
    if len(skill_highlights) < 5:
        for us in sorted(target_user.user_skills, key=lambda s: (-s.level, -s.total_point, s.skill_id)):
            if us.skill and (us.level > 1 or us.total_point > 0):
                name = us.skill.name.strip()
                if name.lower() not in seen_skill_names:
                    seen_skill_names.add(name.lower())
                    skill_highlights.append(f"{name}（Lv.{us.level}）")
            if len(skill_highlights) >= 5:
                break

    # 保有資格
    cert_names = [uc.certification.name for uc in target_user.user_certifications if uc.certification]

    # 経歴サマリ・担当フェーズ・領域（顧客実名除外）
    industries: List[str] = []
    roles: List[str] = []
    phases: List[str] = []
    project_titles: List[str] = []

    for ph in sorted(target_user.project_histories, key=lambda p: (p.sort_order, p.id)):
        ind = _scrub_client_names(ph.industry, forbidden_names)
        if ind and ind not in industries:
            industries.append(ind)
        rn = _scrub_client_names(ph.role_name, forbidden_names)
        if rn and rn not in roles:
            roles.append(rn)
        pt = _scrub_client_names(ph.project_title, forbidden_names)
        if pt and pt not in project_titles:
            project_titles.append(pt)
        for p_item in _parse_phases(ph.phases):
            if p_item not in phases:
                phases.append(p_item)

    if not target_user.project_histories:
        for a in target_user.project_assignments:
            if a.status not in ("active", "ended") or not a.project:
                continue
            ind = _scrub_client_names(a.project.industry, forbidden_names)
            if ind and ind not in industries:
                industries.append(ind)
            rn = _scrub_client_names(a.role_name, forbidden_names)
            if rn and rn not in roles:
                roles.append(rn)
            pt = _scrub_client_names(a.project.name, forbidden_names)
            if pt and pt not in project_titles:
                project_titles.append(pt)
            for p_item in _parse_phases(a.phases):
                if p_item not in phases:
                    phases.append(p_item)

    target_job_name = target_user.target_job_type.name if target_user.target_job_type else None
    paragraphs: List[str] = []

    # 段落1: キャリア全体像
    intro_parts: List[str] = []
    if total_exp_label:
        intro_parts.append(f"これまで約{total_exp_label}にわたり実務経験を積んでまいりました。")
    else:
        intro_parts.append("これまでの実務経験および継続的なスキル習得を通じて専門性を高めてまいりました。")
    if industries:
        intro_parts.append(f"主に{'・'.join(industries[:3])}領域の案件に携わり、")
    if project_titles:
        intro_parts.append(f"「{'」「'.join(project_titles[:2])}」などの推進を担当いたしました。")
    elif roles:
        intro_parts.append(f"{'・'.join(roles[:3])}としての役割を担ってまいりました。")
    paragraphs.append("".join(intro_parts))

    # 段落2: 強み・技術・工程・資格
    strength_lines: List[str] = []
    if skill_highlights:
        strength_lines.append(f"強みとしている技術・スキルは {', '.join(skill_highlights)} です。")
    if phases:
        strength_lines.append(f"担当工程としては {'・'.join(phases[:5])} を中心に一貫して対応可能です。")
    if roles and project_titles:
        strength_lines.append(f"プロジェクトでは {'・'.join(roles[:3])} として課題整理から完遂まで主体的に推進してまいりました。")
    if cert_names:
        strength_lines.append(f"また、{ '・'.join(cert_names[:4]) } などの資格を取得し、体系的な知識の裏付けと品質向上に活かしています。")
    if strength_lines:
        paragraphs.append("".join(strength_lines))

    # 段落3: 今後の志向
    if target_job_name:
        paragraphs.append(
            f"今後は目指すロールである「{target_job_name}」として、培ったスキルと現場での推進力を活かし、チームの成果最大化と事業価値の向上に貢献してまいります。"
        )
    else:
        paragraphs.append(
            "今後はこれまでの経験を活かしつつ新しい技術や業務領域にも積極的に取り組み、関係者と円滑に連携しながらプロジェクトの成功に貢献してまいります。"
        )

    draft_text = "\n\n".join(paragraphs)
    draft_text = _scrub_client_names(draft_text, forbidden_names) or draft_text
    return schemas.CareerPrDraftResponse(draft_text=draft_text)


def export_career_bundle(
    db: Session,
    viewer: models.User,
    payload: schemas.CareerBundleExportRequest,
) -> Tuple[bytes, str, str]:
    """複数社員の業務経歴書を一括生成し、インメモリ ZIP として返却する（営業/管理職/管理者限定）"""
    _require_project_manager(viewer)

    dedup_user_ids = list(dict.fromkeys(payload.user_ids))
    if not dedup_user_ids or len(dedup_user_ids) > 20:
        raise HTTPException(status_code=400, detail="出力対象ユーザーは1〜20名で指定してください")

    fmt = payload.format
    masked = bool(payload.masked)

    project: Optional[models.Project] = None
    if payload.project_id is not None:
        project = (
            db.query(models.Project)
            .options(
                joinedload(models.Project.account),
                joinedload(models.Project.project_skills)
                .joinedload(models.ProjectSkill.skill)
                .joinedload(models.Skill.category),
            )
            .filter(models.Project.id == payload.project_id)
            .first()
        )
        if not project:
            raise HTTPException(status_code=404, detail="指定された案件が見つかりません")

    sheets: List[schemas.CareerSheetResponse] = []
    for uid in dedup_user_ids:
        target_user = db.query(models.User).filter(models.User.id == uid).first()
        if not target_user:
            raise HTTPException(status_code=404, detail=f"対象ユーザー（ID: {uid}）が見つかりません")
        if not check_career_sheet_view_permission(
            db, target_user_id=uid, viewer_user_id=viewer.id, viewer=viewer
        ):
            raise HTTPException(
                status_code=403,
                detail=f"ユーザー（ID: {uid}）の業務経歴書を出力する権限がありません",
            )
        sheets.append(get_career_sheet(db, target_user_id=uid, viewer=viewer))

    today_str = date.today().strftime("%Y%m%d")
    zip_buf = io.BytesIO()
    used_filenames = set()
    entry_summaries: List[Tuple[schemas.CareerSheetResponse, str]] = []

    with zipfile.ZipFile(zip_buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for sheet in sheets:
            if fmt == "xlsx":
                file_bytes = career_export.build_career_sheet_xlsx(sheet, masked=masked)
            else:
                file_bytes = career_export.build_career_sheet_pdf(sheet, masked=masked)

            if masked:
                raw_initial = (sheet.profile.initial or "").strip()
                token = career_export._sanitize_ascii_token(raw_initial, f"U{sheet.user_id}")
                base_name = f"career_sheet_{token}_U{sheet.user_id}_{today_str}"
            else:
                raw_name = (sheet.profile.full_name or sheet.user_name or "").strip()
                token = career_export._sanitize_filename_token(raw_name, f"U{sheet.user_id}")
                base_name = f"業務経歴書_{token}_{today_str}"

            archive_name = f"{base_name}.{fmt}"
            if archive_name in used_filenames:
                archive_name = f"{base_name}_{sheet.user_id}.{fmt}"
            used_filenames.add(archive_name)

            zf.writestr(archive_name, file_bytes)
            entry_summaries.append((sheet, archive_name))

        if project is not None:
            forbidden = _collect_forbidden_client_names(project) if masked else []
            safe_proj_name = _scrub_client_names(project.name, forbidden) if masked else project.name
            lines: List[str] = [
                "=== Currere 営業提案バンドルサマリ ===",
                f"出力日: {date.today().strftime('%Y/%m/%d')}",
                f"マスキング設定: {'客先提出用（イニシャル・実名非公開）' if masked else '社内用（実名）'}",
                f"提案案件: {safe_proj_name or project.name}",
                f"業種・領域: {(_scrub_client_names(project.industry, forbidden) if masked else project.industry) or '-'}",
                f"勤務形態: {project.work_style}",
            ]
            req_skills = sorted(project.project_skills or [], key=lambda s: s.skill_id)
            if req_skills:
                skill_labels = [
                    f"{ps.skill.name}（{'必須' if ps.is_mandatory else '歓迎'} Lv.{ps.required_level}）"
                    for ps in req_skills
                    if ps.skill
                ]
                lines.append(f"要件スキル: {', '.join(skill_labels)}")
            lines.append("")
            lines.append(f"--- 提案候補者一覧（{len(entry_summaries)}名） ---")
            for idx, (sheet, fname) in enumerate(entry_summaries, start=1):
                if masked:
                    disp_name = (sheet.profile.initial or "").strip() or f"U{sheet.user_id}"
                else:
                    disp_name = (sheet.profile.full_name or sheet.user_name or "").strip()
                exp_label = sheet.profile.total_experience_label or "-"
                top_skills = ", ".join(
                    sk.skill_name for sk in sheet.career_skills if sk.is_visible
                )[:120] or "未登録"
                lines.append(
                    f"{idx}. {disp_name} | 経験: {exp_label} | 資格: {len(sheet.certifications)}件 | ファイル: {fname}"
                )
                lines.append(f"   主要スキル: {top_skills}")

            summary_text = "\n".join(lines) + "\n"
            zf.writestr("proposal_summary.txt", summary_text.encode("utf-8"))

    record_audit_log(
        db,
        operator_id=viewer.id,
        action="EXPORT_CAREER_BUNDLE",
        target_entity="career_sheet",
        target_id=payload.project_id,
        details=(
            f"Exported career bundle ({len(sheets)} users, user_ids={dedup_user_ids}, "
            f"format={fmt}, masked={masked}, project_id={payload.project_id})"
        ),
    )
    return (
        zip_buf.getvalue(),
        "application/zip",
        'attachment; filename="currere_proposal_bundle.zip"',
    )
