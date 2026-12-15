from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field

VALID_MASTER_OPTION_CATEGORIES = ("project_phase", "industry", "project_role")


class MasterDeleteResponse(BaseModel):
    message: str


class MasterDepartmentCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    sort_order: int = 0
    is_active: bool = True


class MasterDepartmentUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    sort_order: Optional[int] = None
    is_active: Optional[bool] = None
    sync_users: bool = True


class MasterDepartmentResponse(BaseModel):
    id: int
    name: str
    sort_order: int
    is_active: bool
    user_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MasterCertificationCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    issuer: Optional[str] = Field(None, max_length=150)


class MasterCertificationUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=150)
    issuer: Optional[str] = Field(None, max_length=150)


class MasterCertificationResponse(BaseModel):
    id: int
    name: str
    issuer: Optional[str] = None
    holder_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class MasterTrackCourseItem(BaseModel):
    course_id: int
    title: str
    sort_order: int
    is_published: bool


class MasterTrackCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=150)
    description: Optional[str] = None
    icon_name: str = Field("code", max_length=50)
    target_job_type_id: Optional[int] = None
    sort_order: int = 0
    is_published: bool = True


class MasterTrackUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=150)
    description: Optional[str] = None
    icon_name: Optional[str] = Field(None, max_length=50)
    target_job_type_id: Optional[int] = None
    sort_order: Optional[int] = None
    is_published: Optional[bool] = None


class MasterTrackCoursesUpdate(BaseModel):
    course_ids: List[int] = []


class MasterTrackResponse(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    icon_name: str = "code"
    target_job_type_id: Optional[int] = None
    target_job_type_name: Optional[str] = None
    sort_order: int = 0
    is_published: bool = True
    courses: List[MasterTrackCourseItem] = []

    model_config = ConfigDict(from_attributes=True)


class MasterStudyGroupUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = None
    category_id: Optional[int] = None
    icon_name: Optional[str] = Field(None, max_length=50)
    is_active: Optional[bool] = None


class MasterStudyGroupResponse(BaseModel):
    id: int
    name: str
    description: str
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    leader_id: int
    leader_name: str
    icon_name: str = "users"
    is_active: bool = True
    member_count: int = 0
    event_count: int = 0
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MasterOptionCreate(BaseModel):
    category_key: str = Field(..., min_length=1, max_length=50)
    group_name: Optional[str] = Field(None, max_length=100)
    label: str = Field(..., min_length=1, max_length=100)
    sort_order: int = 0
    is_active: bool = True


class MasterOptionUpdate(BaseModel):
    group_name: Optional[str] = Field(None, max_length=100)
    label: Optional[str] = Field(None, min_length=1, max_length=100)
    sort_order: Optional[int] = None
    is_active: Optional[bool] = None


class MasterOptionResponse(BaseModel):
    id: int
    category_key: str
    group_name: Optional[str] = None
    label: str
    sort_order: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
