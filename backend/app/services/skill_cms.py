from typing import List
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload

from app import models, schemas
from app.services.shared.audit import record_audit_log
from app.services.shared.permissions import check_cms_manager_permission



def create_skill_category(db: Session, data: schemas.SkillCategoryCreate) -> models.SkillCategory:
    existing = db.query(models.SkillCategory).filter(models.SkillCategory.name == data.name.strip()).first()
    if existing:
        raise HTTPException(status_code=400, detail="同名のカテゴリが既に存在します")
    cat = models.SkillCategory(name=data.name.strip(), sort_order=data.sort_order)
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


def update_skill_category(db: Session, category_id: int, data: schemas.SkillCategoryUpdate) -> models.SkillCategory:
    cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="カテゴリが見つかりません")
    if data.name is not None:
        trimmed = data.name.strip()
        existing = db.query(models.SkillCategory).filter(models.SkillCategory.name == trimmed, models.SkillCategory.id != category_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="同名のカテゴリが既に存在します")
        cat.name = trimmed
    if data.sort_order is not None:
        cat.sort_order = data.sort_order
    db.commit()
    db.refresh(cat)
    return cat


def delete_skill_category(db: Session, category_id: int) -> bool:
    cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="カテゴリが見つかりません")
    db.delete(cat)
    db.commit()
    return True


def create_skill(db: Session, data: schemas.SkillCreate) -> models.Skill:
    cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == data.category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="親カテゴリが見つかりません")
    skill = models.Skill(
        category_id=data.category_id,
        name=data.name.strip(),
        description=data.description.strip() if data.description else None,
    )
    db.add(skill)
    db.commit()
    db.refresh(skill)

    # デフォルトのレベル1〜5閾値を自動生成
    default_thresholds = [
        models.SkillThreshold(skill_id=skill.id, level=1, min_point=0, max_point=1),
        models.SkillThreshold(skill_id=skill.id, level=2, min_point=2, max_point=3),
        models.SkillThreshold(skill_id=skill.id, level=3, min_point=4, max_point=5),
        models.SkillThreshold(skill_id=skill.id, level=4, min_point=6, max_point=7),
        models.SkillThreshold(skill_id=skill.id, level=5, min_point=8, max_point=10),
    ]
    db.add_all(default_thresholds)
    db.commit()
    db.refresh(skill)
    return skill


def update_skill(db: Session, skill_id: int, data: schemas.SkillUpdate) -> models.Skill:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")
    if data.category_id is not None:
        cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == data.category_id).first()
        if not cat:
            raise HTTPException(status_code=404, detail="親カテゴリが見つかりません")
        skill.category_id = data.category_id
    if data.name is not None:
        skill.name = data.name.strip()
    if data.description is not None:
        skill.description = data.description.strip()
    db.commit()
    db.refresh(skill)
    return skill


def delete_skill(db: Session, skill_id: int) -> bool:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")
    db.delete(skill)
    db.commit()
    return True


def create_skill_item(db: Session, skill_id: int, data: schemas.SkillItemCreate) -> models.SkillItem:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")
    item = models.SkillItem(
        skill_id=skill_id,
        title=data.title.strip(),
        point=max(1, data.point),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def update_skill_item(db: Session, item_id: int, data: schemas.SkillItemUpdate) -> models.SkillItem:
    item = db.query(models.SkillItem).filter(models.SkillItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="チェック項目が見つかりません")
    if data.title is not None:
        item.title = data.title.strip()
    if data.point is not None:
        item.point = max(1, data.point)
    db.commit()
    db.refresh(item)
    return item


def delete_skill_item(db: Session, item_id: int) -> bool:
    item = db.query(models.SkillItem).filter(models.SkillItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="チェック項目が見つかりません")
    db.delete(item)
    db.commit()
    return True


def upsert_skill_thresholds(
    db: Session, skill_id: int, data: schemas.SkillThresholdUpsertRequest
) -> List[models.SkillThreshold]:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")

    db.query(models.SkillThreshold).filter(models.SkillThreshold.skill_id == skill_id).delete()
    new_ths = []
    for item in sorted(data.thresholds, key=lambda x: x.level):
        th = models.SkillThreshold(
            skill_id=skill_id,
            level=item.level,
            min_point=item.min_point,
            max_point=item.max_point,
        )
        new_ths.append(th)
        db.add(th)

    db.commit()
    return db.query(models.SkillThreshold).filter(models.SkillThreshold.skill_id == skill_id).order_by(models.SkillThreshold.level.asc()).all()


def create_job_type(db: Session, data: schemas.JobTypeCreate) -> models.JobType:
    existing = db.query(models.JobType).filter(models.JobType.name == data.name.strip()).first()
    if existing:
        raise HTTPException(status_code=400, detail="同名の職種が既に存在します")
    jt = models.JobType(name=data.name.strip(), description=data.description.strip() if data.description else None)
    db.add(jt)
    db.commit()
    db.refresh(jt)
    return jt


def update_job_type(db: Session, job_type_id: int, data: schemas.JobTypeUpdate) -> models.JobType:
    jt = db.query(models.JobType).filter(models.JobType.id == job_type_id).first()
    if not jt:
        raise HTTPException(status_code=404, detail="職種が見つかりません")
    if data.name is not None:
        trimmed = data.name.strip()
        existing = db.query(models.JobType).filter(models.JobType.name == trimmed, models.JobType.id != job_type_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="同名の職種が既に存在します")
        jt.name = trimmed
    if data.description is not None:
        jt.description = data.description.strip()
    db.commit()
    db.refresh(jt)
    return jt


def delete_job_type(db: Session, job_type_id: int) -> bool:
    jt = db.query(models.JobType).filter(models.JobType.id == job_type_id).first()
    if not jt:
        raise HTTPException(status_code=404, detail="職種が見つかりません")
    db.delete(jt)
    db.commit()
    return True


def upsert_job_type_benchmarks(
    db: Session, job_type_id: int, data: schemas.JobTypeBenchmarksUpsertRequest
) -> List[models.JobTypeSkill]:
    jt = db.query(models.JobType).filter(models.JobType.id == job_type_id).first()
    if not jt:
        raise HTTPException(status_code=404, detail="職種が見つかりません")

    db.query(models.JobTypeSkill).filter(models.JobTypeSkill.job_type_id == job_type_id).delete()

    new_benchmarks = []
    for bm in data.benchmarks:
        if bm.target_level > 0:
            b = models.JobTypeSkill(
                job_type_id=job_type_id,
                skill_id=bm.skill_id,
                target_level=min(5, max(1, bm.target_level)),
            )
            db.add(b)
            new_benchmarks.append(b)

    db.commit()
    return db.query(models.JobTypeSkill).filter(models.JobTypeSkill.job_type_id == job_type_id).all()


def _build_job_type_benchmarks(db: Session, benchmarks) -> List[schemas.JobTypeSkillResponse]:
    skill_dict = {s.id: s.name for s in db.query(models.Skill).all()}
    return [
        schemas.JobTypeSkillResponse(
            id=bm.id,
            job_type_id=bm.job_type_id,
            skill_id=bm.skill_id,
            target_level=bm.target_level,
            skill_name=skill_dict.get(bm.skill_id, ""),
        )
        for bm in benchmarks
    ]


def create_skill_category_with_audit(
    db: Session, viewer: models.User, data: schemas.SkillCategoryCreate
) -> models.SkillCategory:
    check_cms_manager_permission(viewer)
    cat = create_skill_category(db, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_SKILL_CATEGORY",
        target_entity="skill_category",
        target_id=cat.id,
        details=f"Created skill category '{cat.name}'",
    )
    return cat


def update_skill_category_with_audit(
    db: Session, viewer: models.User, category_id: int, data: schemas.SkillCategoryUpdate
) -> models.SkillCategory:
    check_cms_manager_permission(viewer)
    cat = update_skill_category(db, category_id, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_SKILL_CATEGORY",
        target_entity="skill_category",
        target_id=cat.id,
        details=f"Updated skill category '{cat.name}'",
    )
    return cat


def delete_skill_category_with_audit(db: Session, viewer: models.User, category_id: int) -> dict:
    check_cms_manager_permission(viewer)
    delete_skill_category(db, category_id)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_SKILL_CATEGORY",
        target_entity="skill_category",
        target_id=category_id,
        details=f"Deleted skill category {category_id}",
    )
    return {"message": "カテゴリを削除しました"}


def create_skill_with_audit(
    db: Session, viewer: models.User, data: schemas.SkillCreate
) -> models.Skill:
    check_cms_manager_permission(viewer)
    skill = create_skill(db, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_SKILL",
        target_entity="skill",
        target_id=skill.id,
        details=f"Created skill '{skill.name}' in category {skill.category_id}",
    )
    return skill


def update_skill_with_audit(
    db: Session, viewer: models.User, skill_id: int, data: schemas.SkillUpdate
) -> models.Skill:
    check_cms_manager_permission(viewer)
    skill = update_skill(db, skill_id, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_SKILL",
        target_entity="skill",
        target_id=skill.id,
        details=f"Updated skill '{skill.name}'",
    )
    return skill


def delete_skill_with_audit(db: Session, viewer: models.User, skill_id: int) -> dict:
    check_cms_manager_permission(viewer)
    delete_skill(db, skill_id)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_SKILL",
        target_entity="skill",
        target_id=skill_id,
        details=f"Deleted skill {skill_id}",
    )
    return {"message": "スキルを削除しました"}


def create_skill_item_with_audit(
    db: Session, viewer: models.User, skill_id: int, data: schemas.SkillItemCreate
) -> models.SkillItem:
    check_cms_manager_permission(viewer)
    item = create_skill_item(db, skill_id, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_SKILL_ITEM",
        target_entity="skill_item",
        target_id=item.id,
        details=f"Created skill item '{item.title}' ({item.point}pt) for skill {skill_id}",
    )
    return item


def update_skill_item_with_audit(
    db: Session, viewer: models.User, item_id: int, data: schemas.SkillItemUpdate
) -> models.SkillItem:
    check_cms_manager_permission(viewer)
    item = update_skill_item(db, item_id, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_SKILL_ITEM",
        target_entity="skill_item",
        target_id=item.id,
        details=f"Updated skill item '{item.title}' ({item.point}pt)",
    )
    return item


def delete_skill_item_with_audit(db: Session, viewer: models.User, item_id: int) -> dict:
    check_cms_manager_permission(viewer)
    delete_skill_item(db, item_id)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_SKILL_ITEM",
        target_entity="skill_item",
        target_id=item_id,
        details=f"Deleted skill item {item_id}",
    )
    return {"message": "チェック項目を削除しました"}


def upsert_skill_thresholds_with_audit(
    db: Session, viewer: models.User, skill_id: int, data: schemas.SkillThresholdUpsertRequest
) -> List[models.SkillThreshold]:
    check_cms_manager_permission(viewer)
    ths = upsert_skill_thresholds(db, skill_id, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPSERT_SKILL_THRESHOLDS",
        target_entity="skill_threshold",
        target_id=skill_id,
        details=f"Updated thresholds for skill {skill_id}",
    )
    return ths


def create_job_type_with_audit(
    db: Session, viewer: models.User, data: schemas.JobTypeCreate
) -> schemas.JobTypeResponse:
    check_cms_manager_permission(viewer)
    jt = create_job_type(db, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_JOB_TYPE",
        target_entity="job_type",
        target_id=jt.id,
        details=f"Created job type '{jt.name}'",
    )
    return schemas.JobTypeResponse(
        id=jt.id,
        name=jt.name,
        description=jt.description,
        benchmarks=[],
    )


def update_job_type_with_audit(
    db: Session, viewer: models.User, job_type_id: int, data: schemas.JobTypeUpdate
) -> schemas.JobTypeResponse:
    check_cms_manager_permission(viewer)
    jt = update_job_type(db, job_type_id, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_JOB_TYPE",
        target_entity="job_type",
        target_id=jt.id,
        details=f"Updated job type '{jt.name}'",
    )
    return schemas.JobTypeResponse(
        id=jt.id,
        name=jt.name,
        description=jt.description,
        benchmarks=_build_job_type_benchmarks(db, jt.benchmarks),
    )


def delete_job_type_with_audit(db: Session, viewer: models.User, job_type_id: int) -> dict:
    check_cms_manager_permission(viewer)
    delete_job_type(db, job_type_id)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_JOB_TYPE",
        target_entity="job_type",
        target_id=job_type_id,
        details=f"Deleted job type {job_type_id}",
    )
    return {"message": "職種を削除しました"}


def upsert_job_type_benchmarks_with_audit(
    db: Session, viewer: models.User, job_type_id: int, data: schemas.JobTypeBenchmarksUpsertRequest
) -> List[schemas.JobTypeSkillResponse]:
    check_cms_manager_permission(viewer)
    bms = upsert_job_type_benchmarks(db, job_type_id, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPSERT_JOB_TYPE_BENCHMARKS",
        target_entity="job_type_skill",
        target_id=job_type_id,
        details=f"Updated {len(bms)} benchmarks for job type {job_type_id}",
    )
    return _build_job_type_benchmarks(db, bms)
