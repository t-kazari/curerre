from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.cms import CourseAdminSummary, QuizQuestionAdmin
from app.schemas.knowledge import ArticleSummaryResponse, CodeSnippetResponse


class McpTokenCreateRequest(BaseModel):
    name: str
    expires_in_days: int = 90  # 1〜365日（無期限なし）


class McpTokenSummary(BaseModel):
    id: int
    name: str
    token_prefix: str
    expires_at: Optional[datetime] = None
    last_used_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    is_active: bool = True
    created_at: datetime


class McpTokenListResponse(BaseModel):
    mcp_endpoint_url: str
    max_active_tokens: int = 5
    tokens: List[McpTokenSummary] = []


class McpTokenCreateResponse(BaseModel):
    token: McpTokenSummary
    plain_token: str
    mcp_endpoint_url: str


class McpTokenRevokeResponse(BaseModel):
    message: str
    id: int
    revoked_at: datetime


class AdminDraftCounts(BaseModel):
    articles: int = 0
    snippets: int = 0
    courses: int = 0
    total: int = 0


class AdminDraftsResponse(BaseModel):
    articles: List[ArticleSummaryResponse] = []
    snippets: List[CodeSnippetResponse] = []
    courses: List[CourseAdminSummary] = []
    counts: AdminDraftCounts
    total_count: int = 0


class PublishStateRequest(BaseModel):
    is_published: Optional[bool] = None
    is_public: Optional[bool] = None


class ArticlePublishResponse(BaseModel):
    id: int
    title: str
    is_published: bool
    message: str


class SnippetPublishResponse(BaseModel):
    id: int
    title: str
    is_public: bool
    message: str


class McpArticleDraftCreate(BaseModel):
    title: str
    content: str
    skill_id: Optional[int] = None
    tags: Optional[List[str]] = []


class McpArticleDraftUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    skill_id: Optional[int] = None
    tags: Optional[List[str]] = None


class McpSnippetDraftCreate(BaseModel):
    title: str
    filename: str
    language: str
    code_content: str
    description: Optional[str] = None
    skill_id: Optional[int] = None


class McpSnippetDraftUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    filename: Optional[str] = None
    language: Optional[str] = None
    code_content: Optional[str] = None
    skill_id: Optional[int] = None


class McpCourseDraftCreate(BaseModel):
    title: str
    description: Optional[str] = None
    skill_id: Optional[int] = None
    difficulty_level: str = "intermediate"
    estimated_minutes: int = 30
    track_id: Optional[int] = None


class McpLessonDraftCreate(BaseModel):
    title: str
    content_body: str
    content_type: str = "markdown"
    media_url: Optional[str] = None
    sort_order: Optional[int] = None


class McpQuizDraftUpsert(BaseModel):
    title: str
    passing_percentage: int = 80
    questions: List[QuizQuestionAdmin] = []


class McpLessonQuizDraftUpsert(BaseModel):
    title: str
    passing_percentage: int = 80
    is_required: bool = True
    questions: List[QuizQuestionAdmin] = []


class McpTrackDraftCreate(BaseModel):
    title: str
    description: Optional[str] = None
    icon_name: str = "code"
    target_job_type_id: Optional[int] = None
    sort_order: int = 0
    course_ids: Optional[List[int]] = None


class McpTrackDraftUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    icon_name: Optional[str] = None
    target_job_type_id: Optional[int] = None
    sort_order: Optional[int] = None
    course_ids: Optional[List[int]] = None
