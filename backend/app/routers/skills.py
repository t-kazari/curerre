from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import skills as skills_service

router = APIRouter()


@router.get("/api/skills/categories", response_model=List[schemas.SkillCategoryResponse])
def get_skill_categories(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """カテゴリ、スキル、チェック項目、閾値の全マスタを取得"""
    return skills_service.get_skill_categories(db)


@router.get("/api/skills", response_model=List[schemas.SkillResponse])
def get_skills(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """全スキル一覧を取得"""
    return skills_service.get_skills(db)


@router.get("/api/job-types", response_model=List[schemas.JobTypeResponse])
def get_job_types(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """職種一覧および目標レーダーチャート基準値を取得"""
    return skills_service.get_job_types(db)


@router.get("/api/certifications", response_model=List[schemas.CertificationResponse])
def get_certifications(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """資格マスタ一覧"""
    return skills_service.get_certifications(db)
