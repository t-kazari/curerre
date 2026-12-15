from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import skill_cms as skill_cms_service

router = APIRouter()

_require_skill_cms_roles = auth.require_roles(
    "admin",
    "manager",
    detail="スキルおよび職種要件の編集権限がありません（管理者または管理職のみ）",
)


@router.post("/api/cms/skill-categories", response_model=schemas.SkillCategoryResponse)
def create_cms_skill_category(
    data: schemas.SkillCategoryCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.create_skill_category_with_audit(db, current_user, data)


@router.put("/api/cms/skill-categories/{category_id}", response_model=schemas.SkillCategoryResponse)
def update_cms_skill_category(
    category_id: int,
    data: schemas.SkillCategoryUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.update_skill_category_with_audit(db, current_user, category_id, data)


@router.delete("/api/cms/skill-categories/{category_id}")
def delete_cms_skill_category(
    category_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.delete_skill_category_with_audit(db, current_user, category_id)


@router.post("/api/cms/skills", response_model=schemas.SkillResponse)
def create_cms_skill(
    data: schemas.SkillCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.create_skill_with_audit(db, current_user, data)


@router.put("/api/cms/skills/{skill_id}", response_model=schemas.SkillResponse)
def update_cms_skill(
    skill_id: int,
    data: schemas.SkillUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.update_skill_with_audit(db, current_user, skill_id, data)


@router.delete("/api/cms/skills/{skill_id}")
def delete_cms_skill(
    skill_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.delete_skill_with_audit(db, current_user, skill_id)


@router.post("/api/cms/skills/{skill_id}/items", response_model=schemas.SkillItemResponse)
def create_cms_skill_item(
    skill_id: int,
    data: schemas.SkillItemCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.create_skill_item_with_audit(db, current_user, skill_id, data)


@router.put("/api/cms/skill-items/{item_id}", response_model=schemas.SkillItemResponse)
def update_cms_skill_item(
    item_id: int,
    data: schemas.SkillItemUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.update_skill_item_with_audit(db, current_user, item_id, data)


@router.delete("/api/cms/skill-items/{item_id}")
def delete_cms_skill_item(
    item_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.delete_skill_item_with_audit(db, current_user, item_id)


@router.put("/api/cms/skills/{skill_id}/thresholds", response_model=List[schemas.SkillThresholdResponse])
def upsert_cms_skill_thresholds(
    skill_id: int,
    data: schemas.SkillThresholdUpsertRequest,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.upsert_skill_thresholds_with_audit(db, current_user, skill_id, data)


@router.post("/api/cms/job-types", response_model=schemas.JobTypeResponse)
def create_cms_job_type(
    data: schemas.JobTypeCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.create_job_type_with_audit(db, current_user, data)


@router.put("/api/cms/job-types/{job_type_id}", response_model=schemas.JobTypeResponse)
def update_cms_job_type(
    job_type_id: int,
    data: schemas.JobTypeUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.update_job_type_with_audit(db, current_user, job_type_id, data)


@router.delete("/api/cms/job-types/{job_type_id}")
def delete_cms_job_type(
    job_type_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.delete_job_type_with_audit(db, current_user, job_type_id)


@router.put("/api/cms/job-types/{job_type_id}/benchmarks", response_model=List[schemas.JobTypeSkillResponse])
def upsert_cms_job_type_benchmarks(
    job_type_id: int,
    data: schemas.JobTypeBenchmarksUpsertRequest,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_require_skill_cms_roles),
):
    return skill_cms_service.upsert_job_type_benchmarks_with_audit(db, current_user, job_type_id, data)
