from sqlalchemy import (
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.core.database import Base
from app.core.time import utc_now


class UserGoal(Base):
    __tablename__ = "user_goal"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    period_label = Column(String(50), nullable=False, default="")
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String(30), nullable=False, default="skill")  # skill, career, project, other
    target_skill_id = Column(Integer, ForeignKey("skill.id", ondelete="SET NULL"), nullable=True)
    target_course_id = Column(Integer, ForeignKey("course.id", ondelete="SET NULL"), nullable=True)
    key_results = Column(Text, nullable=True)  # JSON配列 [{title, current, target, unit, done}]
    progress_pct = Column(Integer, nullable=False, default=0)  # 0..100
    status = Column(String(30), nullable=False, default="in_progress")  # not_started, in_progress, achieved, paused
    due_date = Column(Date, nullable=True)
    created_by_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", foreign_keys=[user_id])
    target_skill = relationship("Skill", foreign_keys=[target_skill_id])
    target_course = relationship("Course", foreign_keys=[target_course_id])
    created_by = relationship("User", foreign_keys=[created_by_id])


class OneOnOneLog(Base):
    __tablename__ = "one_on_one_log"

    id = Column(Integer, primary_key=True, index=True)
    member_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    supervisor_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True, index=True)
    meeting_date = Column(Date, nullable=False, index=True)
    agenda = Column(Text, nullable=True)
    summary = Column(Text, nullable=False)
    action_items = Column(Text, nullable=True)  # JSON配列 [{title, owner, due_date, done}]
    condition_score = Column(Integer, nullable=True)  # 1..5
    next_meeting_date = Column(Date, nullable=True)
    created_by_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)

    member = relationship("User", foreign_keys=[member_id])
    supervisor = relationship("User", foreign_keys=[supervisor_id])
    created_by = relationship("User", foreign_keys=[created_by_id])


class SkillEndorsementRequest(Base):
    __tablename__ = "skill_endorsement_request"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False, index=True)
    requested_level = Column(Integer, nullable=False)  # 1..5
    evidence_note = Column(Text, nullable=True)
    evidence_url = Column(String(500), nullable=True)
    assignment_id = Column(Integer, ForeignKey("project_assignment.id", ondelete="SET NULL"), nullable=True)
    status = Column(String(20), nullable=False, default="pending", index=True)  # pending, approved, rejected
    reviewer_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    review_comment = Column(Text, nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", foreign_keys=[user_id])
    skill = relationship("Skill", foreign_keys=[skill_id])
    assignment = relationship("ProjectAssignment", foreign_keys=[assignment_id])
    reviewer = relationship("User", foreign_keys=[reviewer_id])
