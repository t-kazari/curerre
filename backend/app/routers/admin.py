from datetime import date
from typing import Optional

from fastapi import APIRouter, Body, Depends, Query, Response
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import admin as admin_service

router = APIRouter()

_require_admin = auth.require_roles("admin", detail="管理者権限が必要です")


@router.get("/api/admin/users", response_model=schemas.AdminUserListResponse)
def list_admin_users(
    keyword: Optional[str] = Query(None, description="氏名・メール・部署キーワード検索"),
    role: Optional[str] = Query(None, description="ロールフィルタ"),
    department: Optional[str] = Query(None, description="部署フィルタ"),
    include_inactive: bool = Query(True, description="無効化済みユーザーを含めるか"),
    current_user: models.User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """管理者専用：社員アカウント一覧とサマリKPIを取得"""
    return admin_service.list_admin_users(
        db,
        keyword=keyword,
        role=role,
        department=department,
        include_inactive=include_inactive,
    )


@router.post("/api/admin/users", response_model=schemas.AdminUserCreateResponse)
def create_admin_user(
    payload: schemas.AdminUserCreateRequest,
    current_user: models.User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """管理者専用：新規社員アカウントを登録"""
    return admin_service.create_admin_user(db, operator=current_user, payload=payload)


@router.put("/api/admin/users/{user_id}", response_model=schemas.AdminUserResponse)
def update_admin_user(
    user_id: int,
    payload: schemas.AdminUserUpdateRequest,
    current_user: models.User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """管理者専用：社員アカウント属性・ロールを更新"""
    return admin_service.update_admin_user(
        db, operator=current_user, user_id=user_id, payload=payload
    )


@router.post("/api/admin/users/{user_id}/deactivate", response_model=schemas.AdminUserDeactivateResponse)
def deactivate_admin_user(
    user_id: int,
    payload: Optional[schemas.AdminUserDeactivateRequest] = Body(default=None),
    current_user: models.User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """管理者専用：社員アカウントを論理無効化し、PAT失効・必要に応じ稼働中アサインを終了"""
    end_active = payload.end_active_assignments if payload is not None else True
    return admin_service.deactivate_admin_user(
        db,
        operator=current_user,
        user_id=user_id,
        end_active_assignments=end_active,
    )


@router.post("/api/admin/users/{user_id}/reactivate", response_model=schemas.AdminUserResponse)
def reactivate_admin_user(
    user_id: int,
    current_user: models.User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """管理者専用：無効化済み社員アカウントを再有効化"""
    return admin_service.reactivate_admin_user(db, operator=current_user, user_id=user_id)


@router.post("/api/admin/users/{user_id}/reset-password", response_model=schemas.AdminPasswordResetResponse)
def reset_admin_user_password(
    user_id: int,
    payload: Optional[schemas.AdminPasswordResetRequest] = Body(default=None),
    current_user: models.User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """管理者専用：社員の一時パスワードを再発行"""
    new_password = payload.new_password if payload is not None else None
    return admin_service.reset_admin_user_password(
        db,
        operator=current_user,
        user_id=user_id,
        new_password=new_password,
    )


@router.get("/api/admin/audit-logs/export-csv")
def export_admin_audit_logs_csv(
    action: Optional[str] = Query(None, description="アクション種別フィルタ"),
    target_entity: Optional[str] = Query(None, description="対象エンティティフィルタ"),
    operator_id: Optional[int] = Query(None, description="操作者IDフィルタ"),
    keyword: Optional[str] = Query(None, description="キーワード検索"),
    date_from: Optional[date] = Query(None, description="開始日(YYYY-MM-DD)"),
    date_to: Optional[date] = Query(None, description="終了日(YYYY-MM-DD)"),
    current_user: models.User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """管理者専用：監査ログをUTF-8 BOM付きCSVとしてエクスポート"""
    csv_bytes = admin_service.export_admin_audit_logs_csv(
        db,
        action=action,
        target_entity=target_entity,
        operator_id=operator_id,
        keyword=keyword,
        date_from=date_from,
        date_to=date_to,
    )
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="currere_audit_logs.csv"',
        },
    )


@router.get("/api/admin/audit-logs", response_model=schemas.AdminAuditLogListResponse)
def list_admin_audit_logs(
    action: Optional[str] = Query(None, description="アクション種別フィルタ"),
    target_entity: Optional[str] = Query(None, description="対象エンティティフィルタ"),
    operator_id: Optional[int] = Query(None, description="操作者IDフィルタ"),
    keyword: Optional[str] = Query(None, description="キーワード検索"),
    date_from: Optional[date] = Query(None, description="開始日(YYYY-MM-DD)"),
    date_to: Optional[date] = Query(None, description="終了日(YYYY-MM-DD)"),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    current_user: models.User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """管理者専用：監査ログを検索・取得"""
    return admin_service.list_admin_audit_logs(
        db,
        action=action,
        target_entity=target_entity,
        operator_id=operator_id,
        keyword=keyword,
        date_from=date_from,
        date_to=date_to,
        limit=limit,
        offset=offset,
    )
