from typing import Optional
from sqlalchemy.orm import Session

from app import models, schemas
from app.services.shared.notifications import create_notification


def award_badge(db: Session, user_id: int, badge_id: int) -> Optional[schemas.BadgeResponse]:
    badge = db.query(models.Badge).filter(models.Badge.id == badge_id).first()
    if not badge:
        return None

    existing = (
        db.query(models.UserBadge)
        .filter(models.UserBadge.user_id == user_id, models.UserBadge.badge_id == badge_id)
        .first()
    )
    if existing:
        return schemas.BadgeResponse.model_validate(badge)

    new_ub = models.UserBadge(user_id=user_id, badge_id=badge_id)
    db.add(new_ub)
    db.commit()
    db.refresh(new_ub)

    create_notification(
        db,
        user_id=user_id,
        sender_id=None,
        notification_type="badge_earned",
        title="認定バッジを獲得しました",
        message=f"「{badge.name}」の認定バッジを獲得しました。おめでとうございます！",
        link_url="/",
    )

    return schemas.BadgeResponse.model_validate(badge)
