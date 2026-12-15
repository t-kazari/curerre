from typing import Optional
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import career as career_service

router = APIRouter()


@router.get("/api/users/{user_id}/career-sheet", response_model=schemas.CareerSheetResponse)
def get_user_career_sheet(
    user_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """業務経歴書一式を取得（本人 / 全階層上長 / manager / admin / sales のみ許可）"""
    return career_service.get_career_sheet_with_audit(db, target_user_id=user_id, viewer=current_user)


@router.put("/api/users/{user_id}/career-sheet", response_model=schemas.CareerSheetResponse)
def update_user_career_sheet(
    user_id: int,
    payload: schemas.CareerSheetUpdateRequest,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """業務経歴書（基本情報・自己PR・スキルセット・業務経歴明細）を一括保存（本人・admin のみ）"""
    return career_service.save_career_sheet(db, target_user_id=user_id, viewer=current_user, payload=payload)


@router.get("/api/users/{user_id}/career-sheet/export")
def export_user_career_sheet(
    user_id: int,
    format: str = Query("xlsx", description="出力形式（xlsx または pdf）"),
    masked: bool = Query(True, description="イニシャルマスキングON/OFF（true=客先提出用マスク）"),
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """業務経歴書を Excel (.xlsx) または PDF (.pdf) バイナリとしてエクスポート"""
    content, media_type, content_disposition = career_service.export_career_sheet_file(
        db, target_user_id=user_id, viewer=current_user, fmt=format, masked=masked
    )
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": content_disposition,
            "Cache-Control": "no-store",
        },
    )
