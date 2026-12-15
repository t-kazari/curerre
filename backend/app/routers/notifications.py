from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import notifications as notifications_service

router = APIRouter()


@router.get("/api/notifications", response_model=schemas.NotificationListResponse)
def get_my_notifications(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """ログイン中ユーザーの通知一覧と未読件数を取得"""
    return notifications_service.get_user_notifications(db, user_id=current_user.id)


@router.post("/api/notifications/read-all")
def read_all_notifications(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """全通知を一括既読化"""
    count = notifications_service.mark_all_notifications_as_read(db, user_id=current_user.id)
    return {"message": f"{count}件の通知を既読にしました", "read_count": count, "success": True}


@router.post("/api/notifications/{notification_id}/read")
def read_notification(
    notification_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """単一通知を既読化"""
    success = notifications_service.mark_notification_as_read(db, notification_id=notification_id, user_id=current_user.id)
    if not success:
        raise HTTPException(status_code=404, detail="通知が見つかりません")
    return {"message": "通知を既読にしました", "success": True}
