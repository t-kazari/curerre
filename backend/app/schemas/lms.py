from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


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
    question_type: str = "single"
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


class LessonQuizResponse(BaseModel):
    id: int
    lesson_id: int
    title: str
    passing_percentage: int
    is_required: bool = True
    questions: List[QuizQuestionResponse] = []

    model_config = ConfigDict(from_attributes=True)


class QuizSubmissionItem(BaseModel):
    question_id: int
    choice_id: Optional[int] = None
    choice_ids: Optional[List[int]] = None

    @model_validator(mode="after")
    def normalize_choices(self):
        if self.choice_ids is not None:
            raw_ids = list(self.choice_ids)
        elif self.choice_id is not None:
            raw_ids = [self.choice_id]
        else:
            raw_ids = []
        deduped = list(dict.fromkeys(raw_ids))
        self.choice_ids = deduped
        if self.choice_ids is not None:
            self.choice_id = deduped[0] if deduped else None
        return self


class QuizSubmissionRequest(BaseModel):
    answers: List[QuizSubmissionItem]


class QuizEvaluationItem(BaseModel):
    question_id: int
    question_text: str
    question_type: str = "single"
    user_choice_id: int
    correct_choice_id: int
    user_choice_ids: List[int] = []
    correct_choice_ids: List[int] = []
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


class LessonQuizSubmissionResponse(BaseModel):
    quiz_id: int
    lesson_id: int
    course_id: int
    score_percentage: int
    passing_percentage: int
    is_passed: bool
    is_required: bool = True
    lesson_completed: bool = False
    course_completed: bool = False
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
    has_quiz: bool = False
    quiz_is_required: bool = False
    quiz_passed: bool = False
    quiz_best_score: Optional[int] = None
    quiz_attempts_count: int = 0
    quiz_question_count: int = 0
    quiz_passing_percentage: Optional[int] = None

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
    has_quiz: bool = False
    quiz_is_required: bool = False
    quiz_passed: bool = False
    quiz_best_score: Optional[int] = None
    quiz_attempts_count: int = 0
    quiz_question_count: int = 0
    quiz_passing_percentage: Optional[int] = None
    quiz_title: Optional[str] = None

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
