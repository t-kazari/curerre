from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import users as users_service

router = APIRouter()


@router.post("/api/auth/login", response_model=schemas.TokenResponse)
def login(login_req: schemas.LoginRequest, db: Session = Depends(get_db)):
    """メールアドレスとパスワードによるログイン＆JWT発行"""
    return users_service.authenticate_user(db, email=login_req.email, password=login_req.password)


@router.get("/api/auth/me", response_model=schemas.AuthUserResponse)
def get_me(current_user: models.User = Depends(auth.get_current_user)):
    """現在ログイン中のユーザー情報取得"""
    return users_service.build_auth_user_response(current_user, should_show_onboarding=False)


@router.post("/api/auth/change-password", response_model=schemas.PasswordChangeResponse)
def change_password(
    req: schemas.PasswordChangeRequest,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """ログイン中ユーザーのパスワード変更"""
    return users_service.change_user_password(db, user=current_user, req=req)
