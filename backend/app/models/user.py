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
    true,
)
from sqlalchemy.orm import relationship

from app.core.database import Base



class User(Base):
    # PostgreSQL予約語との衝突を避けるため app_user に変更
    __tablename__ = "app_user"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    name_kana = Column(String(120), nullable=True, index=True)
    email = Column(String(120), unique=True, index=True, nullable=False)
    role = Column(String(50), nullable=False, default="general")  # general, creator, manager, admin
    department = Column(String(100), nullable=True)
    target_job_type_id = Column(Integer, ForeignKey("job_type.id"), nullable=True)
    target_career_notes = Column(Text, nullable=True)
    is_mentor = Column(Boolean, default=False)
    is_active = Column(Boolean, nullable=False, default=True, server_default=true())
    deactivated_at = Column(DateTime, nullable=True)
    teams_id = Column(String(120), nullable=True)
    hashed_password = Column(String(255), nullable=True)
    onboarding_status = Column(String(30), nullable=False, default="not_started", server_default="not_started")
    onboarding_completed_at = Column(DateTime, nullable=True)
    login_count = Column(Integer, nullable=False, default=0, server_default="0")
    last_login_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    target_job_type = relationship("JobType", back_populates="users")
    user_skills = relationship("UserSkill", foreign_keys="UserSkill.user_id", back_populates="user", cascade="all, delete-orphan")
    user_skill_items = relationship("UserSkillItem", back_populates="user", cascade="all, delete-orphan")
    user_certifications = relationship("UserCertification", back_populates="user", cascade="all, delete-orphan")

    # 上司・部下リレーション (N:N)
    supervisors = relationship(
        "UserSupervisor",
        foreign_keys="UserSupervisor.subordinate_id",
        back_populates="subordinate",
        cascade="all, delete-orphan",
    )
    subordinates = relationship(
        "UserSupervisor",
        foreign_keys="UserSupervisor.supervisor_id",
        back_populates="supervisor",
        cascade="all, delete-orphan",
    )

    # ピアボーナス・感謝バッジ
    received_gratitudes = relationship(
        "MentorGratitude",
        foreign_keys="MentorGratitude.mentor_id",
        back_populates="mentor",
        cascade="all, delete-orphan",
    )
    sent_gratitudes = relationship(
        "MentorGratitude",
        foreign_keys="MentorGratitude.sender_id",
        back_populates="sender",
        cascade="all, delete-orphan",
    )

    # LMS学習機能リレーション
    lesson_progresses = relationship("UserLessonProgress", back_populates="user", cascade="all, delete-orphan")
    course_progresses = relationship("UserCourseProgress", back_populates="user", cascade="all, delete-orphan")
    quiz_attempts = relationship("UserQuizAttempt", back_populates="user", cascade="all, delete-orphan")
    lesson_quiz_attempts = relationship("UserLessonQuizAttempt", back_populates="user", cascade="all, delete-orphan")
    earned_badges = relationship("UserBadge", back_populates="user", cascade="all, delete-orphan")

    # ナレッジプラットフォームリレーション
    articles = relationship("Article", back_populates="author", cascade="all, delete-orphan")
    code_snippets = relationship("CodeSnippet", back_populates="author", cascade="all, delete-orphan")
    article_likes = relationship("ArticleLike", back_populates="user", cascade="all, delete-orphan")

    # 通知リレーション
    notifications = relationship(
        "UserNotification",
        foreign_keys="UserNotification.user_id",
        back_populates="user",
        cascade="all, delete-orphan",
        order_by="desc(UserNotification.created_at)",
    )

    # ブックマークリレーション
    bookmarks = relationship(
        "UserBookmark",
        back_populates="user",
        cascade="all, delete-orphan",
        order_by="desc(UserBookmark.created_at)",
    )

    # イベント・勉強会リレーション
    study_group_memberships = relationship("StudyGroupMember", back_populates="user", cascade="all, delete-orphan")
    organized_events = relationship("StudyEvent", back_populates="organizer", cascade="all, delete-orphan")
    event_participations = relationship("StudyEventParticipant", back_populates="user", cascade="all, delete-orphan")

    # 業務経歴書リレーション
    career_profile = relationship("UserCareerProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    career_skills = relationship(
        "UserCareerSkill",
        back_populates="user",
        cascade="all, delete-orphan",
        order_by="UserCareerSkill.sort_order",
    )
    project_histories = relationship(
        "UserProjectHistory",
        back_populates="user",
        cascade="all, delete-orphan",
        order_by="UserProjectHistory.sort_order",
    )

    # MCP 個人APIトークン (PAT) リレーション
    api_tokens = relationship(
        "UserApiToken",
        back_populates="user",
        cascade="all, delete-orphan",
        order_by="desc(UserApiToken.created_at)",
    )

    # 現場・参画プロジェクトリレーション
    project_assignments = relationship(
        "ProjectAssignment",
        back_populates="user",
        cascade="all, delete-orphan",
        order_by="desc(ProjectAssignment.start_date)",
    )


class UserSupervisor(Base):
    __tablename__ = "user_supervisor"
    __table_args__ = (
        UniqueConstraint("subordinate_id", "supervisor_id", name="uq_subordinate_supervisor"),
    )

    id = Column(Integer, primary_key=True, index=True)
    subordinate_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    supervisor_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    subordinate = relationship("User", foreign_keys=[subordinate_id], back_populates="supervisors")
    supervisor = relationship("User", foreign_keys=[supervisor_id], back_populates="subordinates")


class AuditLog(Base):
    __tablename__ = "audit_log"

    id = Column(Integer, primary_key=True, index=True)
    operator_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    action = Column(String(100), nullable=False)  # ASSIGN_SUPERVISOR, UPDATE_PROFILE, etc.
    target_entity = Column(String(50), nullable=False)  # user, skill, supervisor
    target_id = Column(Integer, nullable=True)
    details = Column(Text, nullable=True)  # JSONや補足説明
    created_at = Column(DateTime, default=utc_now, nullable=False)


class MentorGratitude(Base):
    __tablename__ = "mentor_gratitude"

    id = Column(Integer, primary_key=True, index=True)
    sender_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    mentor_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    badge_type = Column(String(50), nullable=False)  # helpful, expert, kind, inspiring
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    sender = relationship("User", foreign_keys=[sender_id], back_populates="sent_gratitudes")
    mentor = relationship("User", foreign_keys=[mentor_id], back_populates="received_gratitudes")
