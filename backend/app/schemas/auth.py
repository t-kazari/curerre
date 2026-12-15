from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class LoginRequest(BaseModel):
    email: str
    password: str


class AuthUserResponse(BaseModel):
    id: int
    name: str
    name_kana: Optional[str] = None
    email: str
    role: str
    department: Optional[str] = None
    is_mentor: bool = False
    onboarding_status: str = "not_started"
    onboarding_completed_at: Optional[datetime] = None
    login_count: int = 0
    target_job_type_id: Optional[int] = None
    should_show_onboarding: bool = False

    model_config = ConfigDict(from_attributes=True)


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
