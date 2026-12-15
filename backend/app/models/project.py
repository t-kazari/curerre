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
    true,
)
from sqlalchemy.orm import relationship

from app.core.database import Base



class ClientAccount(Base):
    __tablename__ = "client_account"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), unique=True, nullable=False)
    importance = Column(String(10), nullable=False, default="B")  # S, A, B, C
    industry = Column(String(100), nullable=True)
    is_inhouse = Column(Boolean, nullable=False, default=False)
    sales_owner_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    location = Column(String(150), nullable=True)
    website_url = Column(String(255), nullable=True)
    description = Column(Text, nullable=True)
    internal_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)

    sales_owner = relationship("User", foreign_keys=[sales_owner_id])
    projects = relationship("Project", back_populates="account", cascade="all, delete-orphan")


class Project(Base):
    __tablename__ = "project"

    id = Column(Integer, primary_key=True, index=True)
    account_id = Column(Integer, ForeignKey("client_account.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(150), nullable=False)
    client_name = Column(String(150), nullable=True)  # account.name と同期（DB互換維持）
    industry = Column(String(100), nullable=True)
    importance = Column(String(10), nullable=False, default="B")  # S, A, B, C
    status = Column(String(20), nullable=False, default="active")  # planned, active, on_hold, completed
    contract_type = Column(String(30), nullable=False, default="ses")  # ses, dispatch, contract, inhouse, other
    work_style = Column(String(20), nullable=False, default="hybrid")  # onsite, remote, hybrid, inhouse
    location = Column(String(150), nullable=True)
    start_date = Column(Date, nullable=True)
    end_date = Column(Date, nullable=True)
    contract_amount = Column(Integer, nullable=True)  # 案件全体の受注額/予算 (円)
    sales_owner_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    manager_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    custom_technologies = Column(Text, nullable=True)  # JSON配列文字列
    environment = Column(Text, nullable=True)
    description = Column(Text, nullable=True)
    internal_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)

    account = relationship("ClientAccount", back_populates="projects")
    sales_owner = relationship("User", foreign_keys=[sales_owner_id])
    manager = relationship("User", foreign_keys=[manager_id])
    project_skills = relationship("ProjectSkill", back_populates="project", cascade="all, delete-orphan")
    assignments = relationship(
        "ProjectAssignment",
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="desc(ProjectAssignment.start_date)",
    )


class ProjectSkill(Base):
    __tablename__ = "project_skill"
    __table_args__ = (
        UniqueConstraint("project_id", "skill_id", name="uq_project_skill"),
    )

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("project.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False, index=True)
    required_level = Column(Integer, nullable=False, default=1, server_default="1")
    is_mandatory = Column(Boolean, nullable=False, default=True, server_default=true())

    project = relationship("Project", back_populates="project_skills")
    skill = relationship("Skill")


class ProjectAssignment(Base):
    __tablename__ = "project_assignment"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("project.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="active")  # planned, active, ended
    allocation_percentage = Column(Integer, nullable=False, default=100)
    role_name = Column(String(100), nullable=True)
    phases = Column(String(255), nullable=True)  # JSON配列文字列
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=True)
    billing_unit_price = Column(Integer, nullable=True)  # 月額請求単価 (円)
    cost_unit_price = Column(Integer, nullable=True)  # 月額想定原価 (円)
    work_memo = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)

    project = relationship("Project", back_populates="assignments")
    user = relationship("User", back_populates="project_assignments")
