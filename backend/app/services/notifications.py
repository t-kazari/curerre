from typing import Optional
from sqlalchemy.orm import Session, joinedload

from app import models, schemas
from app.services.shared.notifications import create_notification



def get_user_notifications(
    db: Session,
    user_id: int,
    limit: int = 30,
) -> schemas.NotificationListResponse:
    notifs = (
        db.query(models.UserNotification)
        .options(joinedload(models.UserNotification.sender))
        .filter(models.UserNotification.user_id == user_id)
        .order_by(models.UserNotification.created_at.desc())
        .limit(limit)
        .all()
    )

    unread_count = (
        db.query(models.UserNotification)
        .filter(
            models.UserNotification.user_id == user_id,
            models.UserNotification.is_read == False,
        )
        .count()
    )

    res_items = []
    for n in notifs:
        res_items.append(
            schemas.NotificationResponse(
                id=n.id,
                user_id=n.user_id,
                sender_id=n.sender_id,
                sender_name=n.sender.name if n.sender else None,
                notification_type=n.notification_type,
                title=n.title,
                message=n.message,
                link_url=n.link_url,
                is_read=n.is_read,
                created_at=n.created_at,
            )
        )

    return schemas.NotificationListResponse(
        notifications=res_items,
        unread_count=unread_count,
    )


def mark_notification_as_read(db: Session, notification_id: int, user_id: int) -> bool:
    notif = (
        db.query(models.UserNotification)
        .filter(
            models.UserNotification.id == notification_id,
            models.UserNotification.user_id == user_id,
        )
        .first()
    )
    if not notif:
        return False
    notif.is_read = True
    db.commit()
    return True


def mark_all_notifications_as_read(db: Session, user_id: int) -> int:
    rows = (
        db.query(models.UserNotification)
        .filter(
            models.UserNotification.user_id == user_id,
            models.UserNotification.is_read == False,
        )
        .update({"is_read": True})
    )
    db.commit()
    return rows
