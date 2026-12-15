from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class BadgeResponse(BaseModel):
    id: int
    course_id: Optional[int] = None
    name: str
    badge_tier: str  # bronze, silver, gold
    icon_type: str
    description: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class UserBadgeResponse(BaseModel):
    id: int
    badge_id: int
    badge: BadgeResponse
    earned_at: datetime

    model_config = ConfigDict(from_attributes=True)


class QuizChoiceResponse(BaseModel):
    id: int
    question_id: int
    choice_text: str
    sort_order: int

    model_config = ConfigDict(from_attributes=True)


class QuizQuestionResponse(BaseModel):
    id: int
    quiz_id: int
    question_text: str
    sort_order: int
    choices: List[QuizChoiceResponse] = []

    model_config = ConfigDict(from_attributes=True)


class CourseQuizResponse(BaseModel):
    id: int
    course_id: int
    title: str
    passing_percentage: int
    questions: List[QuizQuestionResponse] = []

    model_config = ConfigDict(from_attributes=True)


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


class LessonSummaryResponse(BaseModel):
    id: int
    course_id: int
    title: str
    sort_order: int
    content_type: str
    is_completed: bool = False

    model_config = ConfigDict(from_attributes=True)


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

    model_config = ConfigDict(from_attributes=True)


class LessonCompleteResponse(BaseModel):
    lesson_id: int
    is_completed: bool
    course_completed: bool
    badge_earned: Optional[BadgeResponse] = None
    skill_updates: List[SkillLevelChangeReport] = []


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

    model_config = ConfigDict(from_attributes=True)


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

    model_config = ConfigDict(from_attributes=True)
