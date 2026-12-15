from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator


class SkillMatrixSkillHeader(BaseModel):
    id: int
    name: str
    category_id: int
    category_name: str


class SkillMatrixCell(BaseModel):
    skill_id: int
    level: int  # 1-5
    target_level: Optional[int] = None  # 希望職種の目標レベル
    gap: Optional[int] = None  # level - target_level (正なら達成/超過、負なら不足)


class SkillMatrixRow(BaseModel):
    user_id: int
    user_name: str
    email: str
    role: str
    department: str
    target_job_type_id: Optional[int] = None
    target_job_type_name: Optional[str] = None
    is_mentor: bool
    avg_level: float
    cells: Dict[int, SkillMatrixCell]  # skill_id -> cell


class SkillCategorySummary(BaseModel):
    id: int
    name: str
    skill_count: int


class JobTypeSimple(BaseModel):
    id: int
    name: str


class SkillMatrixResponse(BaseModel):
    skills: List[SkillMatrixSkillHeader]
    categories: List[SkillCategorySummary]
    rows: List[SkillMatrixRow]
    departments: List[str]
    job_types: List[JobTypeSimple]
    total_users: int


class DepartmentHeatmapCell(BaseModel):
    department: str
    skill_id: int
    skill_name: str
    category_name: str
    avg_level: float
    user_count: int


class DepartmentHeatmapResponse(BaseModel):
    departments: List[str]
    skills: List[SkillMatrixSkillHeader]
    cells: List[DepartmentHeatmapCell]
