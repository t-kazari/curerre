from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator


class StudyGroupMemberResponse(BaseModel):
    id: int
    user_id: int
    user_name: str
    role: str
    department: Optional[str] = None
    joined_at: datetime


class StudyGroupCreate(BaseModel):
    name: str
    description: str
    category_id: Optional[int] = None
    icon_name: Optional[str] = "users"


class StudyGroupSummaryResponse(BaseModel):
    id: int
    name: str
    description: str
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    leader_id: int
    leader_name: str
    icon_name: str
    member_count: int
    is_member: bool = False
    is_leader: bool = False
    upcoming_event_count: int = 0
    created_at: datetime


class StudyEventParticipantResponse(BaseModel):
    id: int
    user_id: int
    user_name: str
    department: Optional[str] = None
    registered_at: datetime


class StudyEventCreate(BaseModel):
    title: str
    description: str
    event_type: str = "study"  # study, workshop, lt, reading, exam
    group_id: Optional[int] = None
    start_time: datetime
    end_time: datetime
    location_type: str = "online"  # online, offline, hybrid
    location_url: Optional[str] = None
    capacity: Optional[int] = None
    skill_id: Optional[int] = None


class StudyEventResponse(BaseModel):
    id: int
    title: str
    description: str
    event_type: str
    group_id: Optional[int] = None
    group_name: Optional[str] = None
    organizer_id: int
    organizer_name: str
    start_time: datetime
    end_time: datetime
    location_type: str
    location_url: Optional[str] = None
    capacity: Optional[int] = None
    skill_id: Optional[int] = None
    skill_name: Optional[str] = None
    status: str = "upcoming"
    completed_at: Optional[datetime] = None
    participant_count: int
    is_participating: bool = False
    is_organizer: bool = False
    is_full: bool = False
    participants: List[StudyEventParticipantResponse] = []
    created_at: datetime


class StudyEventCompleteResponse(BaseModel):
    event_id: int
    status: str
    organizer_id: int
    organizer_name: str
    organizer_points_added: int
    participant_points_added: int
    participants_updated_count: int
    badge_awarded_to_organizer: Optional[str] = None
    message: str


class StudyGroupDetailResponse(StudyGroupSummaryResponse):
    members: List[StudyGroupMemberResponse] = []
    events: List[StudyEventResponse] = []
