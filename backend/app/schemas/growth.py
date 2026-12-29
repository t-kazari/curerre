from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, Field

VALID_GOAL_CATEGORIES = ("skill", "career", "project", "other")
VALID_GOAL_STATUSES = ("not_started", "in_progress", "achieved", "paused")
VALID_ENDORSEMENT_STATUSES = ("pending", "approved", "rejected")
VALID_ENDORSEMENT_DECISIONS = ("approved", "rejected")


class GrowthAccessibleMemberResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str
    department: Optional[str] = None
    target_job_type_id: Optional[int] = None
    target_job_type_name: Optional[str] = None
    is_self: bool = False
    relation_label: str = "本人"
    pending_endorsements_count: int = 0
    goals_in_progress_count: int = 0
    latest_condition_score: Optional[int] = None


class GrowthSkillGapItem(BaseModel):
    skill_id: int
    skill_name: str
    current_level: int
    endorsed_level: Optional[int] = None
    target_level: int
    gap: int


class GrowthSkillHistoryBrief(BaseModel):
    id: int
    skill_id: int
    skill_name: str
    previous_level: int
    new_level: int
    created_at: datetime


class GrowthActiveProjectBrief(BaseModel):
    assignment_id: int
    project_id: int
    project_name: str
    account_name: Optional[str] = None
    role_name: Optional[str] = None
    allocation_percentage: int = 0
    end_date: Optional[date] = None
    is_releasing_soon: bool = False


class GrowthMemberSummaryResponse(BaseModel):
    user_id: int
    user_name: str
    email: str
    role: str
    department: Optional[str] = None
    is_mentor: bool = False
    target_job_type_id: Optional[int] = None
    target_job_type_name: Optional[str] = None
    target_career_notes: Optional[str] = None
    skill_gaps: List[GrowthSkillGapItem] = []
    recent_skill_histories: List[GrowthSkillHistoryBrief] = []
    goals_total: int = 0
    goals_achieved: int = 0
    goals_in_progress: int = 0
    avg_goal_progress_pct: int = 0
    latest_one_on_one_date: Optional[date] = None
    latest_condition_score: Optional[int] = None
    pending_action_items_count: int = 0
    pending_endorsements_count: int = 0
    endorsed_skills_count: int = 0
    active_projects: List[GrowthActiveProjectBrief] = []
    total_allocation_pct: int = 0
    has_releasing_soon_project: bool = False


class GoalKeyResultItem(BaseModel):
    title: str
    current: float = 0
    target: float = 100
    unit: str = "%"
    done: bool = False


class UserGoalCreate(BaseModel):
    user_id: Optional[int] = None
    period_label: str = Field(..., min_length=1, max_length=50)
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = None
    category: str = "skill"
    target_skill_id: Optional[int] = None
    target_course_id: Optional[int] = None
    key_results: List[GoalKeyResultItem] = []
    progress_pct: Optional[int] = Field(default=None, ge=0, le=100)
    status: str = "in_progress"
    due_date: Optional[date] = None


class UserGoalUpdate(BaseModel):
    period_label: Optional[str] = Field(default=None, min_length=1, max_length=50)
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = None
    category: Optional[str] = None
    target_skill_id: Optional[int] = None
    target_course_id: Optional[int] = None
    key_results: Optional[List[GoalKeyResultItem]] = None
    progress_pct: Optional[int] = Field(default=None, ge=0, le=100)
    status: Optional[str] = None
    due_date: Optional[date] = None


class UserGoalResponse(BaseModel):
    id: int
    user_id: int
    user_name: str
    period_label: str
    title: str
    description: Optional[str] = None
    category: str
    target_skill_id: Optional[int] = None
    target_skill_name: Optional[str] = None
    target_course_id: Optional[int] = None
    target_course_title: Optional[str] = None
    key_results: List[GoalKeyResultItem] = []
    progress_pct: int = 0
    status: str
    due_date: Optional[date] = None
    created_by_id: Optional[int] = None
    created_by_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class OneOnOneActionItem(BaseModel):
    title: str
    owner: Optional[str] = None
    due_date: Optional[str] = None
    done: bool = False


class OneOnOneLogCreate(BaseModel):
    member_id: Optional[int] = None
    supervisor_id: Optional[int] = None
    meeting_date: date
    agenda: Optional[str] = None
    summary: str = Field(..., min_length=1)
    action_items: List[OneOnOneActionItem] = []
    condition_score: Optional[int] = Field(default=None, ge=1, le=5)
    next_meeting_date: Optional[date] = None


class OneOnOneLogUpdate(BaseModel):
    supervisor_id: Optional[int] = None
    meeting_date: Optional[date] = None
    agenda: Optional[str] = None
    summary: Optional[str] = Field(default=None, min_length=1)
    action_items: Optional[List[OneOnOneActionItem]] = None
    condition_score: Optional[int] = Field(default=None, ge=1, le=5)
    next_meeting_date: Optional[date] = None


class OneOnOneLogResponse(BaseModel):
    id: int
    member_id: int
    member_name: str
    supervisor_id: Optional[int] = None
    supervisor_name: Optional[str] = None
    meeting_date: date
    agenda: Optional[str] = None
    summary: str
    action_items: List[OneOnOneActionItem] = []
    condition_score: Optional[int] = None
    next_meeting_date: Optional[date] = None
    created_by_id: Optional[int] = None
    created_by_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class SkillEndorsementCreate(BaseModel):
    skill_id: int
    requested_level: int = Field(..., ge=1, le=5)
    evidence_note: Optional[str] = None
    evidence_url: Optional[str] = Field(default=None, max_length=500)
    assignment_id: Optional[int] = None


class SkillEndorsementReviewRequest(BaseModel):
    decision: str
    review_comment: Optional[str] = None


class SkillEndorsementResponse(BaseModel):
    id: int
    user_id: int
    user_name: str
    user_department: Optional[str] = None
    skill_id: int
    skill_name: str
    category_name: Optional[str] = None
    self_level: int = 1
    current_endorsed_level: Optional[int] = None
    requested_level: int
    evidence_note: Optional[str] = None
    evidence_url: Optional[str] = None
    assignment_id: Optional[int] = None
    assignment_project_name: Optional[str] = None
    status: str
    reviewer_id: Optional[int] = None
    reviewer_name: Optional[str] = None
    review_comment: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class GrowthDeleteResponse(BaseModel):
    message: str
    id: int
