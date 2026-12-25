from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.lms import BadgeResponse, LessonDetailResponse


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
    question_type: Literal["single", "multiple"] = "single"
    explanation: Optional[str] = None
    sort_order: int = 0
    choices: List[QuizChoiceAdmin] = []


class QuizAdminUpsert(BaseModel):
    title: str
    passing_percentage: int = 80
    questions: List[QuizQuestionAdmin] = []


class LessonQuizAdminUpsert(BaseModel):
    title: str
    passing_percentage: int = Field(default=80, ge=1, le=100)
    is_required: bool = True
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

    model_config = ConfigDict(from_attributes=True)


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

    model_config = ConfigDict(from_attributes=True)


class CmsDashboardResponse(BaseModel):
    total_courses: int
    published_courses: int
    draft_courses: int
    total_lessons: int
    badge_courses: int
    courses: List[CourseAdminSummary]
