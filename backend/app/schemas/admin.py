from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


VALID_USER_ROLES = ("general", "sales", "creator", "manager", "admin")


class AdminUserResponse(BaseModel):
    id: int
    name: str
    name_kana: Optional[str] = None
    email: str
    role: str
    department: Optional[str] = None
    is_mentor: bool = False
    is_active: bool = True
    deactivated_at: Optional[datetime] = None
    target_job_type_id: Optional[int] = None
    target_job_type_name: Optional[str] = None
    teams_id: Optional[str] = None
    onboarding_status: str = "not_started"
    login_count: int = 0
    last_login_at: Optional[datetime] = None
    created_at: datetime
    active_pat_count: int = 0
    active_assignment_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class AdminUserListResponse(BaseModel):
    total_count: int = 0
    active_count: int = 0
    inactive_count: int = 0
    role_counts: Dict[str, int] = {}
    users: List[AdminUserResponse] = []


class AdminUserCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    name_kana: Optional[str] = Field(None, max_length=120)
    email: str = Field(..., min_length=3, max_length=120)
    role: str = "general"
    department: Optional[str] = None
    is_mentor: bool = False
    target_job_type_id: Optional[int] = None
    teams_id: Optional[str] = None
    initial_password: Optional[str] = None


class AdminUserCreateResponse(BaseModel):
    user: AdminUserResponse
    generated_password: Optional[str] = None


class AdminUserUpdateRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    name_kana: Optional[str] = Field(None, max_length=120)
    email: Optional[str] = Field(None, min_length=3, max_length=120)
    role: Optional[str] = None
    department: Optional[str] = None
    is_mentor: Optional[bool] = None
    target_job_type_id: Optional[int] = None
    teams_id: Optional[str] = None


class AdminUserDeactivateRequest(BaseModel):
    end_active_assignments: bool = True


class AdminUserDeactivateResponse(BaseModel):
    user: AdminUserResponse
    revoked_token_count: int = 0
    ended_assignment_count: int = 0
    message: str


class AdminPasswordResetRequest(BaseModel):
    new_password: Optional[str] = None


class AdminPasswordResetResponse(BaseModel):
    user_id: int
    generated_password: str
    message: str


class AdminAuditLogItem(BaseModel):
    id: int
    operator_id: Optional[int] = None
    operator_name: Optional[str] = None
    operator_email: Optional[str] = None
    action: str
    target_entity: str
    target_id: Optional[int] = None
    details: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AdminAuditLogListResponse(BaseModel):
    total_count: int = 0
    limit: int = 50
    offset: int = 0
    available_actions: List[str] = []
    available_entities: List[str] = []
    logs: List[AdminAuditLogItem] = []
