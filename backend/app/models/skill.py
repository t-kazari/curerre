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



class JobType(Base):
    __tablename__ = "job_type"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False, unique=True)
    description = Column(Text, nullable=True)

    users = relationship("User", back_populates="target_job_type")
    benchmarks = relationship("JobTypeSkill", back_populates="job_type", cascade="all, delete-orphan")


class JobTypeSkill(Base):
    __tablename__ = "job_type_skill"
    __table_args__ = (
        UniqueConstraint("job_type_id", "skill_id", name="uq_job_type_skill"),
    )

    id = Column(Integer, primary_key=True, index=True)
    job_type_id = Column(Integer, ForeignKey("job_type.id", ondelete="CASCADE"), nullable=False)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False)
    target_level = Column(Integer, nullable=False, default=3)  # 1-5

    job_type = relationship("JobType", back_populates="benchmarks")
    skill = relationship("Skill", back_populates="job_benchmarks")


class SkillCategory(Base):
    __tablename__ = "skill_category"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False, unique=True)
    sort_order = Column(Integer, default=0)

    skills = relationship("Skill", back_populates="category", cascade="all, delete-orphan")


class Skill(Base):
    __tablename__ = "skill"

    id = Column(Integer, primary_key=True, index=True)
    category_id = Column(Integer, ForeignKey("skill_category.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)

    category = relationship("SkillCategory", back_populates="skills")
    items = relationship("SkillItem", back_populates="skill", cascade="all, delete-orphan")
    thresholds = relationship("SkillThreshold", back_populates="skill", cascade="all, delete-orphan")
    user_skills = relationship("UserSkill", back_populates="skill", cascade="all, delete-orphan")
    job_benchmarks = relationship("JobTypeSkill", back_populates="skill", cascade="all, delete-orphan")
    articles = relationship("Article", back_populates="skill")
    code_snippets = relationship("CodeSnippet", back_populates="skill")


class SkillItem(Base):
    __tablename__ = "skill_item"

    id = Column(Integer, primary_key=True, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    point = Column(Integer, nullable=False, default=1)

    skill = relationship("Skill", back_populates="items")
    user_skill_items = relationship("UserSkillItem", back_populates="skill_item", cascade="all, delete-orphan")


class SkillThreshold(Base):
    __tablename__ = "skill_threshold"
    __table_args__ = (
        UniqueConstraint("skill_id", "level", name="uq_skill_threshold_level"),
    )

    id = Column(Integer, primary_key=True, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False)
    level = Column(Integer, nullable=False)  # 1 to 5
    min_point = Column(Integer, nullable=False)
    max_point = Column(Integer, nullable=False)

    skill = relationship("Skill", back_populates="thresholds")


class UserSkillItem(Base):
    __tablename__ = "user_skill_item"
    __table_args__ = (
        UniqueConstraint("user_id", "skill_item_id", name="uq_user_skill_item"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    skill_item_id = Column(Integer, ForeignKey("skill_item.id", ondelete="CASCADE"), nullable=False)

    user = relationship("User", back_populates="user_skill_items")
    skill_item = relationship("SkillItem", back_populates="user_skill_items")


class UserSkill(Base):
    __tablename__ = "user_skill"
    __table_args__ = (
        UniqueConstraint("user_id", "skill_id", name="uq_user_skill"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False)
    total_point = Column(Integer, nullable=False, default=0)
    level = Column(Integer, nullable=False, default=1)
    endorsed_level = Column(Integer, nullable=True)
    endorsed_by_id = Column(Integer, ForeignKey("app_user.id", ondelete="SET NULL"), nullable=True)
    endorsed_at = Column(DateTime, nullable=True)
    endorsement_note = Column(Text, nullable=True)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", foreign_keys=[user_id], back_populates="user_skills")
    endorsed_by = relationship("User", foreign_keys=[endorsed_by_id])
    skill = relationship("Skill", back_populates="user_skills")


class Certification(Base):
    __tablename__ = "certification"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False, unique=True)
    issuer = Column(String(150), nullable=True)

    user_certifications = relationship("UserCertification", back_populates="certification", cascade="all, delete-orphan")


class UserCertification(Base):
    __tablename__ = "user_certification"
    __table_args__ = (
        UniqueConstraint("user_id", "certification_id", name="uq_user_certification"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False)
    certification_id = Column(Integer, ForeignKey("certification.id", ondelete="CASCADE"), nullable=False)
    acquired_date = Column(Date, nullable=True)

    user = relationship("User", back_populates="user_certifications")
    certification = relationship("Certification", back_populates="user_certifications")


class UserSkillHistory(Base):
    __tablename__ = "user_skill_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skill.id", ondelete="CASCADE"), nullable=False, index=True)
    previous_level = Column(Integer, nullable=False)
    new_level = Column(Integer, nullable=False)
    previous_point = Column(Integer, nullable=False)
    new_point = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)
