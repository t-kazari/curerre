from app.core.database import Base
from app.core.time import utc_now
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    desc,
    func,
)
from sqlalchemy.orm import relationship

from app.core.database import Base



class UserNotification(Base):
    __tablename__ = "user_notification"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    sender_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    notification_type = Column(String(50), nullable=False)  # article_like, mentor_gratitude, badge_earned, course_published
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    link_url = Column(String(255), nullable=True)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    user = relationship("User", foreign_keys=[user_id], back_populates="notifications")
    sender = relationship("User", foreign_keys=[sender_id])


class UserBookmark(Base):
    __tablename__ = "user_bookmark"
    __table_args__ = (
        UniqueConstraint("user_id", "target_type", "target_id", name="uq_user_bookmark"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    target_type = Column(String(50), nullable=False)  # "article" or "snippet"
    target_id = Column(Integer, nullable=False, index=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    user = relationship("User", back_populates="bookmarks")
