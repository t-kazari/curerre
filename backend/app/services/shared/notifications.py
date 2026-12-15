from typing import Optional
from sqlalchemy.orm import Session

from app import models


def create_notification(
    db: Session,
    user_id: int,
    notification_type: str,
    title: str,
    message: str,
    link_url: Optional[str] = None,
    sender_id: Optional[int] = None,
) -> Optional[models.UserNotification]:
    if sender_id is not None and sender_id == user_id:
        return None

    notif = models.UserNotification(
        user_id=user_id,
        sender_id=sender_id,
        notification_type=notification_type,
        title=title,
        message=message,
        link_url=link_url,
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return notif
