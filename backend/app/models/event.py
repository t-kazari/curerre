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



class StudyGroup(Base):
    __tablename__ = "study_group"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    description = Column(Text, nullable=False)
    category_id = Column(Integer, ForeignKey("skill_category.id", ondelete="SET NULL"), nullable=True)
    leader_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    icon_name = Column(String(50), default="users")
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    category = relationship("SkillCategory")
    leader = relationship("User", foreign_keys=[leader_id])
    members = relationship("StudyGroupMember", back_populates="group", cascade="all, delete-orphan")
    events = relationship("StudyEvent", back_populates="group")


class StudyGroupMember(Base):
    __tablename__ = "study_group_member"
    __table_args__ = (
        UniqueConstraint("group_id", "user_id", name="uq_study_group_member"),
    )

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("study_group.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(20), default="member", nullable=False)  # leader, member
    joined_at = Column(DateTime, default=utc_now, nullable=False)

    group = relationship("StudyGroup", back_populates="members")
    user = relationship("User", back_populates="study_group_memberships")


class StudyEvent(Base):
    __tablename__ = "study_event"

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("study_group.id", ondelete="SET NULL"), nullable=True, index=True)
    organizer_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(150), nullable=False)
    description = Column(Text, nullable=False)
    event_type = Column(String(50), default="study", nullable=False)  # study, workshop, lt, reading, exam
    start_time = Column(DateTime, nullable=False, index=True)
    end_time = Column(DateTime, nullable=False)
    location_type = Column(String(20), default="online", nullable=False)  # online, offline, hybrid
    location_url = Column(String(255), nullable=True)
    capacity = Column(Integer, nullable=True)  # None = 無制限
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="SET NULL"), nullable=True, index=True)
    status = Column(String(20), default="upcoming", nullable=False)  # upcoming, completed, canceled
    completed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    group = relationship("StudyGroup", back_populates="events")
    organizer = relationship("User", back_populates="organized_events")
    skill = relationship("Skill")
    participants = relationship("StudyEventParticipant", back_populates="event", cascade="all, delete-orphan")


class StudyEventParticipant(Base):
    __tablename__ = "study_event_participant"
    __table_args__ = (
        UniqueConstraint("event_id", "user_id", name="uq_study_event_participant"),
    )

    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("study_event.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(20), default="attending", nullable=False)  # attending, canceled
    registered_at = Column(DateTime, default=utc_now, nullable=False)

    event = relationship("StudyEvent", back_populates="participants")
    user = relationship("User", back_populates="event_participations")
