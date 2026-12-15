from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import bookmarks as bookmarks_service

router = APIRouter()


@router.get("/api/bookmarks", response_model=schemas.BookmarkListResponse)
def get_my_bookmarks(
    target_type: Optional[str] = Query(None, description="対象種別（article, snippet）フィルタ"),
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """ログイン中ユーザーの保存したブックマーク一覧を取得"""
    return bookmarks_service.get_user_bookmarks(db, user_id=current_user.id, target_type=target_type)


@router.post("/api/bookmarks/toggle", response_model=schemas.BookmarkToggleResponse)
def toggle_bookmark(
    req: schemas.BookmarkToggleRequest,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """記事またはスニペットのブックマーク保存・解除トグル"""
    return bookmarks_service.toggle_bookmark_with_audit(
        db, user=current_user, target_type=req.target_type, target_id=req.target_id
    )
