from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.skill import UserCertificationResponse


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
    source_assignment_id: Optional[int] = None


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


class CareerSyncAssignmentPreview(BaseModel):
    assignment_id: int
    project_id: int
    project_name: str
    assignment_status: str
    status: Literal["new", "outdated", "synced"]
    existing_history_id: Optional[int] = None
    changed_fields: List[str] = []
    proposed: ProjectHistoryInput


class CareerSyncSuggestedSkill(BaseModel):
    skill_id: int
    skill_name: str
    category_name: str = ""
    currere_level: Optional[int] = None
    suggested_experience_years: float = 0.5
    source_project_names: List[str] = []


class CareerSyncPreviewResponse(BaseModel):
    user_id: int
    new_count: int = 0
    outdated_count: int = 0
    synced_count: int = 0
    assignments: List[CareerSyncAssignmentPreview] = []
    suggested_skills: List[CareerSyncSuggestedSkill] = []


class CareerSyncAssignmentsRequest(BaseModel):
    assignment_ids: Optional[List[int]] = None
    sync_skills: bool = True


class CareerPrDraftResponse(BaseModel):
    draft_text: str


class CareerBundleExportRequest(BaseModel):
    user_ids: List[int] = Field(..., min_length=1, max_length=20)
    format: str = "xlsx"
    masked: bool = True
    project_id: Optional[int] = None

    @field_validator("format")
    @classmethod
    def _validate_format(cls, v: str) -> str:
        norm = (v or "xlsx").strip().lower()
        if norm not in ("xlsx", "pdf"):
            raise ValueError("出力形式は xlsx または pdf を指定してください")
        return norm
