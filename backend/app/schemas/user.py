from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.lms import BadgeResponse, UserBadgeResponse
from app.schemas.skill import UserCertificationResponse, UserSkillSummary


class SupervisorSimpleResponse(BaseModel):
    id: int
    name: str
    name_kana: Optional[str] = None
    email: str
    department: Optional[str] = None
    role: str
    is_mentor: Optional[bool] = False


class AssignSupervisorRequest(BaseModel):
    subordinate_id: int
    supervisor_id: int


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
    model_config = ConfigDict(from_attributes=True)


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
    model_config = ConfigDict(from_attributes=True)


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
    name_kana: Optional[str] = None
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


UserPublicProfile.model_rebuild()
