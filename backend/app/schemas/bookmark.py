from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class BookmarkToggleRequest(BaseModel):
    target_type: str  # "article" or "snippet"
    target_id: int


class BookmarkToggleResponse(BaseModel):
    target_type: str
    target_id: int
    has_bookmarked: bool


class BookmarkItemResponse(BaseModel):
    id: int
    target_type: str  # "article" or "snippet"
    target_id: int
    title: str
    description: Optional[str] = None
    author_name: str
    skill_name: Optional[str] = None
    detail_url: str
    extra_info: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class BookmarkListResponse(BaseModel):
    bookmarks: List[BookmarkItemResponse]
    total_count: int
