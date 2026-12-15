from typing import List, Optional
from sqlalchemy.orm import Session

from app import models, schemas



def calculate_and_save_user_skill(db: Session, user_id: int, skill_id: int) -> models.UserSkill:
    # ユーザーがこのスキルでチェックしたアイテム群
    checked_items = (
        db.query(models.SkillItem)
        .join(models.UserSkillItem, models.UserSkillItem.skill_item_id == models.SkillItem.id)
        .filter(
            models.UserSkillItem.user_id == user_id,
            models.SkillItem.skill_id == skill_id,
        )
        .all()
    )
    total_point = sum(item.point for item in checked_items)

    # 閾値を取得
    thresholds = (
        db.query(models.SkillThreshold)
        .filter(models.SkillThreshold.skill_id == skill_id)
        .order_by(models.SkillThreshold.level.asc())
        .all()
    )

    level = 1
    if thresholds:
        for th in thresholds:
            if th.min_point <= total_point:
                level = th.level
    else:
        # デフォルトフォールバック
        if total_point >= 101:
            level = 5
        elif total_point >= 61:
            level = 4
        elif total_point >= 31:
            level = 3
        elif total_point >= 11:
            level = 2
        else:
            level = 1

    user_skill = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == user_id, models.UserSkill.skill_id == skill_id)
        .first()
    )

    prev_level = user_skill.level if user_skill else 1
    prev_point = user_skill.total_point if user_skill else 0

    if not user_skill:
        user_skill = models.UserSkill(
            user_id=user_id,
            skill_id=skill_id,
            total_point=total_point,
            level=level,
        )
        db.add(user_skill)
    else:
        user_skill.total_point = total_point
        user_skill.level = level

    # スキルレベルまたはポイントに変動があった場合、履歴テーブルに追記
    if prev_level != level or prev_point != total_point:
        history = models.UserSkillHistory(
            user_id=user_id,
            skill_id=skill_id,
            previous_level=prev_level,
            new_level=level,
            previous_point=prev_point,
            new_point=total_point,
        )
        db.add(history)

    db.commit()
    db.refresh(user_skill)
    return user_skill


def apply_skill_linkage(db: Session, user_id: int, skill_item_id: int) -> Optional[schemas.SkillLevelChangeReport]:
    skill_item = db.query(models.SkillItem).filter(models.SkillItem.id == skill_item_id).first()
    if not skill_item:
        return None

    existing = (
        db.query(models.UserSkillItem)
        .filter(models.UserSkillItem.user_id == user_id, models.UserSkillItem.skill_item_id == skill_item_id)
        .first()
    )
    if existing:
        return None

    # スキルレベル再計算前の値を取得
    curr_skill = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == user_id, models.UserSkill.skill_id == skill_item.skill_id)
        .first()
    )
    prev_level = curr_skill.level if curr_skill else 1
    prev_point = curr_skill.total_point if curr_skill else 0

    new_user_item = models.UserSkillItem(user_id=user_id, skill_item_id=skill_item_id)
    db.add(new_user_item)
    db.flush()

    updated_skill = calculate_and_save_user_skill(db, user_id, skill_item.skill_id)

    skill_model = db.query(models.Skill).filter(models.Skill.id == skill_item.skill_id).first()
    skill_name = skill_model.name if skill_model else "スキル"

    return schemas.SkillLevelChangeReport(
        skill_id=skill_item.skill_id,
        skill_name=skill_name,
        previous_level=prev_level,
        new_level=updated_skill.level,
        previous_point=prev_point,
        new_point=updated_skill.total_point,
        unlocked_item_title=skill_item.title,
    )


def _recalculate_user_skill_no_commit(db: Session, user_id: int, skill_id: int) -> models.UserSkill:
    """トランザクション内でコミットせずにスキル合計点・レベル・変動履歴を再計算"""
    checked_items = (
        db.query(models.SkillItem)
        .join(models.UserSkillItem, models.UserSkillItem.skill_item_id == models.SkillItem.id)
        .filter(
            models.UserSkillItem.user_id == user_id,
            models.SkillItem.skill_id == skill_id,
        )
        .all()
    )
    total_point = sum(item.point for item in checked_items)

    thresholds = (
        db.query(models.SkillThreshold)
        .filter(models.SkillThreshold.skill_id == skill_id)
        .order_by(models.SkillThreshold.level.asc())
        .all()
    )

    level = 1
    if thresholds:
        for th in thresholds:
            if th.min_point <= total_point:
                level = th.level
    else:
        if total_point >= 101:
            level = 5
        elif total_point >= 61:
            level = 4
        elif total_point >= 31:
            level = 3
        elif total_point >= 11:
            level = 2
        else:
            level = 1

    user_skill = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == user_id, models.UserSkill.skill_id == skill_id)
        .first()
    )

    prev_level = user_skill.level if user_skill else 1
    prev_point = user_skill.total_point if user_skill else 0

    if not user_skill:
        user_skill = models.UserSkill(
            user_id=user_id,
            skill_id=skill_id,
            total_point=total_point,
            level=level,
        )
        db.add(user_skill)
    else:
        user_skill.total_point = total_point
        user_skill.level = level

    if prev_level != level or prev_point != total_point:
        db.add(
            models.UserSkillHistory(
                user_id=user_id,
                skill_id=skill_id,
                previous_level=prev_level,
                new_level=level,
                previous_point=prev_point,
                new_point=total_point,
            )
        )

    db.flush()
    return user_skill


def get_skill_categories(db: Session) -> List[models.SkillCategory]:
    return db.query(models.SkillCategory).order_by(models.SkillCategory.sort_order.asc()).all()


def get_skills(db: Session) -> List[models.Skill]:
    return db.query(models.Skill).all()


def get_job_types(db: Session) -> List[schemas.JobTypeResponse]:
    job_types = db.query(models.JobType).all()
    skill_dict = {s.id: s.name for s in db.query(models.Skill).all()}
    response = []
    for jt in job_types:
        benchmarks = [
            schemas.JobTypeSkillResponse(
                id=bm.id,
                job_type_id=bm.job_type_id,
                skill_id=bm.skill_id,
                target_level=bm.target_level,
                skill_name=skill_dict.get(bm.skill_id, ""),
            )
            for bm in jt.benchmarks
        ]
        response.append(
            schemas.JobTypeResponse(
                id=jt.id,
                name=jt.name,
                description=jt.description,
                benchmarks=benchmarks,
            )
        )
    return response


def get_certifications(db: Session) -> List[models.Certification]:
    return db.query(models.Certification).all()
