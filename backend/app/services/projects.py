from datetime import date, datetime, timedelta
from typing import Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload, selectinload

from app import models, schemas
from app.services.shared.audit import record_audit_log
from app.services.shared.formatting import (
    _parse_json_str_list,
    _parse_phases,
    _serialize_json_str_list,
    _serialize_phases,
    _validate_date_range,
    calculate_months_inclusive,
    format_duration_ja,
)
from app.services.shared.permissions import (
    PROJECT_MANAGER_ROLES,
    _require_project_manager,
    check_career_sheet_edit_permission,
    is_project_manager_role,
)



RELEASE_SOON_DAYS = 60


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
                    required_level=ps.required_level if ps.required_level is not None else 1,
                    is_mandatory=bool(True if ps.is_mandatory is None else ps.is_mandatory),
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


def _sync_project_skills(
    db: Session,
    project_id: int,
    skill_ids: Optional[List[int]] = None,
    skill_requirements: Optional[List[schemas.ProjectSkillRequirementInput]] = None,
):
    db.query(models.ProjectSkill).filter(models.ProjectSkill.project_id == project_id).delete(
        synchronize_session=False
    )
    req_map: Dict[int, tuple[int, bool]] = {}
    if skill_requirements is not None:
        for req in skill_requirements:
            req_map[req.skill_id] = (max(1, min(5, int(req.required_level))), bool(req.is_mandatory))
    else:
        for sid in skill_ids or []:
            if sid not in req_map:
                req_map[sid] = (1, True)

    if not req_map:
        return
    valid_skills = {
        s.id
        for s in db.query(models.Skill.id).filter(models.Skill.id.in_(list(req_map.keys()))).all()
    }
    for sid, (req_lvl, is_mand) in req_map.items():
        if sid in valid_skills:
            db.add(
                models.ProjectSkill(
                    project_id=project_id,
                    skill_id=sid,
                    required_level=req_lvl,
                    is_mandatory=is_mand,
                )
            )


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
    _sync_project_skills(
        db,
        project.id,
        skill_ids=data.skill_ids,
        skill_requirements=data.skill_requirements,
    )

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
    if "skill_requirements" in fields_set and data.skill_requirements is not None:
        _sync_project_skills(db, project.id, skill_requirements=data.skill_requirements)
    elif "skill_ids" in fields_set and data.skill_ids is not None:
        _sync_project_skills(db, project.id, skill_ids=data.skill_ids)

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
    """参画案件を業務経歴書へワンクリック Upsert 取り込み（顧客実名は守秘義務のため絶対に含めない）"""
    from app.services import career as career_service

    if not check_career_sheet_edit_permission(db, target_user_id=target_user_id, viewer_user_id=viewer.id, viewer=viewer):
        raise HTTPException(status_code=403, detail="このユーザーの業務経歴書を編集する権限がありません。")

    assignment = (
        db.query(models.ProjectAssignment)
        .options(
            joinedload(models.ProjectAssignment.project).joinedload(models.Project.account),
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

    history_row, created = career_service.upsert_assignment_history_no_commit(
        db,
        target_user_id=target_user_id,
        assignment=assignment,
        shift_existing=True,
    )

    record_audit_log(
        db,
        operator_id=viewer.id,
        action="IMPORT_ASSIGNMENT_TO_CAREER",
        target_entity="career_sheet",
        target_id=target_user_id,
        details=(
            f"{'Imported' if created else 'Updated'} assignment {assignment.id} "
            f"(project {assignment.project_id}) to career sheet (client_name excluded)"
        ),
    )
    db.commit()
    db.refresh(history_row)

    dur_months = calculate_months_inclusive(history_row.start_ym, history_row.end_ym) or 0
    return schemas.ProjectHistoryResponse(
        id=history_row.id,
        sort_order=history_row.sort_order,
        start_ym=history_row.start_ym,
        end_ym=history_row.end_ym,
        industry=history_row.industry,
        project_title=history_row.project_title,
        project_summary=history_row.project_summary,
        environment=history_row.environment,
        languages_tools=history_row.languages_tools,
        role_name=history_row.role_name,
        team_size=history_row.team_size,
        phases=_parse_phases(history_row.phases),
        source_assignment_id=history_row.source_assignment_id,
        duration_months=dur_months,
        duration_label=format_duration_ja(dur_months),
    )


def _candidate_matches_availability(summary: schemas.UserAssignmentSummary, availability: str) -> bool:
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


def get_project_candidates(
    db: Session,
    project_id: int,
    viewer: models.User,
    min_score: Optional[int] = None,
    availability: Optional[str] = None,
    include_assigned: bool = False,
    limit: int = 20,
) -> schemas.ProjectCandidatesResponse:
    """案件の要件スキル・稼働空き状況・資格/経歴に基づき有効社員をスコアリングして候補者を返却"""
    _require_project_manager(viewer)
    project = _query_project_with_relations(db, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="指定された現場・案件が見つかりません。")

    assigned_user_ids = {
        a.user_id for a in (project.assignments or []) if a.status in ("active", "planned")
    }

    active_users = (
        db.query(models.User)
        .options(
            selectinload(models.User.user_skills),
            selectinload(models.User.career_skills),
            selectinload(models.User.career_profile),
            selectinload(models.User.user_certifications).joinedload(models.UserCertification.certification),
            selectinload(models.User.project_histories),
        )
        .filter(models.User.is_active == True)
        .order_by(models.User.id.asc())
        .all()
    )

    summaries = build_all_user_assignment_summaries(db, include_importance=True)

    # ギャップスキル連動用の公開コースを事前ロード
    published_courses = (
        db.query(models.Course)
        .options(joinedload(models.Course.skill))
        .filter(models.Course.is_published == True, models.Course.is_archived == False)
        .order_by(models.Course.sort_order.asc(), models.Course.id.asc())
        .all()
    )
    courses_by_skill: Dict[int, List[schemas.CandidateRecommendedCourse]] = {}
    for c in published_courses:
        if c.skill_id is None:
            continue
        courses_by_skill.setdefault(c.skill_id, []).append(
            schemas.CandidateRecommendedCourse(
                id=c.id,
                title=c.title,
                skill_id=c.skill_id,
                skill_name=c.skill.name if c.skill else None,
                difficulty_level=c.difficulty_level,
                estimated_minutes=c.estimated_minutes,
            )
        )

    mandatory_reqs = [
        ps for ps in (project.project_skills or []) if ps.skill and (ps.is_mandatory is not False)
    ]
    preferred_reqs = [
        ps for ps in (project.project_skills or []) if ps.skill and ps.is_mandatory is False
    ]

    candidates: List[schemas.ProjectCandidateItem] = []
    for u in active_users:
        is_already_assigned = u.id in assigned_user_ids
        if not include_assigned and is_already_assigned:
            continue

        summary = summaries.get(u.id, schemas.UserAssignmentSummary())
        if availability and not _candidate_matches_availability(summary, availability.strip()):
            continue

        user_skills_map = {us.skill_id: us for us in u.user_skills}
        career_skill_ids = {cs.skill_id for cs in u.career_skills if cs.skill_id is not None}

        matched_skills: List[schemas.CandidateSkillMatchItem] = []
        gap_skills: List[schemas.CandidateSkillMatchItem] = []

        def _eval_skill_reqs(reqs: List[models.ProjectSkill]) -> tuple[float, int]:
            if not reqs:
                return (1.0, 0)
            ratios: List[float] = []
            matched_cnt = 0
            for ps in reqs:
                sk = ps.skill
                req_lvl = max(1, min(5, ps.required_level if ps.required_level is not None else 1))
                is_mand = bool(True if ps.is_mandatory is None else ps.is_mandatory)
                us = user_skills_map.get(ps.skill_id)
                curr_lvl = us.level if us else 1
                total_pt = us.total_point if us else 0
                has_evidence = (curr_lvl > 1) or (total_pt > 0) or (ps.skill_id in career_skill_ids)
                is_matched = (curr_lvl >= req_lvl) if req_lvl >= 2 else has_evidence

                if is_matched:
                    ratios.append(1.0)
                    matched_cnt += 1
                    matched_skills.append(
                        schemas.CandidateSkillMatchItem(
                            skill_id=sk.id,
                            skill_name=sk.name,
                            category_name=sk.category.name if sk.category else "",
                            required_level=req_lvl,
                            current_level=curr_lvl,
                            is_mandatory=is_mand,
                            gap=0,
                        )
                    )
                else:
                    gap_val = max(1, req_lvl - curr_lvl) if req_lvl >= 2 else 1
                    gap_skills.append(
                        schemas.CandidateSkillMatchItem(
                            skill_id=sk.id,
                            skill_name=sk.name,
                            category_name=sk.category.name if sk.category else "",
                            required_level=req_lvl,
                            current_level=curr_lvl,
                            is_mandatory=is_mand,
                            gap=gap_val,
                        )
                    )
                    if curr_lvl > 1 and req_lvl >= 2:
                        ratios.append(0.4 * ((curr_lvl - 1) / max(1, req_lvl - 1)))
                    elif has_evidence and req_lvl >= 2:
                        ratios.append(0.2)
                    else:
                        ratios.append(0.0)
            return (sum(ratios) / len(reqs), matched_cnt)

        m_ratio, m_matched_cnt = _eval_skill_reqs(mandatory_reqs)
        p_ratio, p_matched_cnt = _eval_skill_reqs(preferred_reqs)

        mandatory_score = int(round(50.0 * m_ratio))
        preferred_score = int(round(20.0 * p_ratio))

        if summary.availability_status == "bench":
            availability_score = 25
        elif summary.availability_status == "partial":
            free_pct = max(0, 100 - summary.total_allocation_pct)
            availability_score = min(
                25,
                10 + int(round(15.0 * (free_pct / 100.0))) + (4 if summary.is_releasing_soon else 0),
            )
        elif summary.availability_status == "full" and summary.is_releasing_soon:
            availability_score = 10
        else:
            availability_score = 0

        cert_count = sum(1 for uc in u.user_certifications if uc.certification is not None)
        history_count = len(u.project_histories)
        has_self_pr = bool(u.career_profile and (u.career_profile.self_pr or "").strip())
        profile_score = min(
            5,
            (2 if cert_count >= 1 else 0) + (1 if has_self_pr else 0) + (2 if history_count >= 1 else 0),
        )

        total_score = min(
            100,
            max(0, mandatory_score + preferred_score + availability_score + profile_score),
        )
        if min_score is not None and total_score < min_score:
            continue

        matched_skills.sort(key=lambda s: (0 if s.is_mandatory else 1, -s.current_level, s.skill_id))
        gap_skills.sort(key=lambda s: (0 if s.is_mandatory else 1, -s.gap, -s.required_level, s.skill_id))

        recommended_courses: List[schemas.CandidateRecommendedCourse] = []
        seen_course_ids = set()
        for gs in gap_skills:
            for cb in courses_by_skill.get(gs.skill_id, []):
                if cb.id not in seen_course_ids:
                    seen_course_ids.add(cb.id)
                    recommended_courses.append(cb)
                    if len(recommended_courses) >= 3:
                        break
            if len(recommended_courses) >= 3:
                break

        reasons: List[str] = []
        if mandatory_reqs:
            reasons.append(f"必須スキル {m_matched_cnt}/{len(mandatory_reqs)}件充足")
        if preferred_reqs:
            reasons.append(f"歓迎スキル {p_matched_cnt}/{len(preferred_reqs)}件充足")
        if summary.availability_status == "bench":
            reasons.append("現在アサインなし（即稼働可能）")
        elif summary.availability_status == "partial":
            reasons.append(f"稼働余力あり（現在 {summary.total_allocation_pct}%）")
        elif summary.is_releasing_soon and summary.nearest_release_date:
            reasons.append(f"リリース予定あり（{summary.nearest_release_date.strftime('%Y/%m/%d')}）")
        else:
            reasons.append(f"現在稼働 {summary.total_allocation_pct}%")
        if cert_count > 0 or history_count > 0:
            reasons.append(f"資格 {cert_count}件 / 経歴明細 {history_count}件")

        candidates.append(
            schemas.ProjectCandidateItem(
                user_id=u.id,
                user_name=u.name,
                email=u.email,
                department=u.department,
                role=u.role,
                score=total_score,
                score_breakdown=schemas.ProjectCandidateScoreBreakdown(
                    mandatory_skill_score=mandatory_score,
                    preferred_skill_score=preferred_score,
                    availability_score=availability_score,
                    profile_score=profile_score,
                ),
                availability_status=summary.availability_status,
                total_allocation_pct=summary.total_allocation_pct,
                nearest_release_date=summary.nearest_release_date,
                is_releasing_soon=summary.is_releasing_soon,
                is_already_assigned=is_already_assigned,
                matched_skills=matched_skills,
                gap_skills=gap_skills,
                recommended_courses=recommended_courses,
                reasons=reasons,
                certification_count=cert_count,
                career_history_count=history_count,
            )
        )

    candidates.sort(
        key=lambda c: (
            -c.score,
            -c.score_breakdown.mandatory_skill_score,
            -c.score_breakdown.availability_score,
            c.total_allocation_pct,
            c.user_id,
        )
    )
    total_candidates = len(candidates)
    return schemas.ProjectCandidatesResponse(
        project_id=project.id,
        project_name=project.name,
        total_candidates=total_candidates,
        candidates=candidates[:limit],
    )
