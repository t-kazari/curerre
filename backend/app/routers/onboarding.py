from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import onboarding as onboarding_service
from app.services import users as users_service

router = APIRouter()


@router.post("/api/users/me/onboarding", response_model=schemas.AuthUserResponse)
def update_my_onboarding(
    payload: schemas.OnboardingUpdateRequest,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """初回個人設定（オンボーディング）の途中保存・完了・スキップを一括処理"""
    updated_user = onboarding_service.save_user_onboarding(db, user=current_user, payload=payload)
    return users_service.build_auth_user_response(updated_user, should_show_onboarding=False)


@router.get("/api/users/me/next-actions", response_model=schemas.NextActionsResponse)
def get_my_next_actions(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """マイダッシュボード上部のネクストアクション＆スキル↔コース相互導線データを一括取得"""
    return onboarding_service.get_user_next_actions(db, user=current_user)
