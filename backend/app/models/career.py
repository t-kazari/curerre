from app.core.database import Base
from app.core.time import utc_now
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    desc,
    func,
)
from sqlalchemy.orm import relationship

from app.core.database import Base



class UserCareerProfile(Base):
    __tablename__ = "user_career_profile"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    company_name = Column(String(150), nullable=True)
    full_name = Column(String(100), nullable=True)
    full_name_kana = Column(String(100), nullable=True)
    initial = Column(String(20), nullable=True)
    employee_code = Column(String(50), nullable=True)
    gender = Column(String(30), nullable=True)
    birth_date = Column(Date, nullable=True)
    address_prefecture = Column(String(20), nullable=True)
    address_detail = Column(String(255), nullable=True)
    nearest_station = Column(String(100), nullable=True)
    education = Column(String(255), nullable=True)
    career_start_ym = Column(String(7), nullable=True)  # YYYY-MM
    self_pr = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", back_populates="career_profile")


class UserCareerSkill(Base):
    __tablename__ = "user_career_skill"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="SET NULL"), nullable=True, index=True)
    skill_name = Column(String(100), nullable=False)
    category_name = Column(String(100), nullable=True)
    experience_years = Column(Float, nullable=False, default=0.0)
    note = Column(String(255), nullable=True)
    is_visible = Column(Boolean, nullable=False, default=True)
    sort_order = Column(Integer, nullable=False, default=0)

    user = relationship("User", back_populates="career_skills")
    skill = relationship("Skill")


class UserProjectHistory(Base):
    __tablename__ = "user_project_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    source_assignment_id = Column(
        Integer,
        ForeignKey("project_assignment.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    sort_order = Column(Integer, nullable=False, default=0)
    start_ym = Column(String(7), nullable=False)  # YYYY-MM
    end_ym = Column(String(7), nullable=True)  # YYYY-MM (NULL = 現在)
    industry = Column(String(100), nullable=True)
    project_title = Column(String(150), nullable=True)
    project_summary = Column(Text, nullable=False)
    environment = Column(Text, nullable=True)
    languages_tools = Column(Text, nullable=True)
    role_name = Column(String(100), nullable=True)
    team_size = Column(String(50), nullable=True)
    phases = Column(String(255), nullable=True)  # JSON配列文字列またはカンマ区切り
    created_at = Column(DateTime, default=utc_now, nullable=False)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", back_populates="project_histories")
