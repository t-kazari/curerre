from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator


VALID_PROJECT_IMPORTANCE = ("S", "A", "B", "C")
VALID_PROJECT_STATUS = ("planned", "active", "on_hold", "completed")
VALID_CONTRACT_TYPE = ("ses", "dispatch", "contract", "inhouse", "other")
VALID_WORK_STYLE = ("onsite", "remote", "hybrid", "inhouse")
VALID_ASSIGNMENT_STATUS = ("planned", "active", "ended")


class ProjectSkillItem(BaseModel):
    skill_id: int
    skill_name: str
    category_name: str = ""
    required_level: int = Field(1, ge=1, le=5)
    is_mandatory: bool = True


ProjectSkillResponse = ProjectSkillItem


class ProjectSkillRequirementInput(BaseModel):
    skill_id: int
    required_level: int = Field(1, ge=1, le=5)
    is_mandatory: bool = True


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
    skill_requirements: Optional[List[ProjectSkillRequirementInput]] = None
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
    skill_requirements: Optional[List[ProjectSkillRequirementInput]] = None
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


class CandidateSkillMatchItem(BaseModel):
    skill_id: int
    skill_name: str
    category_name: str = ""
    required_level: int = 1
    current_level: int = 1
    is_mandatory: bool = True
    gap: int = 0


class CandidateRecommendedCourse(BaseModel):
    id: int
    title: str
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    difficulty_level: str
    estimated_minutes: int


class ProjectCandidateScoreBreakdown(BaseModel):
    mandatory_skill_score: int = 0
    preferred_skill_score: int = 0
    availability_score: int = 0
    profile_score: int = 0


class ProjectCandidateItem(BaseModel):
    user_id: int
    user_name: str
    email: str
    department: Optional[str] = None
    role: str
    score: int = 0
    score_breakdown: ProjectCandidateScoreBreakdown
    availability_status: str = "bench"
    total_allocation_pct: int = 0
    nearest_release_date: Optional[date] = None
    is_releasing_soon: bool = False
    is_already_assigned: bool = False
    matched_skills: List[CandidateSkillMatchItem] = []
    gap_skills: List[CandidateSkillMatchItem] = []
    recommended_courses: List[CandidateRecommendedCourse] = []
    reasons: List[str] = []
    certification_count: int = 0
    career_history_count: int = 0


class ProjectCandidatesResponse(BaseModel):
    project_id: int
    project_name: str
    total_candidates: int = 0
    candidates: List[ProjectCandidateItem] = []
