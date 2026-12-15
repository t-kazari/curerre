from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class JobTypeSkillBase(BaseModel):
    skill_id: int
    target_level: int


class JobTypeSkillResponse(JobTypeSkillBase):
    id: int
    skill_name: Optional[str] = None
    model_config = ConfigDict(from_attributes=True)


class JobTypeBase(BaseModel):
    name: str
    description: Optional[str] = None


class JobTypeResponse(JobTypeBase):
    id: int
    benchmarks: List[JobTypeSkillResponse] = []
    model_config = ConfigDict(from_attributes=True)


class SkillItemBase(BaseModel):
    id: int
    skill_id: int
    title: str
    point: int
    model_config = ConfigDict(from_attributes=True)


class SkillThresholdBase(BaseModel):
    id: int
    skill_id: int
    level: int
    min_point: int
    max_point: int
    model_config = ConfigDict(from_attributes=True)


class SkillBase(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    category_id: int
    items: List[SkillItemBase] = []
    thresholds: List[SkillThresholdBase] = []
    model_config = ConfigDict(from_attributes=True)


class SkillCategoryResponse(BaseModel):
    id: int
    name: str
    sort_order: int
    skills: List[SkillBase] = []
    model_config = ConfigDict(from_attributes=True)


class CertificationResponse(BaseModel):
    id: int
    name: str
    issuer: Optional[str] = None
    model_config = ConfigDict(from_attributes=True)


class UserCertificationCreate(BaseModel):
    certification_id: int
    acquired_date: Optional[date] = None


class UserCertificationResponse(BaseModel):
    id: int
    certification_id: int
    name: str
    issuer: Optional[str] = None
    acquired_date: Optional[date] = None


class UserSkillSummary(BaseModel):
    skill_id: int
    skill_name: str
    category_id: int
    category_name: str
    level: int
    total_point: Optional[int] = None
    checked_item_ids: Optional[List[int]] = None
    endorsed_level: Optional[int] = None
    endorsed_by_name: Optional[str] = None
    endorsed_at: Optional[datetime] = None
    endorsement_note: Optional[str] = None
    pending_endorsement_id: Optional[int] = None


class SkillCategoryCreate(BaseModel):
    name: str
    sort_order: int = 0


class SkillCategoryUpdate(BaseModel):
    name: Optional[str] = None
    sort_order: Optional[int] = None


class SkillCreate(BaseModel):
    category_id: int
    name: str
    description: Optional[str] = None


class SkillUpdate(BaseModel):
    category_id: Optional[int] = None
    name: Optional[str] = None
    description: Optional[str] = None


class SkillItemCreate(BaseModel):
    title: str
    point: int = 1


class SkillItemUpdate(BaseModel):
    title: Optional[str] = None
    point: Optional[int] = None


class SkillThresholdUpsertItem(BaseModel):
    level: int  # 1-5
    min_point: int
    max_point: int


class SkillThresholdUpsertRequest(BaseModel):
    thresholds: List[SkillThresholdUpsertItem]


class JobTypeCreate(BaseModel):
    name: str
    description: Optional[str] = None


class JobTypeUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class JobTypeSkillBenchmarkItem(BaseModel):
    skill_id: int
    target_level: int  # 1-5


class JobTypeBenchmarksUpsertRequest(BaseModel):
    benchmarks: List[JobTypeSkillBenchmarkItem]


# Aliases for Phase 9 CMS
SkillResponse = SkillBase
SkillItemResponse = SkillItemBase
SkillThresholdResponse = SkillThresholdBase
