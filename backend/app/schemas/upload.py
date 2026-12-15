from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator


class UploadImageResponse(BaseModel):
    url: str
    relative_url: str
    filename: str
    original_name: str
    size: int
