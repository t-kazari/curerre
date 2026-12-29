from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator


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
    pending_endorsements_count: int = 0
    overloaded_members_count: int = 0
    releasing_soon_count: int = 0
    unassigned_supervisor_users_count: int = 0


class NextActionsResponse(BaseModel):
    onboarding: NextActionOnboardingSummary
    in_progress_courses: List[NextActionInProgressCourse] = []
    recommended_courses: List[NextActionCourseBrief] = []
    upcoming_events: List[NextActionEventItem] = []
    skill_gaps: List[NextActionSkillGap] = []
    skill_course_map: Dict[int, List[NextActionCourseBrief]] = {}
    role_summary: NextActionRoleSummary
