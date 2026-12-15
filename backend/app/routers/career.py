from typing import Optional
from fastapi import APIRouter, Body, Depends, Query, Response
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


_require_project_manager_roles = auth.require_roles(
    "admin",
    "manager",
    "sales",
    detail="この操作には営業担当（sales）・管理職（manager）・管理者（admin）のいずれかの権限が必要です。",
)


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


@router.get("/api/users/{user_id}/career-sheet/sync-preview", response_model=schemas.CareerSyncPreviewResponse)
def get_career_sync_preview_api(
    user_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """参画案件と業務経歴書の差分プレビュー＆未登録スキル候補を取得（本人・admin のみ）"""
    return career_service.get_career_sync_preview(db, target_user_id=user_id, viewer=current_user)


@router.post("/api/users/{user_id}/career-sheet/sync-assignments", response_model=schemas.CareerSheetResponse)
def sync_career_assignments_api(
    user_id: int,
    payload: Optional[schemas.CareerSyncAssignmentsRequest] = Body(default=None),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """選択または全参画案件を業務経歴書へ一括 Upsert 同期し、未登録スキルを補完（本人・admin のみ）"""
    return career_service.sync_career_assignments(db, target_user_id=user_id, viewer=current_user, payload=payload)


@router.post("/api/users/{user_id}/career-sheet/generate-pr-draft", response_model=schemas.CareerPrDraftResponse)
def generate_career_pr_draft_api(
    user_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """保有スキル・資格・参画経歴・目標職種から顧客実名を含まない自己PRたたき台を生成（本人・admin のみ）"""
    return career_service.generate_career_pr_draft(db, target_user_id=user_id, viewer=current_user)


@router.post("/api/career-sheets/export-bundle")
def export_career_bundle_api(
    payload: schemas.CareerBundleExportRequest,
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """複数社員の業務経歴書を一括 ZIP 出力（営業/管理職/管理者限定・閲覧権限検証付き）"""
    content, media_type, content_disposition = career_service.export_career_bundle(
        db, viewer=current_user, payload=payload
    )
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": content_disposition,
            "Cache-Control": "no-store",
        },
    )
