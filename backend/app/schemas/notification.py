from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class NotificationResponse(BaseModel):
    id: int
    user_id: int
    sender_id: Optional[int] = None
    sender_name: Optional[str] = None
    notification_type: str  # article_like, mentor_gratitude, badge_earned, course_published
    title: str
    message: str
    link_url: Optional[str] = None
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NotificationListResponse(BaseModel):
    notifications: List[NotificationResponse]
    unread_count: int
