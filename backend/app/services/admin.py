import csv
import io
import json
import secrets
import string
from datetime import date, datetime, time, timedelta
from typing import Dict, List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app import auth, models, schemas
from app.core.time import utc_now
from app.schemas.admin import VALID_USER_ROLES
from app.services.shared.audit import record_audit_log

_PASSWORD_ALPHABET = string.ascii_letters + string.digits


def _generate_temporary_password(length: int = 12) -> str:
    """英大文字・英小文字・数字を各1文字以上含む安全なランダムパスワードを生成する"""
    chars = [
        secrets.choice(string.ascii_uppercase),
        secrets.choice(string.ascii_lowercase),
        secrets.choice(string.digits),
    ]
    chars.extend(secrets.choice(_PASSWORD_ALPHABET) for _ in range(max(length - 3, 1)))
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


def _validate_role_or_raise(role: str) -> str:
    if role not in VALID_USER_ROLES:
        raise HTTPException(
            status_code=400,
            detail=f"無効なロールです。({', '.join(VALID_USER_ROLES)} のいずれかを指定してください)",
        )
    return role


def _normalize_email_or_raise(email: str) -> str:
    normalized = email.strip().lower()
    if "@" not in normalized or len(normalized) < 5:
        raise HTTPException(status_code=400, detail="有効なメールアドレスを入力してください")
    local, domain = normalized.split("@", 1)
    if not local or "." not in domain:
        raise HTTPException(status_code=400, detail="有効なメールアドレスを入力してください")
    return normalized


def _validate_job_type_or_raise(db: Session, job_type_id: Optional[int]) -> None:
    if job_type_id is None:
        return
    exists = db.query(models.JobType.id).filter(models.JobType.id == job_type_id).first()
    if not exists:
        raise HTTPException(status_code=404, detail="指定された目標職種が見つかりません")


def _load_user_activity_counts(
    db: Session, user_ids: Optional[List[int]] = None
) -> Tuple[Dict[int, int], Dict[int, int]]:
    now = utc_now()
    pat_query = db.query(models.UserApiToken.user_id, func.count(models.UserApiToken.id)).filter(
        models.UserApiToken.revoked_at.is_(None),
        or_(
            models.UserApiToken.expires_at.is_(None),
            models.UserApiToken.expires_at > now,
        ),
    )
    assign_query = db.query(
        models.ProjectAssignment.user_id, func.count(models.ProjectAssignment.id)
    ).filter(models.ProjectAssignment.status == "active")

    if user_ids is not None:
        if not user_ids:
            return {}, {}
        pat_query = pat_query.filter(models.UserApiToken.user_id.in_(user_ids))
        assign_query = assign_query.filter(models.ProjectAssignment.user_id.in_(user_ids))

    pat_counts = {
        uid: cnt for uid, cnt in pat_query.group_by(models.UserApiToken.user_id).all()
    }
    assign_counts = {
        uid: cnt for uid, cnt in assign_query.group_by(models.ProjectAssignment.user_id).all()
    }
    return pat_counts, assign_counts


def _build_admin_user_response(
    user: models.User,
    active_pat_count: int = 0,
    active_assignment_count: int = 0,
) -> schemas.AdminUserResponse:
    return schemas.AdminUserResponse(
        id=user.id,
        name=user.name,
        name_kana=user.name_kana,
        email=user.email,
        role=user.role,
        department=user.department,
        is_mentor=bool(user.is_mentor),
        is_active=bool(user.is_active),
        deactivated_at=user.deactivated_at,
        target_job_type_id=user.target_job_type_id,
        target_job_type_name=user.target_job_type.name if user.target_job_type else None,
        teams_id=user.teams_id,
        onboarding_status=user.onboarding_status or "not_started",
        login_count=user.login_count or 0,
        last_login_at=user.last_login_at,
        created_at=user.created_at,
        active_pat_count=active_pat_count,
        active_assignment_count=active_assignment_count,
    )


def _get_single_admin_user_response(db: Session, user: models.User) -> schemas.AdminUserResponse:
    pat_counts, assign_counts = _load_user_activity_counts(db, [user.id])
    return _build_admin_user_response(
        user,
        active_pat_count=pat_counts.get(user.id, 0),
        active_assignment_count=assign_counts.get(user.id, 0),
    )


def list_admin_users(
    db: Session,
    keyword: Optional[str] = None,
    role: Optional[str] = None,
    department: Optional[str] = None,
    include_inactive: bool = True,
) -> schemas.AdminUserListResponse:
    all_summary_rows = db.query(models.User.role, models.User.is_active).all()
    total_count = len(all_summary_rows)
    active_count = sum(1 for _, active in all_summary_rows if active)
    inactive_count = total_count - active_count
    role_counts: Dict[str, int] = {r: 0 for r in VALID_USER_ROLES}
    for r_val, _ in all_summary_rows:
        role_counts[r_val] = role_counts.get(r_val, 0) + 1

    query = db.query(models.User).options(joinedload(models.User.target_job_type))
    if not include_inactive:
        query = query.filter(models.User.is_active == True)
    if keyword and keyword.strip():
        kw = f"%{keyword.strip()}%"
        query = query.filter(
            or_(
                models.User.name.ilike(kw),
                models.User.name_kana.ilike(kw),
                models.User.email.ilike(kw),
                models.User.department.ilike(kw),
            )
        )
    if role and role.strip():
        query = query.filter(models.User.role == role.strip())
    if department and department.strip():
        query = query.filter(models.User.department == department.strip())

    users = query.order_by(models.User.id.asc()).all()
    user_ids = [u.id for u in users]
    pat_counts, assign_counts = _load_user_activity_counts(db, user_ids)

    items = [
        _build_admin_user_response(
            u,
            active_pat_count=pat_counts.get(u.id, 0),
            active_assignment_count=assign_counts.get(u.id, 0),
        )
        for u in users
    ]

    return schemas.AdminUserListResponse(
        total_count=total_count,
        active_count=active_count,
        inactive_count=inactive_count,
        role_counts=role_counts,
        users=items,
    )


def create_admin_user(
    db: Session,
    operator: models.User,
    payload: schemas.AdminUserCreateRequest,
) -> schemas.AdminUserCreateResponse:
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="氏名は必須です")

    email = _normalize_email_or_raise(payload.email)
    role = _validate_role_or_raise(payload.role.strip())
    _validate_job_type_or_raise(db, payload.target_job_type_id)

    existing = (
        db.query(models.User)
        .filter(func.lower(models.User.email) == email)
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="このメールアドレスは既に登録されています")

    raw_initial = payload.initial_password
    if raw_initial is None or raw_initial == "":
        raw_password = _generate_temporary_password(12)
        generated_password: Optional[str] = raw_password
    else:
        if len(raw_initial) < 8:
            raise HTTPException(
                status_code=400, detail="初期パスワードは8文字以上で入力してください"
            )
        raw_password = raw_initial
        generated_password = None

    name_kana = payload.name_kana.strip() if payload.name_kana and payload.name_kana.strip() else None
    department = payload.department.strip() if payload.department and payload.department.strip() else None
    teams_id = payload.teams_id.strip() if payload.teams_id and payload.teams_id.strip() else None

    new_user = models.User(
        name=name,
        name_kana=name_kana,
        email=email,
        role=role,
        department=department,
        is_mentor=bool(payload.is_mentor),
        is_active=True,
        deactivated_at=None,
        target_job_type_id=payload.target_job_type_id,
        teams_id=teams_id,
        hashed_password=auth.get_password_hash(raw_password),
        onboarding_status="not_started",
        login_count=0,
    )
    db.add(new_user)
    db.flush()

    record_audit_log(
        db,
        operator_id=operator.id,
        action="ADMIN_CREATE_USER",
        target_entity="user",
        target_id=new_user.id,
        details=json.dumps(
            {
                "email": new_user.email,
                "name": new_user.name,
                "role": new_user.role,
                "department": new_user.department,
                "password_auto_generated": generated_password is not None,
            },
            ensure_ascii=False,
        ),
    )

    user_with_rel = (
        db.query(models.User)
        .options(joinedload(models.User.target_job_type))
        .filter(models.User.id == new_user.id)
        .first()
    )
    return schemas.AdminUserCreateResponse(
        user=_get_single_admin_user_response(db, user_with_rel),
        generated_password=generated_password,
    )


def update_admin_user(
    db: Session,
    operator: models.User,
    user_id: int,
    payload: schemas.AdminUserUpdateRequest,
) -> schemas.AdminUserResponse:
    user = (
        db.query(models.User)
        .options(joinedload(models.User.target_job_type))
        .filter(models.User.id == user_id)
        .first()
    )
    if not user:
        raise HTTPException(status_code=404, detail="ユーザーが見つかりません")

    fields_set = payload.model_fields_set
    changes: Dict[str, object] = {}

    if "name" in fields_set and payload.name is not None:
        cleaned_name = payload.name.strip()
        if not cleaned_name:
            raise HTTPException(status_code=400, detail="氏名は必須です")
        user.name = cleaned_name
        changes["name"] = cleaned_name

    if "name_kana" in fields_set:
        cleaned_kana = (
            payload.name_kana.strip()
            if payload.name_kana and payload.name_kana.strip()
            else None
        )
        user.name_kana = cleaned_kana
        changes["name_kana"] = cleaned_kana

    if "email" in fields_set and payload.email is not None:
        normalized_email = _normalize_email_or_raise(payload.email)
        dup = (
            db.query(models.User.id)
            .filter(func.lower(models.User.email) == normalized_email, models.User.id != user_id)
            .first()
        )
        if dup:
            raise HTTPException(status_code=409, detail="このメールアドレスは既に登録されています")
        user.email = normalized_email
        changes["email"] = normalized_email

    if "role" in fields_set and payload.role is not None:
        next_role = _validate_role_or_raise(payload.role.strip())
        if user.id == operator.id and next_role != "admin":
            raise HTTPException(
                status_code=400,
                detail="自分自身の管理者ロール（admin）を降格することはできません",
            )
        user.role = next_role
        changes["role"] = next_role

    if "department" in fields_set:
        cleaned_dept = (
            payload.department.strip()
            if payload.department and payload.department.strip()
            else None
        )
        user.department = cleaned_dept
        changes["department"] = cleaned_dept

    if "is_mentor" in fields_set and payload.is_mentor is not None:
        user.is_mentor = bool(payload.is_mentor)
        changes["is_mentor"] = bool(payload.is_mentor)

    if "target_job_type_id" in fields_set:
        _validate_job_type_or_raise(db, payload.target_job_type_id)
        user.target_job_type_id = payload.target_job_type_id
        changes["target_job_type_id"] = payload.target_job_type_id

    if "teams_id" in fields_set:
        cleaned_teams = (
            payload.teams_id.strip() if payload.teams_id and payload.teams_id.strip() else None
        )
        user.teams_id = cleaned_teams
        changes["teams_id"] = cleaned_teams

    record_audit_log(
        db,
        operator_id=operator.id,
        action="ADMIN_UPDATE_USER",
        target_entity="user",
        target_id=user.id,
        details=json.dumps(changes, ensure_ascii=False),
    )

    db.refresh(user)
    user_with_rel = (
        db.query(models.User)
        .options(joinedload(models.User.target_job_type))
        .filter(models.User.id == user.id)
        .first()
    )
    return _get_single_admin_user_response(db, user_with_rel)


def deactivate_admin_user(
    db: Session,
    operator: models.User,
    user_id: int,
    end_active_assignments: bool = True,
) -> schemas.AdminUserDeactivateResponse:
    user = (
        db.query(models.User)
        .options(joinedload(models.User.target_job_type))
        .filter(models.User.id == user_id)
        .first()
    )
    if not user:
        raise HTTPException(status_code=404, detail="ユーザーが見つかりません")

    if user.id == operator.id:
        raise HTTPException(
            status_code=400, detail="自分自身のアカウントを無効化することはできません"
        )

    now = utc_now()
    if user.is_active:
        user.is_active = False
        user.deactivated_at = now

    active_tokens = (
        db.query(models.UserApiToken)
        .filter(
            models.UserApiToken.user_id == user.id,
            models.UserApiToken.revoked_at.is_(None),
        )
        .all()
    )
    for tok in active_tokens:
        tok.revoked_at = now

    ended_assignment_count = 0
    if end_active_assignments:
        active_assignments = (
            db.query(models.ProjectAssignment)
            .filter(
                models.ProjectAssignment.user_id == user.id,
                models.ProjectAssignment.status == "active",
            )
            .all()
        )
        today = date.today()
        for assign in active_assignments:
            assign.status = "ended"
            assign.end_date = assign.end_date or today
            ended_assignment_count += 1

    record_audit_log(
        db,
        operator_id=operator.id,
        action="ADMIN_DEACTIVATE_USER",
        target_entity="user",
        target_id=user.id,
        details=json.dumps(
            {
                "email": user.email,
                "revoked_token_count": len(active_tokens),
                "ended_assignment_count": ended_assignment_count,
                "end_active_assignments": end_active_assignments,
            },
            ensure_ascii=False,
        ),
    )

    user_with_rel = (
        db.query(models.User)
        .options(joinedload(models.User.target_job_type))
        .filter(models.User.id == user.id)
        .first()
    )
    return schemas.AdminUserDeactivateResponse(
        user=_get_single_admin_user_response(db, user_with_rel),
        revoked_token_count=len(active_tokens),
        ended_assignment_count=ended_assignment_count,
        message=f"{user.name} さんのアカウントを無効化しました",
    )


def reactivate_admin_user(
    db: Session,
    operator: models.User,
    user_id: int,
) -> schemas.AdminUserResponse:
    user = (
        db.query(models.User)
        .options(joinedload(models.User.target_job_type))
        .filter(models.User.id == user_id)
        .first()
    )
    if not user:
        raise HTTPException(status_code=404, detail="ユーザーが見つかりません")

    user.is_active = True
    user.deactivated_at = None

    record_audit_log(
        db,
        operator_id=operator.id,
        action="ADMIN_REACTIVATE_USER",
        target_entity="user",
        target_id=user.id,
        details=json.dumps({"email": user.email}, ensure_ascii=False),
    )

    user_with_rel = (
        db.query(models.User)
        .options(joinedload(models.User.target_job_type))
        .filter(models.User.id == user.id)
        .first()
    )
    return _get_single_admin_user_response(db, user_with_rel)


def reset_admin_user_password(
    db: Session,
    operator: models.User,
    user_id: int,
    new_password: Optional[str] = None,
) -> schemas.AdminPasswordResetResponse:
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="ユーザーが見つかりません")

    auto_generated = new_password is None or new_password == ""
    if auto_generated:
        raw_password = _generate_temporary_password(12)
    else:
        if len(new_password) < 8:
            raise HTTPException(
                status_code=400, detail="新しいパスワードは8文字以上で入力してください"
            )
        raw_password = new_password

    user.hashed_password = auth.get_password_hash(raw_password)

    record_audit_log(
        db,
        operator_id=operator.id,
        action="ADMIN_RESET_PASSWORD",
        target_entity="user",
        target_id=user.id,
        details=json.dumps(
            {"email": user.email, "auto_generated": auto_generated},
            ensure_ascii=False,
        ),
    )

    return schemas.AdminPasswordResetResponse(
        user_id=user.id,
        generated_password=raw_password,
        message=f"{user.name} さんの一時パスワードを再発行しました",
    )


def _build_audit_log_query(
    db: Session,
    action: Optional[str] = None,
    target_entity: Optional[str] = None,
    operator_id: Optional[int] = None,
    keyword: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
):
    query = db.query(
        models.AuditLog,
        models.User.name.label("operator_name"),
        models.User.email.label("operator_email"),
    ).outerjoin(models.User, models.AuditLog.operator_id == models.User.id)

    if action and action.strip():
        query = query.filter(models.AuditLog.action == action.strip())
    if target_entity and target_entity.strip():
        query = query.filter(models.AuditLog.target_entity == target_entity.strip())
    if operator_id is not None:
        query = query.filter(models.AuditLog.operator_id == operator_id)
    if keyword and keyword.strip():
        kw = f"%{keyword.strip()}%"
        query = query.filter(
            or_(
                models.AuditLog.action.ilike(kw),
                models.AuditLog.target_entity.ilike(kw),
                models.AuditLog.details.ilike(kw),
                models.User.name.ilike(kw),
                models.User.email.ilike(kw),
            )
        )
    if date_from is not None:
        start_dt = datetime.combine(date_from, time.min)
        query = query.filter(models.AuditLog.created_at >= start_dt)
    if date_to is not None:
        end_exclusive = datetime.combine(date_to + timedelta(days=1), time.min)
        query = query.filter(models.AuditLog.created_at < end_exclusive)

    return query


def list_admin_audit_logs(
    db: Session,
    action: Optional[str] = None,
    target_entity: Optional[str] = None,
    operator_id: Optional[int] = None,
    keyword: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    limit: int = 50,
    offset: int = 0,
) -> schemas.AdminAuditLogListResponse:
    base_query = _build_audit_log_query(
        db,
        action=action,
        target_entity=target_entity,
        operator_id=operator_id,
        keyword=keyword,
        date_from=date_from,
        date_to=date_to,
    )
    total_count = base_query.count()
    rows = (
        base_query.order_by(models.AuditLog.created_at.desc(), models.AuditLog.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    action_rows = (
        db.query(models.AuditLog.action)
        .filter(models.AuditLog.action.isnot(None))
        .distinct()
        .all()
    )
    entity_rows = (
        db.query(models.AuditLog.target_entity)
        .filter(models.AuditLog.target_entity.isnot(None))
        .distinct()
        .all()
    )
    available_actions = sorted({r[0] for r in action_rows if r[0]})
    available_entities = sorted({r[0] for r in entity_rows if r[0]})

    logs = [
        schemas.AdminAuditLogItem(
            id=log.id,
            operator_id=log.operator_id,
            operator_name=op_name,
            operator_email=op_email,
            action=log.action,
            target_entity=log.target_entity,
            target_id=log.target_id,
            details=log.details,
            created_at=log.created_at,
        )
        for log, op_name, op_email in rows
    ]

    return schemas.AdminAuditLogListResponse(
        total_count=total_count,
        limit=limit,
        offset=offset,
        available_actions=available_actions,
        available_entities=available_entities,
        logs=logs,
    )


def export_admin_audit_logs_csv(
    db: Session,
    action: Optional[str] = None,
    target_entity: Optional[str] = None,
    operator_id: Optional[int] = None,
    keyword: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
) -> bytes:
    rows = (
        _build_audit_log_query(
            db,
            action=action,
            target_entity=target_entity,
            operator_id=operator_id,
            keyword=keyword,
            date_from=date_from,
            date_to=date_to,
        )
        .order_by(models.AuditLog.created_at.desc(), models.AuditLog.id.desc())
        .all()
    )

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "ログID",
            "日時(UTC)",
            "操作者ID",
            "操作者氏名",
            "操作者メール",
            "アクション",
            "対象種別",
            "対象ID",
            "詳細",
        ]
    )
    for log, op_name, op_email in rows:
        writer.writerow(
            [
                log.id,
                log.created_at.isoformat() if log.created_at else "",
                log.operator_id if log.operator_id is not None else "",
                op_name or "",
                op_email or "",
                log.action,
                log.target_entity,
                log.target_id if log.target_id is not None else "",
                log.details or "",
            ]
        )

    return ("\ufeff" + output.getvalue()).encode("utf-8")
