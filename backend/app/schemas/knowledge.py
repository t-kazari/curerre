from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ArticleCreate(BaseModel):
    title: str
    content: str
    skill_id: Optional[int] = None
    is_published: bool = True
    tags: Optional[List[str]] = []


class ArticleUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    skill_id: Optional[int] = None
    is_published: Optional[bool] = None
    tags: Optional[List[str]] = None


class ArticleSummaryResponse(BaseModel):
    id: int
    title: str
    excerpt: str
    author_id: int
    author_name: str
    author_job_type: Optional[str] = None
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    is_published: bool
    tags: List[str] = []
    likes_count: int
    views_count: int
    has_liked: bool = False
    has_bookmarked: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ArticleDetailResponse(BaseModel):
    id: int
    title: str
    content: str
    author_id: int
    author_name: str
    author_job_type: Optional[str] = None
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    is_published: bool
    tags: List[str] = []
    likes_count: int
    views_count: int
    has_liked: bool = False
    has_bookmarked: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ArticleLikeResponse(BaseModel):
    article_id: int
    likes_count: int
    has_liked: bool


class KnowledgeRankingResponse(BaseModel):
    id: int
    title: str
    author_id: int
    author_name: str
    likes_count: int
    views_count: int
    score: int
    tags: List[str] = []
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class KnowledgeTagSummary(BaseModel):
    tag: str
    count: int


class KnowledgeContributorBadge(BaseModel):
    user_id: int
    user_name: str
    article_count: int
    total_likes: int
    tier: str  # rookie, specialist, evangelist
    label: str


class CodeSnippetCreate(BaseModel):
    title: str
    description: Optional[str] = None
    filename: str
    language: str
    code_content: str
    skill_id: Optional[int] = None
    is_public: bool = True


class CodeSnippetUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    filename: Optional[str] = None
    language: Optional[str] = None
    code_content: Optional[str] = None
    skill_id: Optional[int] = None
    is_public: Optional[bool] = None


class CodeSnippetResponse(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    filename: str
    language: str
    code_content: str
    author_id: int
    author_name: str
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    is_public: bool
    has_bookmarked: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
