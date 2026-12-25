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
    quiz = relationship("LessonQuiz", back_populates="lesson", uselist=False, cascade="all, delete-orphan")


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
    question_type = Column(String(20), nullable=False, default="single", server_default="single")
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


class LessonQuiz(Base):
    __tablename__ = "lesson_quiz"

    id = Column(Integer, primary_key=True, index=True)
    lesson_id = Column(Integer, ForeignKey("lesson.id", ondelete="CASCADE"), nullable=False, unique=True)
    title = Column(String(150), nullable=False)
    passing_percentage = Column(Integer, nullable=False, default=80)
    is_required = Column(Boolean, nullable=False, default=True, server_default=true())

    lesson = relationship("Lesson", back_populates="quiz")
    questions = relationship("LessonQuizQuestion", back_populates="quiz", cascade="all, delete-orphan", order_by="LessonQuizQuestion.sort_order")
    attempts = relationship("UserLessonQuizAttempt", back_populates="quiz", cascade="all, delete-orphan")


class LessonQuizQuestion(Base):
    __tablename__ = "lesson_quiz_question"

    id = Column(Integer, primary_key=True, index=True)
    quiz_id = Column(Integer, ForeignKey("lesson_quiz.id", ondelete="CASCADE"), nullable=False)
    question_text = Column(Text, nullable=False)
    question_type = Column(String(20), nullable=False, default="single", server_default="single")
    explanation = Column(Text, nullable=True)
    sort_order = Column(Integer, default=0)

    quiz = relationship("LessonQuiz", back_populates="questions")
    choices = relationship("LessonQuizChoice", back_populates="question", cascade="all, delete-orphan", order_by="LessonQuizChoice.sort_order")


class LessonQuizChoice(Base):
    __tablename__ = "lesson_quiz_choice"

    id = Column(Integer, primary_key=True, index=True)
    question_id = Column(Integer, ForeignKey("lesson_quiz_question.id", ondelete="CASCADE"), nullable=False)
    choice_text = Column(Text, nullable=False)
    is_correct = Column(Boolean, default=False)
    sort_order = Column(Integer, default=0)

    question = relationship("LessonQuizQuestion", back_populates="choices")


class UserLessonQuizAttempt(Base):
    __tablename__ = "user_lesson_quiz_attempt"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    quiz_id = Column(Integer, ForeignKey("lesson_quiz.id", ondelete="CASCADE"), nullable=False, index=True)
    score_percentage = Column(Integer, nullable=False)
    is_passed = Column(Boolean, default=False)
    attempted_at = Column(DateTime, default=utc_now, nullable=False)

    user = relationship("User", back_populates="lesson_quiz_attempts")
    quiz = relationship("LessonQuiz", back_populates="attempts")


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
    attempted_at = Column(DateTime, default=utc_now, nullable=False)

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
    earned_at = Column(DateTime, default=utc_now, nullable=False)

    user = relationship("User", back_populates="earned_badges")
    badge = relationship("Badge", back_populates="user_badges")
