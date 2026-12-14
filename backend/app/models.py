from datetime import datetime
from sqlalchemy import (
    Column,
    Integer,
    Float,
    String,
    Boolean,
    ForeignKey,
    Date,
    DateTime,
    Text,
    UniqueConstraint,
    func,
    desc,
)
from sqlalchemy.orm import relationship
from .database import Base


class User(Base):
    # PostgreSQL予約語との衝突を避けるため app_user に変更
    __tablename__ = "app_user"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(120), unique=True, index=True, nullable=False)
    role = Column(String(50), nullable=False, default="general")  # general, creator, manager, admin
    department = Column(String(100), nullable=True)
    target_job_type_id = Column(Integer, ForeignKey("job_type.id"), nullable=True)
    target_career_notes = Column(Text, nullable=True)
    is_mentor = Column(Boolean, default=False)
    teams_id = Column(String(120), nullable=True)
    hashed_password = Column(String(255), nullable=True)
    onboarding_status = Column(String(30), nullable=False, default="not_started", server_default="not_started")
    onboarding_completed_at = Column(DateTime, nullable=True)
    login_count = Column(Integer, nullable=False, default=0, server_default="0")
    last_login_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    target_job_type = relationship("JobType", back_populates="users")
    user_skills = relationship("UserSkill", back_populates="user", cascade="all, delete-orphan")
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
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    subordinate = relationship("User", foreign_keys=[subordinate_id], back_populates="supervisors")
    supervisor = relationship("User", foreign_keys=[supervisor_id], back_populates="subordinates")


class JobType(Base):
    __tablename__ = "job_type"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False, unique=True)
    description = Column(Text, nullable=True)

    users = relationship("User", back_populates="target_job_type")
    benchmarks = relationship("JobTypeSkill", back_populates="job_type", cascade="all, delete-orphan")


class JobTypeSkill(Base):
    __tablename__ = "job_type_skill"
    __table_args__ = (
        UniqueConstraint("job_type_id", "skill_id", name="uq_job_type_skill"),
    )

    id = Column(Integer, primary_key=True, index=True)
    job_type_id = Column(Integer, ForeignKey("job_type.id", ondelete="CASCADE"), nullable=False)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False)
    target_level = Column(Integer, nullable=False, default=3)  # 1-5

    job_type = relationship("JobType", back_populates="benchmarks")
    skill = relationship("Skill", back_populates="job_benchmarks")


class SkillCategory(Base):
    __tablename__ = "skill_category"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False, unique=True)
    sort_order = Column(Integer, default=0)

    skills = relationship("Skill", back_populates="category", cascade="all, delete-orphan")


class Skill(Base):
    __tablename__ = "skill"

    id = Column(Integer, primary_key=True, index=True)
    category_id = Column(Integer, ForeignKey("skill_category.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)

    category = relationship("SkillCategory", back_populates="skills")
    items = relationship("SkillItem", back_populates="skill", cascade="all, delete-orphan")
    thresholds = relationship("SkillThreshold", back_populates="skill", cascade="all, delete-orphan")
    user_skills = relationship("UserSkill", back_populates="skill", cascade="all, delete-orphan")
    job_benchmarks = relationship("JobTypeSkill", back_populates="skill", cascade="all, delete-orphan")
    articles = relationship("Article", back_populates="skill")
    code_snippets = relationship("CodeSnippet", back_populates="skill")


class SkillItem(Base):
    __tablename__ = "skill_item"

    id = Column(Integer, primary_key=True, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    point = Column(Integer, nullable=False, default=1)

    skill = relationship("Skill", back_populates="items")
    user_skill_items = relationship("UserSkillItem", back_populates="skill_item", cascade="all, delete-orphan")


class SkillThreshold(Base):
    __tablename__ = "skill_threshold"
    __table_args__ = (
        UniqueConstraint("skill_id", "level", name="uq_skill_threshold_level"),
    )

    id = Column(Integer, primary_key=True, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False)
    level = Column(Integer, nullable=False)  # 1 to 5
    min_point = Column(Integer, nullable=False)
    max_point = Column(Integer, nullable=False)

    skill = relationship("Skill", back_populates="thresholds")


class UserSkillItem(Base):
    __tablename__ = "user_skill_item"
    __table_args__ = (
        UniqueConstraint("user_id", "skill_item_id", name="uq_user_skill_item"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    skill_item_id = Column(Integer, ForeignKey("skill_item.id", ondelete="CASCADE"), nullable=False)

    user = relationship("User", back_populates="user_skill_items")
    skill_item = relationship("SkillItem", back_populates="user_skill_items")


class UserSkill(Base):
    __tablename__ = "user_skill"
    __table_args__ = (
        UniqueConstraint("user_id", "skill_id", name="uq_user_skill"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False)
    total_point = Column(Integer, nullable=False, default=0)
    level = Column(Integer, nullable=False, default=1)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="user_skills")
    skill = relationship("Skill", back_populates="user_skills")


class Certification(Base):
    __tablename__ = "certification"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False, unique=True)
    issuer = Column(String(150), nullable=True)

    user_certifications = relationship("UserCertification", back_populates="certification", cascade="all, delete-orphan")


class UserCertification(Base):
    __tablename__ = "user_certification"
    __table_args__ = (
        UniqueConstraint("user_id", "certification_id", name="uq_user_certification"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    certification_id = Column(Integer, ForeignKey("certification.id", ondelete="CASCADE"), nullable=False)
    acquired_date = Column(Date, nullable=True)

    user = relationship("User", back_populates="user_certifications")
    certification = relationship("Certification", back_populates="user_certifications")


# --- 新設: スキル変動履歴テーブル ---
class UserSkillHistory(Base):
    __tablename__ = "user_skill_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False, index=True)
    previous_level = Column(Integer, nullable=False)
    new_level = Column(Integer, nullable=False)
    previous_point = Column(Integer, nullable=False)
    new_point = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


# --- 新設: 監査ログテーブル ---
class AuditLog(Base):
    __tablename__ = "audit_log"

    id = Column(Integer, primary_key=True, index=True)
    operator_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    action = Column(String(100), nullable=False)  # ASSIGN_SUPERVISOR, UPDATE_PROFILE, etc.
    target_entity = Column(String(50), nullable=False)  # user, skill, supervisor
    target_id = Column(Integer, nullable=True)
    details = Column(Text, nullable=True)  # JSONや補足説明
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


# --- 新設: メンター感謝バッジ（ピアボーナス）テーブル ---
class MentorGratitude(Base):
    __tablename__ = "mentor_gratitude"

    id = Column(Integer, primary_key=True, index=True)
    sender_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    mentor_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    badge_type = Column(String(50), nullable=False)  # helpful, expert, kind, inspiring
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    sender = relationship("User", foreign_keys=[sender_id], back_populates="sent_gratitudes")
    mentor = relationship("User", foreign_keys=[mentor_id], back_populates="received_gratitudes")


# ==========================================
# Phase 2: LMS 学習機能 モデル群
# テーブル物理名: 全て小文字英単語（スネークケース）
# ==========================================

class LearningTrack(Base):
    __tablename__ = "learning_track"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    icon_name = Column(String(50), default="code")  # code, cloud, server, layout, database
    target_job_type_id = Column(Integer, ForeignKey("job_type.id", ondelete="SET NULL"), nullable=True)
    sort_order = Column(Integer, default=0)
    is_published = Column(Boolean, default=True)

    target_job_type = relationship("JobType")
    track_courses = relationship("LearningTrackCourse", back_populates="track", cascade="all, delete-orphan", order_by="LearningTrackCourse.sort_order")


class LearningTrackCourse(Base):
    __tablename__ = "learning_track_course"
    __table_args__ = (
        UniqueConstraint("track_id", "course_id", name="uq_learning_track_course"),
    )

    id = Column(Integer, primary_key=True, index=True)
    track_id = Column(Integer, ForeignKey("learning_track.id", ondelete="CASCADE"), nullable=False)
    course_id = Column(Integer, ForeignKey("course.id", ondelete="CASCADE"), nullable=False)
    sort_order = Column(Integer, default=0)

    track = relationship("LearningTrack", back_populates="track_courses")
    course = relationship("Course", back_populates="track_associations")


class Course(Base):
    __tablename__ = "course"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="SET NULL"), nullable=True)
    difficulty_level = Column(String(50), default="intermediate")  # beginner, intermediate, advanced
    estimated_minutes = Column(Integer, default=30)
    sort_order = Column(Integer, default=0)
    is_published = Column(Boolean, default=True)
    is_archived = Column(Boolean, default=False)
    author_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    linked_skill_item_id = Column(Integer, ForeignKey("skill_item.id", ondelete="SET NULL"), nullable=True)

    author = relationship("User", foreign_keys=[author_id])
    skill = relationship("Skill")
    linked_skill_item = relationship("SkillItem", foreign_keys=[linked_skill_item_id])
    track_associations = relationship("LearningTrackCourse", back_populates="course", cascade="all, delete-orphan")
    lessons = relationship("Lesson", back_populates="course", cascade="all, delete-orphan", order_by="Lesson.sort_order")
    quiz = relationship("CourseQuiz", back_populates="course", uselist=False, cascade="all, delete-orphan")
    badge = relationship("Badge", back_populates="course", uselist=False, cascade="all, delete-orphan")
    user_progresses = relationship("UserCourseProgress", back_populates="course", cascade="all, delete-orphan")


class Lesson(Base):
    __tablename__ = "lesson"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("course.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(150), nullable=False)
    sort_order = Column(Integer, default=0)
    content_type = Column(String(50), default="markdown")  # markdown, video, slide
    content_body = Column(Text, nullable=True)
    media_url = Column(String(255), nullable=True)
    is_published = Column(Boolean, default=True)
    linked_skill_item_id = Column(Integer, ForeignKey("skill_item.id", ondelete="SET NULL"), nullable=True)

    course = relationship("Course", back_populates="lessons")
    linked_skill_item = relationship("SkillItem", foreign_keys=[linked_skill_item_id])
    user_progresses = relationship("UserLessonProgress", back_populates="lesson", cascade="all, delete-orphan")


class CourseQuiz(Base):
    __tablename__ = "course_quiz"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("course.id", ondelete="CASCADE"), nullable=False, unique=True)
    title = Column(String(150), nullable=False)
    passing_percentage = Column(Integer, default=80)

    course = relationship("Course", back_populates="quiz")
    questions = relationship("QuizQuestion", back_populates="quiz", cascade="all, delete-orphan", order_by="QuizQuestion.sort_order")
    attempts = relationship("UserQuizAttempt", back_populates="quiz", cascade="all, delete-orphan")


class QuizQuestion(Base):
    __tablename__ = "quiz_question"

    id = Column(Integer, primary_key=True, index=True)
    quiz_id = Column(Integer, ForeignKey("course_quiz.id", ondelete="CASCADE"), nullable=False)
    question_text = Column(Text, nullable=False)
    explanation = Column(Text, nullable=True)
    sort_order = Column(Integer, default=0)

    quiz = relationship("CourseQuiz", back_populates="questions")
    choices = relationship("QuizChoice", back_populates="question", cascade="all, delete-orphan", order_by="QuizChoice.sort_order")


class QuizChoice(Base):
    __tablename__ = "quiz_choice"

    id = Column(Integer, primary_key=True, index=True)
    question_id = Column(Integer, ForeignKey("quiz_question.id", ondelete="CASCADE"), nullable=False)
    choice_text = Column(Text, nullable=False)
    is_correct = Column(Boolean, default=False)
    sort_order = Column(Integer, default=0)

    question = relationship("QuizQuestion", back_populates="choices")


class UserLessonProgress(Base):
    __tablename__ = "user_lesson_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "lesson_id", name="uq_user_lesson_progress"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    lesson_id = Column(Integer, ForeignKey("lesson.id", ondelete="CASCADE"), nullable=False, index=True)
    is_completed = Column(Boolean, default=False)
    completed_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="lesson_progresses")
    lesson = relationship("Lesson", back_populates="user_progresses")


class UserCourseProgress(Base):
    __tablename__ = "user_course_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "course_id", name="uq_user_course_progress"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("course.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(50), default="enrolled")  # enrolled, completed
    completed_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="course_progresses")
    course = relationship("Course", back_populates="user_progresses")


class UserQuizAttempt(Base):
    __tablename__ = "user_quiz_attempt"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    quiz_id = Column(Integer, ForeignKey("course_quiz.id", ondelete="CASCADE"), nullable=False, index=True)
    score_percentage = Column(Integer, nullable=False)
    is_passed = Column(Boolean, default=False)
    attempted_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="quiz_attempts")
    quiz = relationship("CourseQuiz", back_populates="attempts")


class Badge(Base):
    __tablename__ = "badge"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("course.id", ondelete="SET NULL"), nullable=True, unique=True)
    name = Column(String(100), nullable=False)
    badge_tier = Column(String(50), default="bronze")  # bronze, silver, gold
    icon_type = Column(String(50), default="award")  # code, server, zap, shield, award
    description = Column(Text, nullable=True)

    course = relationship("Course", back_populates="badge")
    user_badges = relationship("UserBadge", back_populates="badge", cascade="all, delete-orphan")


class UserBadge(Base):
    __tablename__ = "user_badge"
    __table_args__ = (
        UniqueConstraint("user_id", "badge_id", name="uq_user_badge"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    badge_id = Column(Integer, ForeignKey("badge.id", ondelete="CASCADE"), nullable=False, index=True)
    earned_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="earned_badges")
    badge = relationship("Badge", back_populates="user_badges")


# ==========================================
# Phase 4: ナレッジプラットフォーム（技術記事 ＆ プログラムストレージ）
# ==========================================

class Article(Base):
    __tablename__ = "article"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    content = Column(Text, nullable=False)
    author_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="SET NULL"), nullable=True, index=True)
    is_published = Column(Boolean, default=True, nullable=False)
    tags = Column(String(255), nullable=True, default="")
    likes_count = Column(Integer, default=0, nullable=False)
    views_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    author = relationship("User", back_populates="articles")
    skill = relationship("Skill", back_populates="articles")
    likes = relationship("ArticleLike", back_populates="article", cascade="all, delete-orphan")


class ArticleLike(Base):
    __tablename__ = "article_like"
    __table_args__ = (
        UniqueConstraint("article_id", "user_id", name="uq_article_like"),
    )

    id = Column(Integer, primary_key=True, index=True)
    article_id = Column(Integer, ForeignKey("article.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    article = relationship("Article", back_populates="likes")
    user = relationship("User", back_populates="article_likes")


class CodeSnippet(Base):
    __tablename__ = "code_snippet"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    filename = Column(String(100), nullable=False)
    language = Column(String(50), nullable=False, default="typescript")
    code_content = Column(Text, nullable=False)
    author_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="SET NULL"), nullable=True, index=True)
    is_public = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    author = relationship("User", back_populates="code_snippets")
    skill = relationship("Skill", back_populates="code_snippets")


# ==========================================
# Phase 7: 社内通知・アクティビティベル機能
# テーブル物理名: user_notification (小文字英単語スネークケース厳守)
# ==========================================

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
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", foreign_keys=[user_id], back_populates="notifications")
    sender = relationship("User", foreign_keys=[sender_id])


# ==========================================
# Phase 8: ブックマーク（お気に入り）機能
# テーブル物理名: user_bookmark (小文字英単語スネークケース厳守)
# ==========================================

class UserBookmark(Base):
    __tablename__ = "user_bookmark"
    __table_args__ = (
        UniqueConstraint("user_id", "target_type", "target_id", name="uq_user_bookmark"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    target_type = Column(String(50), nullable=False)  # "article" or "snippet"
    target_id = Column(Integer, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="bookmarks")


# ==========================================
# Step 2: イベントカレンダー ＆ 勉強会チーム機能
# ==========================================

class StudyGroup(Base):
    __tablename__ = "study_group"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    description = Column(Text, nullable=False)
    category_id = Column(Integer, ForeignKey("skill_category.id", ondelete="SET NULL"), nullable=True)
    leader_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    icon_name = Column(String(50), default="users")
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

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
    joined_at = Column(DateTime, default=datetime.utcnow, nullable=False)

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
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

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
    registered_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    event = relationship("StudyEvent", back_populates="participants")
    user = relationship("User", back_populates="event_participations")


# ==========================================
# Phase 13: 業務経歴書（現場アサイン提出用）モデル群
# テーブル物理名: 全て小文字英単語スネークケース厳守
# ==========================================

class UserCareerProfile(Base):
    __tablename__ = "user_career_profile"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    company_name = Column(String(150), nullable=True)
    full_name = Column(String(100), nullable=True)
    full_name_kana = Column(String(100), nullable=True)
    initial = Column(String(20), nullable=True)
    employee_code = Column(String(50), nullable=True)
    gender = Column(String(30), nullable=True)
    birth_date = Column(Date, nullable=True)
    address_prefecture = Column(String(20), nullable=True)
    address_detail = Column(String(255), nullable=True)
    nearest_station = Column(String(100), nullable=True)
    education = Column(String(255), nullable=True)
    career_start_ym = Column(String(7), nullable=True)  # YYYY-MM
    self_pr = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="career_profile")


class UserCareerSkill(Base):
    __tablename__ = "user_career_skill"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="SET NULL"), nullable=True, index=True)
    skill_name = Column(String(100), nullable=False)
    category_name = Column(String(100), nullable=True)
    experience_years = Column(Float, nullable=False, default=0.0)
    note = Column(String(255), nullable=True)
    is_visible = Column(Boolean, nullable=False, default=True)
    sort_order = Column(Integer, nullable=False, default=0)

    user = relationship("User", back_populates="career_skills")
    skill = relationship("Skill")


class UserProjectHistory(Base):
    __tablename__ = "user_project_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    sort_order = Column(Integer, nullable=False, default=0)
    start_ym = Column(String(7), nullable=False)  # YYYY-MM
    end_ym = Column(String(7), nullable=True)  # YYYY-MM (NULL = 現在)
    industry = Column(String(100), nullable=True)
    project_title = Column(String(150), nullable=True)
    project_summary = Column(Text, nullable=False)
    environment = Column(Text, nullable=True)
    languages_tools = Column(Text, nullable=True)
    role_name = Column(String(100), nullable=True)
    team_size = Column(String(50), nullable=True)
    phases = Column(String(255), nullable=True)  # JSON配列文字列またはカンマ区切り
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="project_histories")


# ==========================================
# Phase 14: AIエージェント連携 (MCP / PAT) モデル
# テーブル物理名: user_api_token (小文字英単語スネークケース厳守)
# ==========================================

class UserApiToken(Base):
    __tablename__ = "user_api_token"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    token_prefix = Column(String(24), nullable=False)
    token_hash = Column(String(64), nullable=False, unique=True, index=True)
    expires_at = Column(DateTime, nullable=True)
    last_used_at = Column(DateTime, nullable=True)
    revoked_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="api_tokens")


# ==========================================
# Phase 15: 現場・参画プロジェクト管理モデル群
# テーブル物理名: client_account / project / project_skill / project_assignment (小文字英単語スネークケース厳守)
# ==========================================

class ClientAccount(Base):
    __tablename__ = "client_account"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), unique=True, nullable=False)
    importance = Column(String(10), nullable=False, default="B")  # S, A, B, C
    industry = Column(String(100), nullable=True)
    is_inhouse = Column(Boolean, nullable=False, default=False)
    sales_owner_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    location = Column(String(150), nullable=True)
    website_url = Column(String(255), nullable=True)
    description = Column(Text, nullable=True)
    internal_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    sales_owner = relationship("User", foreign_keys=[sales_owner_id])
    projects = relationship("Project", back_populates="account", cascade="all, delete-orphan")


class Project(Base):
    __tablename__ = "project"

    id = Column(Integer, primary_key=True, index=True)
    account_id = Column(Integer, ForeignKey("client_account.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(150), nullable=False)
    client_name = Column(String(150), nullable=True)  # account.name と同期（DB互換維持）
    industry = Column(String(100), nullable=True)
    importance = Column(String(10), nullable=False, default="B")  # S, A, B, C
    status = Column(String(20), nullable=False, default="active")  # planned, active, on_hold, completed
    contract_type = Column(String(30), nullable=False, default="ses")  # ses, dispatch, contract, inhouse, other
    work_style = Column(String(20), nullable=False, default="hybrid")  # onsite, remote, hybrid, inhouse
    location = Column(String(150), nullable=True)
    start_date = Column(Date, nullable=True)
    end_date = Column(Date, nullable=True)
    contract_amount = Column(Integer, nullable=True)  # 案件全体の受注額/予算 (円)
    sales_owner_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    manager_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    custom_technologies = Column(Text, nullable=True)  # JSON配列文字列
    environment = Column(Text, nullable=True)
    description = Column(Text, nullable=True)
    internal_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    account = relationship("ClientAccount", back_populates="projects")
    sales_owner = relationship("User", foreign_keys=[sales_owner_id])
    manager = relationship("User", foreign_keys=[manager_id])
    project_skills = relationship("ProjectSkill", back_populates="project", cascade="all, delete-orphan")
    assignments = relationship(
        "ProjectAssignment",
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="desc(ProjectAssignment.start_date)",
    )


class ProjectSkill(Base):
    __tablename__ = "project_skill"
    __table_args__ = (
        UniqueConstraint("project_id", "skill_id", name="uq_project_skill"),
    )

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("project.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False, index=True)

    project = relationship("Project", back_populates="project_skills")
    skill = relationship("Skill")


class ProjectAssignment(Base):
    __tablename__ = "project_assignment"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("project.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="active")  # planned, active, ended
    allocation_percentage = Column(Integer, nullable=False, default=100)
    role_name = Column(String(100), nullable=True)
    phases = Column(String(255), nullable=True)  # JSON配列文字列
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=True)
    billing_unit_price = Column(Integer, nullable=True)  # 月額請求単価 (円)
    cost_unit_price = Column(Integer, nullable=True)  # 月額想定原価 (円)
    work_memo = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    project = relationship("Project", back_populates="assignments")
    user = relationship("User", back_populates="project_assignments")


