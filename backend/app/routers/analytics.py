from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import analytics as analytics_service

router = APIRouter()

_require_analytics_roles = auth.require_roles(
    "admin",
    "manager",
    detail="アナリティクス閲覧権限がありません（管理職または管理者のみ）",
)


@router.get("/api/analytics/summary", response_model=schemas.AnalyticsSummaryResponse)
def get_analytics_summary(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_analytics_roles),
    db: Session = Depends(get_db),
):
    """経営・人事・管理職向け全社ケイパビリティ・アナリティクス"""
    return analytics_service.get_analytics_summary(db)


@router.get("/api/analytics/dashboard", response_model=schemas.AnalyticsDashboardResponse)
def get_analytics_dashboard(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_analytics_roles),
    db: Session = Depends(get_db),
):
    """経営・人事・管理職向け 3大ダッシュボード（組織・学習LMS・ナレッジ貢献）総合アナリティクス"""
    return analytics_service.get_analytics_dashboard(db)
