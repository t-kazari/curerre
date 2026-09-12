from typing import List, Optional, Dict, Any
from datetime import date, datetime
from pydantic import BaseModel


# --- JobType Schemas ---
class JobTypeSkillBase(BaseModel):
    skill_id: int
    target_level: int

class JobTypeSkillResponse(JobTypeSkillBase):
    id: int
    skill_name: Optional[str] = None
    class Config:
        from_attributes = True

class JobTypeBase(BaseModel):
    name: str
    description: Optional[str] = None

class JobTypeResponse(JobTypeBase):
    id: int
    benchmarks: List[JobTypeSkillResponse] = []
    class Config:
        from_attributes = True


# --- Skill Item & Threshold Schemas ---
class SkillItemBase(BaseModel):
    id: int
    skill_id: int
    title: str
    point: int
    class Config:
        from_attributes = True

class SkillThresholdBase(BaseModel):
    id: int
    skill_id: int
    level: int
    min_point: int
    max_point: int
    class Config:
        from_attributes = True


# --- Skill & Category Schemas ---
class SkillBase(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    category_id: int
    items: List[SkillItemBase] = []
    thresholds: List[SkillThresholdBase] = []
    class Config:
        from_attributes = True

class SkillCategoryResponse(BaseModel):
    id: int
    name: str
    sort_order: int
    skills: List[SkillBase] = []
    class Config:
        from_attributes = True


# --- Certification Schemas ---
class CertificationResponse(BaseModel):
    id: int
    name: str
    issuer: Optional[str] = None
    class Config:
        from_attributes = True

class UserCertificationCreate(BaseModel):
    certification_id: int
    acquired_date: Optional[date] = None

class UserCertificationResponse(BaseModel):
    id: int
    certification_id: int
    name: str
    issuer: Optional[str] = None
    acquired_date: Optional[date] = None


# --- User Skill & Summary Schemas ---
class UserSkillSummary(BaseModel):
    skill_id: int
    skill_name: str
    category_id: int
    category_name: str
    level: int
    total_point: Optional[int] = None
    checked_item_ids: Optional[List[int]] = None


# --- User Supervisor Schemas ---
class SupervisorSimpleResponse(BaseModel):
    id: int
    name: str
    email: str
    department: Optional[str] = None
    role: str
    is_mentor: Optional[bool] = False

class AssignSupervisorRequest(BaseModel):
    subordinate_id: int
    supervisor_id: int


# --- メンター感謝（ピアボーナス）Schemas ---
class MentorGratitudeCreate(BaseModel):
    mentor_id: int
    badge_type: str  # helpful, expert, kind, inspiring
    message: str

class MentorGratitudeResponse(BaseModel):
    id: int
    sender_id: int
    sender_name: str
    mentor_id: int
    badge_type: str
    message: str
    created_at: datetime
    class Config:
        from_attributes = True


# --- スキル変動履歴 Schemas ---
class UserSkillHistoryResponse(BaseModel):
    id: int
    user_id: int
    skill_id: int
    skill_name: str
    previous_level: int
    new_level: int
    previous_point: int
    new_point: int
    created_at: datetime
    class Config:
        from_attributes = True


# --- User Profile Schemas ---
class UserUpdateProfile(BaseModel):
    target_job_type_id: Optional[int] = None
    target_career_notes: Optional[str] = None
    is_mentor: Optional[bool] = None
    teams_id: Optional[str] = None

class UserUpdateSkillItems(BaseModel):
    skill_id: int
    checked_item_ids: List[int]

class UserPublicProfile(BaseModel):
    id: int
    name: str
    email: str
    role: str
    department: Optional[str] = None
    target_job_type_id: Optional[int] = None
    target_job_type_name: Optional[str] = None
    target_career_notes: Optional[str] = None
    is_mentor: bool
    teams_id: Optional[str] = None
    certifications: List[UserCertificationResponse] = []
    skills: List[UserSkillSummary] = []
    has_full_access: bool = False
    supervisors: List[SupervisorSimpleResponse] = []
    subordinates: List[SupervisorSimpleResponse] = []
    received_gratitudes: List[MentorGratitudeResponse] = []
    earned_badges: List["UserBadgeResponse"] = []


# --- 全社アナリティクス用 Schemas ---
class SkillDistribution(BaseModel):
    skill_name: str
    category_name: str
    avg_level: float
    level_counts: Dict[int, int]  # {1: 2, 2: 5, ...}

class JobTypeCapability(BaseModel):
    job_type_name: str
    aspiring_count: int  # 目指している社員数
    avg_readiness_pct: float  # 平均要件充足率 (0~100%)

class DepartmentReadiness(BaseModel):
    department_name: str
    member_count: int
    avg_readiness_pct: float
    category_averages: Dict[str, float]

class CourseLearningAnalytics(BaseModel):
    course_id: int
    course_title: str
    track_title: Optional[str] = None
    skill_name: Optional[str] = None
    difficulty_level: str
    enrolled_count: int  # 受講開始人数
    completed_count: int  # 修了人数
    completion_rate_pct: float  # 修了率 (0~100%)
    badge_name: Optional[str] = None
    badge_awarded_count: int  # バッジ授与数

class LearningTrackAnalytics(BaseModel):
    track_id: int
    track_title: str
    courses_count: int
    avg_completion_pct: float

class KnowledgeContributor(BaseModel):
    user_id: int
    name: str
    department: Optional[str] = None
    role: str
    articles_count: int
    snippets_count: int
    likes_received: int
    views_received: int
    contribution_score: int  # 記事*10 + いいね*2 + スニペット*5
    rank: int

class KnowledgeArticlePopular(BaseModel):
    id: int
    title: str
    author_name: str
    skill_name: Optional[str] = None
    likes_count: int
    views_count: int
    created_at: datetime

class OrganizationAnalytics(BaseModel):
    total_employees: int
    total_mentors: int
    total_gratitude_badges: int
    skill_distributions: List[SkillDistribution]
    job_capabilities: List[JobTypeCapability]
    department_readiness: List[DepartmentReadiness]
    department_skill_averages: Dict[str, Dict[str, float]]

class LearningAnalytics(BaseModel):
    total_enrollments: int
    total_completions: int
    overall_completion_rate_pct: float
    total_badges_earned: int
    course_rankings: List[CourseLearningAnalytics]
    track_analytics: List[LearningTrackAnalytics]

class KnowledgeAnalytics(BaseModel):
    total_articles: int
    total_snippets: int
    total_likes: int
    total_views: int
    top_contributors: List[KnowledgeContributor]
    popular_articles: List[KnowledgeArticlePopular]
    mvp_author_name: Optional[str] = None
    mvp_likes_name: Optional[str] = None
    mvp_snippet_name: Optional[str] = None

class AnalyticsDashboardResponse(BaseModel):
    organization: OrganizationAnalytics
    learning: LearningAnalytics
    knowledge: KnowledgeAnalytics

class AnalyticsSummaryResponse(BaseModel):
    total_employees: int
    total_mentors: int
    total_gratitude_badges: int
    skill_distributions: List[SkillDistribution]
    job_capabilities: List[JobTypeCapability]
    department_skill_averages: Dict[str, Dict[str, float]]  # {dept: {category: avg_level}}


# ==========================================
# Phase 2: LMS 学習機能 Schemas
# ==========================================

# --- 認定バッジ Schemas ---
class BadgeResponse(BaseModel):
    id: int
    course_id: Optional[int] = None
    name: str
    badge_tier: str  # bronze, silver, gold
    icon_type: str
    description: Optional[str] = None

    class Config:
        from_attributes = True

class UserBadgeResponse(BaseModel):
    id: int
    badge_id: int
    badge: BadgeResponse
    earned_at: datetime

    class Config:
        from_attributes = True


# --- クイズ Schemas ---
class QuizChoiceResponse(BaseModel):
    id: int
    question_id: int
    choice_text: str
    sort_order: int

    class Config:
        from_attributes = True

class QuizQuestionResponse(BaseModel):
    id: int
    quiz_id: int
    question_text: str
    sort_order: int
    choices: List[QuizChoiceResponse] = []

    class Config:
        from_attributes = True

class CourseQuizResponse(BaseModel):
    id: int
    course_id: int
    title: str
    passing_percentage: int
    questions: List[QuizQuestionResponse] = []

    class Config:
        from_attributes = True

class QuizSubmissionItem(BaseModel):
    question_id: int
    choice_id: int

class QuizSubmissionRequest(BaseModel):
    answers: List[QuizSubmissionItem]

class QuizEvaluationItem(BaseModel):
    question_id: int
    question_text: str
    user_choice_id: int
    correct_choice_id: int
    is_correct: bool
    explanation: Optional[str] = None

class SkillLevelChangeReport(BaseModel):
    skill_id: int
    skill_name: str
    previous_level: int
    new_level: int
    previous_point: int
    new_point: int
    unlocked_item_title: Optional[str] = None

class QuizSubmissionResponse(BaseModel):
    quiz_id: int
    course_id: int
    score_percentage: int
    passing_percentage: int
    is_passed: bool
    evaluations: List[QuizEvaluationItem]
    badge_earned: Optional[BadgeResponse] = None
    skill_updates: List[SkillLevelChangeReport] = []


# --- 単元 (Lesson) Schemas ---
class LessonSummaryResponse(BaseModel):
    id: int
    course_id: int
    title: str
    sort_order: int
    content_type: str
    is_completed: bool = False

    class Config:
        from_attributes = True

class LessonDetailResponse(BaseModel):
    id: int
    course_id: int
    title: str
    sort_order: int
    content_type: str
    content_body: Optional[str] = None
    media_url: Optional[str] = None
    is_completed: bool = False
    linked_skill_item_id: Optional[int] = None

    class Config:
        from_attributes = True

class LessonCompleteResponse(BaseModel):
    lesson_id: int
    is_completed: bool
    course_completed: bool
    badge_earned: Optional[BadgeResponse] = None
    skill_updates: List[SkillLevelChangeReport] = []


# --- コース (Course) Schemas ---
class CourseDetailResponse(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    difficulty_level: str
    estimated_minutes: int
    sort_order: int
    lessons: List[LessonSummaryResponse] = []
    has_quiz: bool = False
    passing_percentage: Optional[int] = None
    badge: Optional[BadgeResponse] = None
    user_status: str = "not_started"  # not_started, in_progress, completed
    completed_lessons_count: int = 0
    total_lessons_count: int = 0
    progress_percentage: int = 0

    class Config:
        from_attributes = True


# --- 大コース (LearningTrack) Schemas ---
class LearningTrackResponse(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    icon_name: str
    target_job_type_id: Optional[int] = None
    target_job_type_name: Optional[str] = None
    sort_order: int
    courses: List[CourseDetailResponse] = []
    total_courses_count: int = 0
    completed_courses_count: int = 0
    progress_percentage: int = 0

    class Config:
        from_attributes = True


# ==========================================
# Phase 3: CMS (コース作成・編集) Schemas
# ==========================================

class CourseCreate(BaseModel):
    title: str
    description: Optional[str] = None
    skill_id: Optional[int] = None
    difficulty_level: str = "intermediate"
    estimated_minutes: int = 30
    sort_order: int = 0
    is_published: bool = False
    linked_skill_item_id: Optional[int] = None
    track_id: Optional[int] = None


class CourseUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    skill_id: Optional[int] = None
    difficulty_level: Optional[str] = None
    estimated_minutes: Optional[int] = None
    sort_order: Optional[int] = None
    is_published: Optional[bool] = None
    is_archived: Optional[bool] = None
    linked_skill_item_id: Optional[int] = None
    track_id: Optional[int] = None


class LessonCreate(BaseModel):
    title: str
    sort_order: int = 0
    content_type: str = "markdown"  # markdown, video, slide
    content_body: Optional[str] = None
    media_url: Optional[str] = None
    is_published: bool = True
    linked_skill_item_id: Optional[int] = None


class LessonUpdate(BaseModel):
    title: Optional[str] = None
    sort_order: Optional[int] = None
    content_type: Optional[str] = None
    content_body: Optional[str] = None
    media_url: Optional[str] = None
    is_published: Optional[bool] = None
    linked_skill_item_id: Optional[int] = None


class LessonsReorderRequest(BaseModel):
    lesson_ids: List[int]


class QuizChoiceAdmin(BaseModel):
    id: Optional[int] = None
    choice_text: str
    is_correct: bool
    sort_order: int = 0


class QuizQuestionAdmin(BaseModel):
    id: Optional[int] = None
    question_text: str
    explanation: Optional[str] = None
    sort_order: int = 0
    choices: List[QuizChoiceAdmin] = []


class QuizAdminUpsert(BaseModel):
    title: str
    passing_percentage: int = 80
    questions: List[QuizQuestionAdmin] = []


class BadgeAdminUpsert(BaseModel):
    name: str
    badge_tier: str = "bronze"  # bronze, silver, gold
    icon_type: str = "award"
    description: Optional[str] = None


class CourseAdminSummary(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    difficulty_level: str
    estimated_minutes: int
    sort_order: int
    is_published: bool
    is_archived: bool
    author_id: Optional[int] = None
    author_name: Optional[str] = None
    track_id: Optional[int] = None
    track_title: Optional[str] = None
    lessons_count: int = 0
    has_quiz: bool = False
    has_badge: bool = False
    badge_tier: Optional[str] = None
    badge_name: Optional[str] = None
    linked_skill_item_id: Optional[int] = None
    linked_skill_item_title: Optional[str] = None

    class Config:
        from_attributes = True


class CourseAdminDetail(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    difficulty_level: str
    estimated_minutes: int
    sort_order: int
    is_published: bool
    is_archived: bool
    author_id: Optional[int] = None
    author_name: Optional[str] = None
    track_id: Optional[int] = None
    track_title: Optional[str] = None
    linked_skill_item_id: Optional[int] = None
    linked_skill_item_title: Optional[str] = None
    lessons: List[LessonDetailResponse] = []
    quiz: Optional[QuizAdminUpsert] = None
    badge: Optional[BadgeResponse] = None

    class Config:
        from_attributes = True


class CmsDashboardResponse(BaseModel):
    total_courses: int
    published_courses: int
    draft_courses: int
    total_lessons: int
    badge_courses: int
    courses: List[CourseAdminSummary]


# ==========================================
# Phase 4: ナレッジプラットフォーム スキーマ
# ==========================================

class ArticleCreate(BaseModel):
    title: str
    content: str
    skill_id: Optional[int] = None
    is_published: bool = True
    tags: Optional[List[str]] = []


class ArticleUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    skill_id: Optional[int] = None
    is_published: Optional[bool] = None
    tags: Optional[List[str]] = None


class ArticleSummaryResponse(BaseModel):
    id: int
    title: str
    excerpt: str
    author_id: int
    author_name: str
    author_job_type: Optional[str] = None
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    is_published: bool
    tags: List[str] = []
    likes_count: int
    views_count: int
    has_liked: bool = False
    has_bookmarked: bool = False
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class ArticleDetailResponse(BaseModel):
    id: int
    title: str
    content: str
    author_id: int
    author_name: str
    author_job_type: Optional[str] = None
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    is_published: bool
    tags: List[str] = []
    likes_count: int
    views_count: int
    has_liked: bool = False
    has_bookmarked: bool = False
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class ArticleLikeResponse(BaseModel):
    article_id: int
    likes_count: int
    has_liked: bool


class KnowledgeRankingResponse(BaseModel):
    id: int
    title: str
    author_id: int
    author_name: str
    likes_count: int
    views_count: int
    score: int
    tags: List[str] = []
    created_at: datetime

    class Config:
        from_attributes = True


class KnowledgeTagSummary(BaseModel):
    tag: str
    count: int


class KnowledgeContributorBadge(BaseModel):
    user_id: int
    user_name: str
    article_count: int
    total_likes: int
    tier: str  # rookie, specialist, evangelist
    label: str


class CodeSnippetCreate(BaseModel):
    title: str
    description: Optional[str] = None
    filename: str
    language: str
    code_content: str
    skill_id: Optional[int] = None
    is_public: bool = True


class CodeSnippetUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    filename: Optional[str] = None
    language: Optional[str] = None
    code_content: Optional[str] = None
    skill_id: Optional[int] = None
    is_public: Optional[bool] = None


class CodeSnippetResponse(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    filename: str
    language: str
    code_content: str
    author_id: int
    author_name: str
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    is_public: bool
    has_bookmarked: bool = False
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Pydantic v2 Forward Ref解決
UserPublicProfile.model_rebuild()


# ==========================================
# Phase 6: 認証 Schemas
# ==========================================

class LoginRequest(BaseModel):
    email: str
    password: str

class AuthUserResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str
    department: Optional[str] = None
    is_mentor: bool = False

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: AuthUserResponse


# ==========================================
# Phase 7: 通知 Schemas
# ==========================================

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

    class Config:
        from_attributes = True

class NotificationListResponse(BaseModel):
    notifications: List[NotificationResponse]
    unread_count: int


# ==========================================
# Phase 8: ブックマーク Schemas
# ==========================================

class BookmarkToggleRequest(BaseModel):
    target_type: str  # "article" or "snippet"
    target_id: int


class BookmarkToggleResponse(BaseModel):
    target_type: str
    target_id: int
    has_bookmarked: bool


class BookmarkItemResponse(BaseModel):
    id: int
    target_type: str  # "article" or "snippet"
    target_id: int
    title: str
    description: Optional[str] = None
    author_name: str
    skill_name: Optional[str] = None
    detail_url: str
    extra_info: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class BookmarkListResponse(BaseModel):
    bookmarks: List[BookmarkItemResponse]
    total_count: int


# ==========================================
# Phase 9: スキル項目・職種要件 CMS Schemas
# ==========================================

class SkillCategoryCreate(BaseModel):
    name: str
    sort_order: int = 0

class SkillCategoryUpdate(BaseModel):
    name: Optional[str] = None
    sort_order: Optional[int] = None

class SkillCreate(BaseModel):
    category_id: int
    name: str
    description: Optional[str] = None

class SkillUpdate(BaseModel):
    category_id: Optional[int] = None
    name: Optional[str] = None
    description: Optional[str] = None

class SkillItemCreate(BaseModel):
    title: str
    point: int = 1

class SkillItemUpdate(BaseModel):
    title: Optional[str] = None
    point: Optional[int] = None

class SkillThresholdUpsertItem(BaseModel):
    level: int  # 1-5
    min_point: int
    max_point: int

class SkillThresholdUpsertRequest(BaseModel):
    thresholds: List[SkillThresholdUpsertItem]

class JobTypeCreate(BaseModel):
    name: str
    description: Optional[str] = None

class JobTypeUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None

class JobTypeSkillBenchmarkItem(BaseModel):
    skill_id: int
    target_level: int  # 1-5

class JobTypeBenchmarksUpsertRequest(BaseModel):
    benchmarks: List[JobTypeSkillBenchmarkItem]


# Aliases for Phase 9 CMS
SkillResponse = SkillBase
SkillItemResponse = SkillItemBase
SkillThresholdResponse = SkillThresholdBase


# ==========================================
# Phase 10: スキルマトリクス & 全社ヒートマップ Schemas
# ==========================================

class SkillMatrixSkillHeader(BaseModel):
    id: int
    name: str
    category_id: int
    category_name: str

class SkillMatrixCell(BaseModel):
    skill_id: int
    level: int  # 1-5
    target_level: Optional[int] = None  # 希望職種の目標レベル
    gap: Optional[int] = None  # level - target_level (正なら達成/超過、負なら不足)

class SkillMatrixRow(BaseModel):
    user_id: int
    user_name: str
    email: str
    role: str
    department: str
    target_job_type_id: Optional[int] = None
    target_job_type_name: Optional[str] = None
    is_mentor: bool
    avg_level: float
    cells: Dict[int, SkillMatrixCell]  # skill_id -> cell

class SkillCategorySummary(BaseModel):
    id: int
    name: str
    skill_count: int

class JobTypeSimple(BaseModel):
    id: int
    name: str

class SkillMatrixResponse(BaseModel):
    skills: List[SkillMatrixSkillHeader]
    categories: List[SkillCategorySummary]
    rows: List[SkillMatrixRow]
    departments: List[str]
    job_types: List[JobTypeSimple]
    total_users: int

class DepartmentHeatmapCell(BaseModel):
    department: str
    skill_id: int
    skill_name: str
    category_name: str
    avg_level: float
    user_count: int

class DepartmentHeatmapResponse(BaseModel):
    departments: List[str]
    skills: List[SkillMatrixSkillHeader]
    cells: List[DepartmentHeatmapCell]


class UploadImageResponse(BaseModel):
    url: str
    relative_url: str
    filename: str
    original_name: str
    size: int


# ==========================================
# Step 2: イベントカレンダー ＆ 勉強会チーム スキーマ
# ==========================================

class StudyGroupMemberResponse(BaseModel):
    id: int
    user_id: int
    user_name: str
    role: str
    department: Optional[str] = None
    joined_at: datetime


class StudyGroupCreate(BaseModel):
    name: str
    description: str
    category_id: Optional[int] = None
    icon_name: Optional[str] = "users"


class StudyGroupSummaryResponse(BaseModel):
    id: int
    name: str
    description: str
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    leader_id: int
    leader_name: str
    icon_name: str
    member_count: int
    is_member: bool = False
    is_leader: bool = False
    upcoming_event_count: int = 0
    created_at: datetime


class StudyEventParticipantResponse(BaseModel):
    id: int
    user_id: int
    user_name: str
    department: Optional[str] = None
    registered_at: datetime


class StudyEventCreate(BaseModel):
    title: str
    description: str
    event_type: str = "study"  # study, workshop, lt, reading, exam
    group_id: Optional[int] = None
    start_time: datetime
    end_time: datetime
    location_type: str = "online"  # online, offline, hybrid
    location_url: Optional[str] = None
    capacity: Optional[int] = None
    skill_id: Optional[int] = None


class StudyEventResponse(BaseModel):
    id: int
    title: str
    description: str
    event_type: str
    group_id: Optional[int] = None
    group_name: Optional[str] = None
    organizer_id: int
    organizer_name: str
    start_time: datetime
    end_time: datetime
    location_type: str
    location_url: Optional[str] = None
    capacity: Optional[int] = None
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    status: str = "upcoming"
    completed_at: Optional[datetime] = None
    participant_count: int
    is_participating: bool = False
    is_organizer: bool = False
    is_full: bool = False
    participants: List[StudyEventParticipantResponse] = []
    created_at: datetime


class StudyEventCompleteResponse(BaseModel):
    event_id: int
    status: str
    organizer_id: int
    organizer_name: str
    organizer_points_added: int
    participant_points_added: int
    participants_updated_count: int
    badge_awarded_to_organizer: Optional[str] = None
    message: str


class StudyGroupDetailResponse(StudyGroupSummaryResponse):
    members: List[StudyGroupMemberResponse] = []
    events: List[StudyEventResponse] = []










