from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator


class SkillDistribution(BaseModel):
    skill_name: str
    category_name: str
    avg_level: float
    level_counts: Dict[int, int]  # {1: 2, 2: 5, ...}


class JobTypeCapability(BaseModel):
    job_type_name: str
    aspiring_count: int  # 目指している社員数
    avg_readiness_pct: float  # 平均要件充足率 (0~100%)


class DepartmentReadiness(BaseModel):
    department_name: str
    member_count: int
    avg_readiness_pct: float
    category_averages: Dict[str, float]


class CourseLearningAnalytics(BaseModel):
    course_id: int
    course_title: str
    track_title: Optional[str] = None
    skill_name: Optional[str] = None
    difficulty_level: str
    enrolled_count: int  # 受講開始人数
    completed_count: int  # 修了人数
    completion_rate_pct: float  # 修了率 (0~100%)
    badge_name: Optional[str] = None
    badge_awarded_count: int  # バッジ授与数


class LearningTrackAnalytics(BaseModel):
    track_id: int
    track_title: str
    courses_count: int
    avg_completion_pct: float


class KnowledgeContributor(BaseModel):
    user_id: int
    name: str
    department: Optional[str] = None
    role: str
    articles_count: int
    snippets_count: int
    likes_received: int
    views_received: int
    contribution_score: int  # 記事*10 + いいね*2 + スニペット*5
    rank: int


class KnowledgeArticlePopular(BaseModel):
    id: int
    title: str
    author_name: str
    skill_name: Optional[str] = None
    likes_count: int
    views_count: int
    created_at: datetime


class OrganizationAnalytics(BaseModel):
    total_employees: int
    total_mentors: int
    total_gratitude_badges: int
    skill_distributions: List[SkillDistribution]
    job_capabilities: List[JobTypeCapability]
    department_readiness: List[DepartmentReadiness]
    department_skill_averages: Dict[str, Dict[str, float]]


class LearningAnalytics(BaseModel):
    total_enrollments: int
    total_completions: int
    overall_completion_rate_pct: float
    total_badges_earned: int
    course_rankings: List[CourseLearningAnalytics]
    track_analytics: List[LearningTrackAnalytics]


class KnowledgeAnalytics(BaseModel):
    total_articles: int
    total_snippets: int
    total_likes: int
    total_views: int
    top_contributors: List[KnowledgeContributor]
    popular_articles: List[KnowledgeArticlePopular]
    mvp_author_name: Optional[str] = None
    mvp_likes_name: Optional[str] = None
    mvp_snippet_name: Optional[str] = None


class AnalyticsDashboardResponse(BaseModel):
    organization: OrganizationAnalytics
    learning: LearningAnalytics
    knowledge: KnowledgeAnalytics


class AnalyticsSummaryResponse(BaseModel):
    total_employees: int
    total_mentors: int
    total_gratitude_badges: int
    skill_distributions: List[SkillDistribution]
    job_capabilities: List[JobTypeCapability]
    department_skill_averages: Dict[str, Dict[str, float]]  # {dept: {category: avg_level}}
