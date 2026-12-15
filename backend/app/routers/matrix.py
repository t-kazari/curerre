from typing import Optional
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import matrix as matrix_service

router = APIRouter()

_require_matrix_roles = auth.require_roles(
    "admin",
    "manager",
    detail="スキルおよび職種要件の編集権限がありません（管理者または管理職のみ）",
)


@router.get("/api/matrix/skills", response_model=schemas.SkillMatrixResponse)
def get_skill_matrix_api(
    department: Optional[str] = Query(None, description="部署フィルタ"),
    job_type_id: Optional[int] = Query(None, description="職種フィルタ"),
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_matrix_roles),
):
    """管理者・管理職専用の社員別スキルマトリクスデータ取得"""
    return matrix_service.get_skill_matrix(db, department=department, job_type_id=job_type_id)


@router.get("/api/matrix/department-heatmap", response_model=schemas.DepartmentHeatmapResponse)
def get_department_heatmap_api(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_matrix_roles),
):
    """管理者・管理職専用の部署別スキルケイパビリティヒートマップデータ取得"""
    return matrix_service.get_department_skill_heatmap(db)


@router.get("/api/matrix/export-csv")
def export_skill_matrix_csv_api(
    department: Optional[str] = Query(None, description="部署フィルタ"),
    job_type_id: Optional[int] = Query(None, description="職種フィルタ"),
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_matrix_roles),
):
    """スキルマトリクスデータのCSVエクスポート（BOM付きUTF-8）"""
    csv_bytes = matrix_service.export_skill_matrix_csv(
        db, viewer_id=current_user.id, department=department, job_type_id=job_type_id
    )
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={
            "Content-Disposition": "attachment; filename=skill_matrix_export.csv",
        },
    )
