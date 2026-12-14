from typing import List, Optional, Dict, Any
from datetime import date, datetime
from pydantic import BaseModel, Field, field_validator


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

class UserActiveProjectBrief(BaseModel):
    assignment_id: int
    project_id: int
    project_name: str
    account_name: Optional[str] = None
    account_importance: Optional[str] = None
    importance: Optional[str] = None
    allocation_percentage: int
    role_name: Optional[str] = None
    work_style: str
    end_date: Optional[date] = None
    days_until_release: Optional[int] = None
    is_releasing_soon: bool = False

class UserAssignmentSummary(BaseModel):
    total_allocation_pct: int = 0
    active_project_count: int = 0
    planned_project_count: int = 0
    availability_status: str = "bench"  # bench, partial, full, overloaded
    nearest_release_date: Optional[date] = None
    is_releasing_soon: bool = False
    active_projects: List[UserActiveProjectBrief] = []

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
    onboarding_status: str = "not_started"
    onboarding_completed_at: Optional[datetime] = None
    certifications: List[UserCertificationResponse] = []
    skills: List[UserSkillSummary] = []
    has_full_access: bool = False
    can_view_career_sheet: bool = False
    supervisors: List[SupervisorSimpleResponse] = []
    subordinates: List[SupervisorSimpleResponse] = []
    received_gratitudes: List[MentorGratitudeResponse] = []
    earned_badges: List["UserBadgeResponse"] = []
    assignment_summary: Optional[UserAssignmentSummary] = None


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
    onboarding_status: str = "not_started"
    onboarding_completed_at: Optional[datetime] = None
    login_count: int = 0
    target_job_type_id: Optional[int] = None
    should_show_onboarding: bool = False

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: AuthUserResponse


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str


class PasswordChangeResponse(BaseModel):
    message: str
    success: bool = True


# ==========================================
# Phase 12: オンボーディング ＆ ネクストアクション Schemas
# ==========================================

class OnboardingSkillCheckItem(BaseModel):
    skill_id: int
    checked_item_ids: List[int] = []


class OnboardingCertificationItem(BaseModel):
    certification_id: int
    acquired_date: Optional[date] = None


class OnboardingUpdateRequest(BaseModel):
    action: str  # "save_progress" | "complete" | "skip"
    target_job_type_id: Optional[int] = None
    target_career_notes: Optional[str] = None
    is_mentor: Optional[bool] = None
    teams_id: Optional[str] = None
    skills: Optional[List[OnboardingSkillCheckItem]] = None
    certifications: Optional[List[OnboardingCertificationItem]] = None


class NextActionOnboardingSummary(BaseModel):
    status: str = "not_started"  # "not_started" | "skipped" | "completed"
    has_target_job_type: bool = False
    checked_skills_count: int = 0


class NextActionCourseBrief(BaseModel):
    id: int
    title: str
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    difficulty_level: str
    estimated_minutes: int
    user_status: str = "not_started"  # "not_started" | "in_progress" | "completed"


class NextActionInProgressCourse(BaseModel):
    course_id: int
    title: str
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    difficulty_level: str
    estimated_minutes: int
    completed_lessons_count: int
    total_lessons_count: int
    progress_percentage: int
    next_lesson_id: Optional[int] = None
    next_lesson_title: Optional[str] = None


class NextActionEventItem(BaseModel):
    id: int
    title: str
    event_type: str
    start_time: datetime
    end_time: datetime
    location_type: str
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    is_participating: bool = False
    participant_count: int = 0
    capacity: Optional[int] = None


class NextActionSkillGap(BaseModel):
    skill_id: int
    skill_name: str
    current_level: int
    target_level: int
    gap: int
    related_courses: List[NextActionCourseBrief] = []


class NextActionRoleSummary(BaseModel):
    role: str
    subordinates_count: int = 0
    incomplete_onboarding_subordinates_count: int = 0
    draft_courses_count: int = 0
    pending_drafts_count: int = 0


class NextActionsResponse(BaseModel):
    onboarding: NextActionOnboardingSummary
    in_progress_courses: List[NextActionInProgressCourse] = []
    recommended_courses: List[NextActionCourseBrief] = []
    upcoming_events: List[NextActionEventItem] = []
    skill_gaps: List[NextActionSkillGap] = []
    skill_course_map: Dict[int, List[NextActionCourseBrief]] = {}
    role_summary: NextActionRoleSummary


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


# ==========================================
# Phase 13: 業務経歴書（現場アサイン提出用）Schemas
# ==========================================

class CareerSkillInput(BaseModel):
    skill_id: Optional[int] = None
    skill_name: str
    category_name: Optional[str] = None
    experience_years: float = 0.0
    note: Optional[str] = None
    is_visible: bool = True
    sort_order: int = 0


class CareerSkillResponse(CareerSkillInput):
    id: int
    currere_level: Optional[int] = None


class CurrereLinkedSkillCandidate(BaseModel):
    skill_id: int
    skill_name: str
    category_name: str
    level: int
    total_point: int


class ProjectHistoryInput(BaseModel):
    sort_order: int = 0
    start_ym: str  # YYYY-MM
    end_ym: Optional[str] = None  # YYYY-MM or None (=現在)
    industry: Optional[str] = None
    project_title: Optional[str] = None
    project_summary: str
    environment: Optional[str] = None
    languages_tools: Optional[str] = None
    role_name: Optional[str] = None
    team_size: Optional[str] = None
    phases: List[str] = []


class ProjectHistoryResponse(ProjectHistoryInput):
    id: int
    duration_months: int = 0
    duration_label: str = ""


class CareerProfileInput(BaseModel):
    company_name: Optional[str] = None
    full_name: Optional[str] = None
    full_name_kana: Optional[str] = None
    initial: Optional[str] = None
    employee_code: Optional[str] = None
    gender: Optional[str] = None
    birth_date: Optional[date] = None
    address_prefecture: Optional[str] = None
    address_detail: Optional[str] = None
    nearest_station: Optional[str] = None
    education: Optional[str] = None
    career_start_ym: Optional[str] = None  # YYYY-MM
    self_pr: Optional[str] = None


class CareerProfileResponse(CareerProfileInput):
    age: Optional[int] = None
    total_experience_months: Optional[int] = None
    total_experience_label: Optional[str] = None
    updated_at: Optional[datetime] = None


class CareerSheetUpdateRequest(BaseModel):
    profile: CareerProfileInput
    career_skills: List[CareerSkillInput] = []
    projects: List[ProjectHistoryInput] = []


class CareerSheetResponse(BaseModel):
    user_id: int
    user_name: str
    user_email: str
    department: Optional[str] = None
    role: str
    user_department: Optional[str] = None
    user_role: str
    target_job_type_name: Optional[str] = None
    age: Optional[int] = None
    total_experience_months: Optional[int] = None
    can_view: bool = True
    can_edit: bool = False
    profile: CareerProfileResponse
    career_skills: List[CareerSkillResponse] = []
    currere_skills: List[CurrereLinkedSkillCandidate] = []
    certifications: List[UserCertificationResponse] = []
    projects: List[ProjectHistoryResponse] = []


# ==========================================
# Phase 14: AIエージェント連携 (MCP / PAT) ＆ 承認レビュー Schemas
# ==========================================

class McpTokenCreateRequest(BaseModel):
    name: str
    expires_in_days: int = 90  # 1〜365日（無期限なし）


class McpTokenSummary(BaseModel):
    id: int
    name: str
    token_prefix: str
    expires_at: Optional[datetime] = None
    last_used_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    is_active: bool = True
    created_at: datetime


class McpTokenListResponse(BaseModel):
    mcp_endpoint_url: str
    max_active_tokens: int = 5
    tokens: List[McpTokenSummary] = []


class McpTokenCreateResponse(BaseModel):
    token: McpTokenSummary
    plain_token: str
    mcp_endpoint_url: str


class McpTokenRevokeResponse(BaseModel):
    message: str
    id: int
    revoked_at: datetime


class AdminDraftCounts(BaseModel):
    articles: int = 0
    snippets: int = 0
    courses: int = 0
    total: int = 0


class AdminDraftsResponse(BaseModel):
    articles: List[ArticleSummaryResponse] = []
    snippets: List[CodeSnippetResponse] = []
    courses: List[CourseAdminSummary] = []
    counts: AdminDraftCounts
    total_count: int = 0


class PublishStateRequest(BaseModel):
    is_published: Optional[bool] = None
    is_public: Optional[bool] = None


class ArticlePublishResponse(BaseModel):
    id: int
    title: str
    is_published: bool
    message: str


class SnippetPublishResponse(BaseModel):
    id: int
    title: str
    is_public: bool
    message: str


# --- MCP ツール用 下書き専用リクエストスキーマ（is_published / is_public 引数を構造的に完全除外） ---

class McpArticleDraftCreate(BaseModel):
    title: str
    content: str
    skill_id: Optional[int] = None
    tags: Optional[List[str]] = []


class McpArticleDraftUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    skill_id: Optional[int] = None
    tags: Optional[List[str]] = None


class McpSnippetDraftCreate(BaseModel):
    title: str
    filename: str
    language: str
    code_content: str
    description: Optional[str] = None
    skill_id: Optional[int] = None


class McpSnippetDraftUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    filename: Optional[str] = None
    language: Optional[str] = None
    code_content: Optional[str] = None
    skill_id: Optional[int] = None


class McpCourseDraftCreate(BaseModel):
    title: str
    description: Optional[str] = None
    skill_id: Optional[int] = None
    difficulty_level: str = "intermediate"
    estimated_minutes: int = 30
    track_id: Optional[int] = None


class McpLessonDraftCreate(BaseModel):
    title: str
    content_body: str
    content_type: str = "markdown"
    media_url: Optional[str] = None
    sort_order: Optional[int] = None


class McpQuizDraftUpsert(BaseModel):
    title: str
    passing_percentage: int = 80
    questions: List[QuizQuestionAdmin] = []


# ==========================================
# Phase 15: 現場・参画プロジェクト管理 Schemas
# ==========================================

VALID_PROJECT_IMPORTANCE = ("S", "A", "B", "C")
VALID_PROJECT_STATUS = ("planned", "active", "on_hold", "completed")
VALID_CONTRACT_TYPE = ("ses", "dispatch", "contract", "inhouse", "other")
VALID_WORK_STYLE = ("onsite", "remote", "hybrid", "inhouse")
VALID_ASSIGNMENT_STATUS = ("planned", "active", "ended")


class ProjectSkillItem(BaseModel):
    skill_id: int
    skill_name: str
    category_name: str = ""


class ProjectAssignmentBase(BaseModel):
    status: str = "active"
    allocation_percentage: int = Field(100, ge=0, le=200)
    role_name: Optional[str] = None
    phases: List[str] = []
    start_date: date
    end_date: Optional[date] = None
    billing_unit_price: Optional[int] = Field(None, ge=0)
    cost_unit_price: Optional[int] = Field(None, ge=0)
    work_memo: Optional[str] = None

    @field_validator("status")
    @classmethod
    def _validate_status(cls, v: str) -> str:
        if v not in VALID_ASSIGNMENT_STATUS:
            raise ValueError(f"status must be one of {VALID_ASSIGNMENT_STATUS}")
        return v


class ProjectAssignmentCreate(ProjectAssignmentBase):
    user_id: int


class ProjectAssignmentUpdate(BaseModel):
    status: Optional[str] = None
    allocation_percentage: Optional[int] = Field(None, ge=0, le=200)
    role_name: Optional[str] = None
    phases: Optional[List[str]] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    billing_unit_price: Optional[int] = Field(None, ge=0)
    cost_unit_price: Optional[int] = Field(None, ge=0)
    work_memo: Optional[str] = None

    @field_validator("status")
    @classmethod
    def _validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in VALID_ASSIGNMENT_STATUS:
            raise ValueError(f"status must be one of {VALID_ASSIGNMENT_STATUS}")
        return v


class ProjectAssignmentSelfUpdate(BaseModel):
    work_memo: Optional[str] = None
    phases: Optional[List[str]] = None


class ProjectAssignmentResponse(BaseModel):
    id: int
    project_id: int
    project_name: str
    account_id: Optional[int] = None
    account_name: Optional[str] = None
    account_importance: Optional[str] = None
    project_importance: Optional[str] = None
    project_status: str
    project_contract_type: str
    project_work_style: str
    project_client_name: Optional[str] = None
    user_id: int
    user_name: str
    user_department: Optional[str] = None
    user_role: str
    status: str
    allocation_percentage: int
    role_name: Optional[str] = None
    phases: List[str] = []
    start_date: date
    end_date: Optional[date] = None
    days_until_release: Optional[int] = None
    is_releasing_soon: bool = False
    billing_unit_price: Optional[int] = None
    cost_unit_price: Optional[int] = None
    work_memo: Optional[str] = None
    skills: List[ProjectSkillItem] = []
    custom_technologies: List[str] = []
    environment: Optional[str] = None
    industry: Optional[str] = None
    project_description: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class ProjectBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    client_name: Optional[str] = None
    industry: Optional[str] = None
    importance: str = "B"
    status: str = "active"
    contract_type: str = "ses"
    work_style: str = "hybrid"
    location: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    contract_amount: Optional[int] = Field(None, ge=0)
    sales_owner_id: Optional[int] = None
    manager_id: Optional[int] = None
    skill_ids: List[int] = []
    custom_technologies: List[str] = []
    environment: Optional[str] = None
    description: Optional[str] = None
    internal_notes: Optional[str] = None

    @field_validator("importance")
    @classmethod
    def _validate_importance(cls, v: str) -> str:
        if v not in VALID_PROJECT_IMPORTANCE:
            raise ValueError(f"importance must be one of {VALID_PROJECT_IMPORTANCE}")
        return v

    @field_validator("status")
    @classmethod
    def _validate_status(cls, v: str) -> str:
        if v not in VALID_PROJECT_STATUS:
            raise ValueError(f"status must be one of {VALID_PROJECT_STATUS}")
        return v

    @field_validator("contract_type")
    @classmethod
    def _validate_contract_type(cls, v: str) -> str:
        if v not in VALID_CONTRACT_TYPE:
            raise ValueError(f"contract_type must be one of {VALID_CONTRACT_TYPE}")
        return v

    @field_validator("work_style")
    @classmethod
    def _validate_work_style(cls, v: str) -> str:
        if v not in VALID_WORK_STYLE:
            raise ValueError(f"work_style must be one of {VALID_WORK_STYLE}")
        return v


class ProjectCreate(ProjectBase):
    account_id: int


class ProjectUpdate(BaseModel):
    account_id: Optional[int] = None
    name: Optional[str] = Field(None, min_length=1, max_length=150)
    client_name: Optional[str] = None
    industry: Optional[str] = None
    importance: Optional[str] = None
    status: Optional[str] = None
    contract_type: Optional[str] = None
    work_style: Optional[str] = None
    location: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    contract_amount: Optional[int] = Field(None, ge=0)
    sales_owner_id: Optional[int] = None
    manager_id: Optional[int] = None
    skill_ids: Optional[List[int]] = None
    custom_technologies: Optional[List[str]] = None
    environment: Optional[str] = None
    description: Optional[str] = None
    internal_notes: Optional[str] = None

    @field_validator("importance")
    @classmethod
    def _validate_importance(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in VALID_PROJECT_IMPORTANCE:
            raise ValueError(f"importance must be one of {VALID_PROJECT_IMPORTANCE}")
        return v

    @field_validator("status")
    @classmethod
    def _validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in VALID_PROJECT_STATUS:
            raise ValueError(f"status must be one of {VALID_PROJECT_STATUS}")
        return v

    @field_validator("contract_type")
    @classmethod
    def _validate_contract_type(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in VALID_CONTRACT_TYPE:
            raise ValueError(f"contract_type must be one of {VALID_CONTRACT_TYPE}")
        return v

    @field_validator("work_style")
    @classmethod
    def _validate_work_style(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in VALID_WORK_STYLE:
            raise ValueError(f"work_style must be one of {VALID_WORK_STYLE}")
        return v


class ProjectResponse(BaseModel):
    id: int
    account_id: int
    account_name: str
    account_importance: str
    account_industry: Optional[str] = None
    account_is_inhouse: bool = False
    name: str
    client_name: Optional[str] = None
    industry: Optional[str] = None
    importance: str
    status: str
    contract_type: str
    work_style: str
    location: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    contract_amount: Optional[int] = None
    sales_owner_id: Optional[int] = None
    sales_owner_name: Optional[str] = None
    manager_id: Optional[int] = None
    manager_name: Optional[str] = None
    skills: List[ProjectSkillItem] = []
    custom_technologies: List[str] = []
    environment: Optional[str] = None
    description: Optional[str] = None
    internal_notes: Optional[str] = None
    assignments: List[ProjectAssignmentResponse] = []
    active_member_count: int = 0
    total_allocation_fte: float = 0.0
    releasing_soon_count: int = 0
    monthly_revenue_estimate: int = 0
    monthly_cost_estimate: int = 0
    monthly_gross_profit: int = 0
    gross_margin_pct: Optional[float] = None
    created_at: datetime
    updated_at: datetime


class AccountBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    importance: str = "B"
    industry: Optional[str] = None
    is_inhouse: bool = False
    sales_owner_id: Optional[int] = None
    location: Optional[str] = None
    website_url: Optional[str] = None
    description: Optional[str] = None
    internal_notes: Optional[str] = None

    @field_validator("importance")
    @classmethod
    def _validate_importance(cls, v: str) -> str:
        if v not in VALID_PROJECT_IMPORTANCE:
            raise ValueError(f"importance must be one of {VALID_PROJECT_IMPORTANCE}")
        return v


class AccountCreate(AccountBase):
    pass


class AccountUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=150)
    importance: Optional[str] = None
    industry: Optional[str] = None
    is_inhouse: Optional[bool] = None
    sales_owner_id: Optional[int] = None
    location: Optional[str] = None
    website_url: Optional[str] = None
    description: Optional[str] = None
    internal_notes: Optional[str] = None

    @field_validator("importance")
    @classmethod
    def _validate_importance(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in VALID_PROJECT_IMPORTANCE:
            raise ValueError(f"importance must be one of {VALID_PROJECT_IMPORTANCE}")
        return v


class AccountSummary(BaseModel):
    id: int
    name: str
    importance: str
    industry: Optional[str] = None
    is_inhouse: bool = False
    sales_owner_id: Optional[int] = None
    sales_owner_name: Optional[str] = None
    location: Optional[str] = None
    website_url: Optional[str] = None
    description: Optional[str] = None
    internal_notes: Optional[str] = None
    project_count: int = 0
    active_project_count: int = 0
    active_member_count: int = 0
    monthly_revenue_estimate: int = 0
    contract_amount_total: int = 0
    created_at: datetime
    updated_at: datetime


class AccountResponse(AccountSummary):
    projects: List[ProjectResponse] = []


class MemberUtilizationSummary(BaseModel):
    user_id: int
    user_name: str
    email: str
    department: Optional[str] = None
    role: str
    total_allocation_pct: int = 0
    active_project_count: int = 0
    planned_project_count: int = 0
    availability_status: str = "bench"  # bench, partial, full, overloaded
    nearest_release_date: Optional[date] = None
    is_releasing_soon: bool = False
    active_assignments: List[ProjectAssignmentResponse] = []


class ProjectDashboardKpis(BaseModel):
    account_count: int = 0
    high_importance_account_count: int = 0
    active_project_count: int = 0
    high_importance_count: int = 0
    bench_member_count: int = 0
    partial_member_count: int = 0
    overloaded_member_count: int = 0
    releasing_soon_count: int = 0
    monthly_ses_revenue_total: int = 0
    contract_amount_total: int = 0


class ProjectDashboardResponse(BaseModel):
    kpis: ProjectDashboardKpis
    accounts: List[AccountResponse] = []
    projects: List[ProjectResponse] = []
    member_utilizations: List[MemberUtilizationSummary] = []
    releasing_soon: List[ProjectAssignmentResponse] = []


class MyProjectsResponse(BaseModel):
    total_allocation_pct: int = 0
    availability_status: str = "bench"
    active_assignments: List[ProjectAssignmentResponse] = []
    planned_assignments: List[ProjectAssignmentResponse] = []
    ended_assignments: List[ProjectAssignmentResponse] = []










