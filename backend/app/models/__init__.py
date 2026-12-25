"""SQLAlchemy ORM モデル群（全53テーブル・固定順ロード＆後方互換 re-export）"""

from app.models.user import (
    User,
    UserSupervisor,
    AuditLog,
    MentorGratitude,
)
from app.models.skill import (
    JobType,
    JobTypeSkill,
    SkillCategory,
    Skill,
    SkillItem,
    SkillThreshold,
    UserSkillItem,
    UserSkill,
    Certification,
    UserCertification,
    UserSkillHistory,
)
from app.models.lms import (
    LearningTrack,
    LearningTrackCourse,
    Course,
    Lesson,
    CourseQuiz,
    QuizQuestion,
    QuizChoice,
    LessonQuiz,
    LessonQuizQuestion,
    LessonQuizChoice,
    UserLessonQuizAttempt,
    UserLessonProgress,
    UserCourseProgress,
    UserQuizAttempt,
    Badge,
    UserBadge,
)
from app.models.knowledge import (
    Article,
    ArticleLike,
    CodeSnippet,
)
from app.models.engagement import (
    UserNotification,
    UserBookmark,
)
from app.models.event import (
    StudyGroup,
    StudyGroupMember,
    StudyEvent,
    StudyEventParticipant,
)
from app.models.career import (
    UserCareerProfile,
    UserCareerSkill,
    UserProjectHistory,
)
from app.models.mcp import (
    UserApiToken,
)
from app.models.project import (
    ClientAccount,
    Project,
    ProjectSkill,
    ProjectAssignment,
)
from app.models.growth import (
    UserGoal,
    OneOnOneLog,
    SkillEndorsementRequest,
)
from app.models.master import (
    Department,
    MasterOption,
)

__all__ = [
    "User",
    "UserSupervisor",
    "AuditLog",
    "MentorGratitude",
    "JobType",
    "JobTypeSkill",
    "SkillCategory",
    "Skill",
    "SkillItem",
    "SkillThreshold",
    "UserSkillItem",
    "UserSkill",
    "Certification",
    "UserCertification",
    "UserSkillHistory",
    "LearningTrack",
    "LearningTrackCourse",
    "Course",
    "Lesson",
    "CourseQuiz",
    "QuizQuestion",
    "QuizChoice",
    "LessonQuiz",
    "LessonQuizQuestion",
    "LessonQuizChoice",
    "UserLessonQuizAttempt",
    "UserLessonProgress",
    "UserCourseProgress",
    "UserQuizAttempt",
    "Badge",
    "UserBadge",
    "Article",
    "ArticleLike",
    "CodeSnippet",
    "UserNotification",
    "UserBookmark",
    "StudyGroup",
    "StudyGroupMember",
    "StudyEvent",
    "StudyEventParticipant",
    "UserCareerProfile",
    "UserCareerSkill",
    "UserProjectHistory",
    "UserApiToken",
    "ClientAccount",
    "Project",
    "ProjectSkill",
    "ProjectAssignment",
    "UserGoal",
    "OneOnOneLog",
    "SkillEndorsementRequest",
    "Department",
    "MasterOption",
]
