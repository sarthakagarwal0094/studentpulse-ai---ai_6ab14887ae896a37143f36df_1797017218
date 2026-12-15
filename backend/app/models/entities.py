"""SQLAlchemy 2.0 ORM models matching Supabase PostgreSQL schema."""

import uuid
from datetime import datetime, timezone
from typing import Any, List, Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Institution(Base):
    __tablename__ = "institutions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    domain: Mapped[Optional[str]] = mapped_column(String(255))
    country: Mapped[str] = mapped_column(String(120), default="Global")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class AcademicProgram(Base):
    __tablename__ = "academic_programs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    degree_level: Mapped[str] = mapped_column(String(100), default="Undergraduate")
    department: Mapped[Optional[str]] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class Semester(Base):
    __tablename__ = "semesters"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    number: Mapped[int] = mapped_column(Integer, unique=True, nullable=False)
    label: Mapped[str] = mapped_column(String(80), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class CareerCategory(Base):
    __tablename__ = "career_categories"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(180), unique=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    icon_name: Mapped[str] = mapped_column(String(80), default="Briefcase")
    display_order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    job_roles: Mapped[List["JobRole"]] = relationship(back_populates="category", cascade="all, delete-orphan")


class JobRole(Base):
    __tablename__ = "job_roles"
    __table_args__ = (UniqueConstraint("category_id", "title", name="uq_job_role_category_title"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    category_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("career_categories.id", ondelete="CASCADE"), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    experience_level: Mapped[str] = mapped_column(String(120), default="Entry-Level / Graduate")
    demand_outlook: Mapped[str] = mapped_column(String(120), default="High Demand")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    category: Mapped["CareerCategory"] = relationship(back_populates="job_roles")
    skill_requirements: Mapped[List["JobRoleSkill"]] = relationship(back_populates="job_role", cascade="all, delete-orphan")


class Skill(Base):
    __tablename__ = "skills"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    skill_category: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class JobRoleSkill(Base):
    __tablename__ = "job_role_skills"
    __table_args__ = (UniqueConstraint("job_role_id", "skill_id", name="uq_job_role_skill"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    job_role_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("job_roles.id", ondelete="CASCADE"), nullable=False)
    skill_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    required_proficiency: Mapped[int] = mapped_column(Integer, nullable=False)
    industry_benchmark_score: Mapped[int] = mapped_column(Integer, nullable=False)
    importance_weight: Mapped[float] = mapped_column(Float, default=1.0)
    is_core: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    job_role: Mapped["JobRole"] = relationship(back_populates="skill_requirements")
    skill: Mapped["Skill"] = relationship()


class CompetencyDomain(Base):
    __tablename__ = "competency_domains"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(180), unique=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0)


class Competency(Base):
    __tablename__ = "competencies"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    domain_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("competency_domains.id", ondelete="CASCADE"), nullable=False)
    code: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(220), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(140), nullable=False)
    subcategory: Mapped[str] = mapped_column(String(140), nullable=False)
    required_proficiency_level: Mapped[str] = mapped_column(String(60), nullable=False)
    benchmark_score: Mapped[int] = mapped_column(Integer, nullable=False)
    industry_relevance: Mapped[float] = mapped_column(Float, default=0.85)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    domain: Mapped["CompetencyDomain"] = relationship()


class CompetencySkill(Base):
    __tablename__ = "competency_skills"
    __table_args__ = (UniqueConstraint("competency_id", "skill_id", name="uq_competency_skill"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    competency_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("competencies.id", ondelete="CASCADE"), nullable=False)
    skill_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    relevance_weight: Mapped[float] = mapped_column(Float, default=1.0)


class IndustryBenchmark(Base):
    __tablename__ = "industry_benchmarks"
    __table_args__ = (UniqueConstraint("job_role_id", "competency_id", name="uq_job_role_competency"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    job_role_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("job_roles.id", ondelete="CASCADE"), nullable=False)
    competency_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("competencies.id", ondelete="CASCADE"), nullable=False)
    skill_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("skills.id", ondelete="SET NULL"))
    expected_score: Mapped[int] = mapped_column(Integer, nullable=False)
    priority_tier: Mapped[str] = mapped_column(String(40), default="core")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class AcademicSubject(Base):
    __tablename__ = "academic_subjects"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    typical_code: Mapped[Optional[str]] = mapped_column(String(40))
    department: Mapped[str] = mapped_column(String(180), default="Computer Science & Engineering")
    description: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class CourseTopic(Base):
    __tablename__ = "course_topics"
    __table_args__ = (UniqueConstraint("academic_subject_id", "topic_name", name="uq_subject_topic"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    academic_subject_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("academic_subjects.id", ondelete="CASCADE"), nullable=False)
    topic_name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    week_number: Mapped[Optional[int]] = mapped_column(Integer)


class CourseSkillMapping(Base):
    __tablename__ = "course_skill_mappings"
    __table_args__ = (UniqueConstraint("academic_subject_id", "skill_id", name="uq_course_skill_mapping"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    academic_subject_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("academic_subjects.id", ondelete="CASCADE"), nullable=False)
    skill_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    relevance_strength: Mapped[float] = mapped_column(Float, default=0.8)
    coverage_depth: Mapped[str] = mapped_column(String(40), default="moderate")
    rationale: Mapped[Optional[str]] = mapped_column(Text)

    academic_subject: Mapped["AcademicSubject"] = relationship()
    skill: Mapped["Skill"] = relationship()


class Profile(Base):
    __tablename__ = "profiles"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    institution_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("institutions.id", ondelete="SET NULL"))
    institution_name: Mapped[Optional[str]] = mapped_column(String(255))
    academic_program_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("academic_programs.id", ondelete="SET NULL"))
    program_name: Mapped[Optional[str]] = mapped_column(String(255))
    specialization: Mapped[Optional[str]] = mapped_column(String(200))
    current_semester: Mapped[Optional[int]] = mapped_column(Integer)
    academic_year: Mapped[Optional[str]] = mapped_column(String(60))
    career_category_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("career_categories.id", ondelete="SET NULL"))
    job_role_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("job_roles.id", ondelete="SET NULL"))
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    avatar_url: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class StudentCourse(Base):
    __tablename__ = "student_courses"
    __table_args__ = (UniqueConstraint("student_id", "subject_name", "semester", name="uq_student_course_semester"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    academic_subject_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("academic_subjects.id", ondelete="SET NULL"))
    subject_name: Mapped[str] = mapped_column(String(200), nullable=False)
    subject_code: Mapped[Optional[str]] = mapped_column(String(40))
    semester: Mapped[int] = mapped_column(Integer, nullable=False)
    credits: Mapped[Optional[float]] = mapped_column(Float)
    description: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class AssessmentTemplate(Base):
    __tablename__ = "assessment_templates"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    job_role_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("job_roles.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=25)
    total_questions: Mapped[int] = mapped_column(Integer, default=15)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class AssessmentQuestion(Base):
    __tablename__ = "assessment_questions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    skill_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    competency_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("competencies.id", ondelete="SET NULL"))
    domain_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("competency_domains.id", ondelete="SET NULL"))
    question_type: Mapped[str] = mapped_column(String(40), default="mcq")
    difficulty: Mapped[str] = mapped_column(String(40), default="intermediate")
    prompt: Mapped[str] = mapped_column(Text, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    is_ai_generated: Mapped[bool] = mapped_column(Boolean, default=False)
    is_validated: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    options: Mapped[List["AssessmentOption"]] = relationship(
        back_populates="question",
        cascade="all, delete-orphan",
        order_by="AssessmentOption.sort_order",
    )
    skill: Mapped["Skill"] = relationship()


class AssessmentOption(Base):
    __tablename__ = "assessment_options"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    question_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("assessment_questions.id", ondelete="CASCADE"), nullable=False)
    option_label: Mapped[str] = mapped_column(String(10), nullable=False)
    option_text: Mapped[str] = mapped_column(Text, nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    question: Mapped["AssessmentQuestion"] = relationship(back_populates="options")


class StudentAssessment(Base):
    __tablename__ = "student_assessments"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    job_role_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("job_roles.id", ondelete="CASCADE"), nullable=False)
    template_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("assessment_templates.id", ondelete="SET NULL"))
    status: Mapped[str] = mapped_column(String(40), default="in_progress")
    overall_score: Mapped[Optional[float]] = mapped_column(Float)
    total_questions: Mapped[int] = mapped_column(Integer, default=0)
    correct_answers: Mapped[int] = mapped_column(Integer, default=0)
    question_ids: Mapped[List[str]] = mapped_column(JSON, default=list)
    domain_scores: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))


class AssessmentResponse(Base):
    __tablename__ = "assessment_responses"
    __table_args__ = (UniqueConstraint("assessment_id", "question_id", name="uq_assessment_response"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("student_assessments.id", ondelete="CASCADE"), nullable=False)
    question_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("assessment_questions.id", ondelete="CASCADE"), nullable=False)
    selected_option_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("assessment_options.id", ondelete="SET NULL"))
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False)
    time_spent_seconds: Mapped[int] = mapped_column(Integer, default=0)
    answered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class StudentSkillScore(Base):
    __tablename__ = "student_skill_scores"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    skill_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    assessment_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("student_assessments.id", ondelete="SET NULL"))
    score: Mapped[float] = mapped_column(Float, nullable=False)
    proficiency_level: Mapped[str] = mapped_column(String(60), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class SkillGapAnalysis(Base):
    __tablename__ = "skill_gap_analyses"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    job_role_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("job_roles.id", ondelete="CASCADE"), nullable=False)
    assessment_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("student_assessments.id", ondelete="SET NULL"))
    career_readiness_score: Mapped[float] = mapped_column(Float, nullable=False)
    curriculum_coverage_score: Mapped[float] = mapped_column(Float, default=0.0)
    strong_count: Mapped[int] = mapped_column(Integer, default=0)
    developing_count: Mapped[int] = mapped_column(Integer, default=0)
    needs_improvement_count: Mapped[int] = mapped_column(Integer, default=0)
    gap_details: Mapped[List[dict[str, Any]]] = mapped_column(JSON, default=list)
    ai_summary: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class LearningResource(Base):
    __tablename__ = "learning_resources"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    skill_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    provider: Mapped[str] = mapped_column(String(120), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(60), nullable=False)
    url: Mapped[str] = mapped_column(Text, nullable=False)
    difficulty: Mapped[str] = mapped_column(String(40), default="beginner")
    estimated_hours: Mapped[int] = mapped_column(Integer, default=6)
    is_free: Mapped[bool] = mapped_column(Boolean, default=True)


class LearningRoadmap(Base):
    __tablename__ = "learning_roadmaps"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    job_role_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("job_roles.id", ondelete="CASCADE"), nullable=False)
    gap_analysis_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("skill_gap_analyses.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    ai_overview: Mapped[Optional[str]] = mapped_column(Text)
    completion_percentage: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    tasks: Mapped[List["RoadmapTask"]] = relationship(
        back_populates="roadmap",
        cascade="all, delete-orphan",
        order_by="RoadmapTask.sort_order",
    )


class RoadmapTask(Base):
    __tablename__ = "roadmap_tasks"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    roadmap_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("learning_roadmaps.id", ondelete="CASCADE"), nullable=False)
    student_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    skill_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    horizon: Mapped[str] = mapped_column(String(40), nullable=False)
    priority: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    current_proficiency: Mapped[float] = mapped_column(Float, default=0.0)
    target_proficiency: Mapped[float] = mapped_column(Float, default=80.0)
    estimated_hours: Mapped[int] = mapped_column(Integer, default=10)
    activities: Mapped[List[str]] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(40), default="pending")
    progress_percentage: Mapped[int] = mapped_column(Integer, default=0)
    covered_by_curriculum: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    roadmap: Mapped["LearningRoadmap"] = relationship(back_populates="tasks")
    skill: Mapped["Skill"] = relationship()


class AIExplanationCache(Base):
    __tablename__ = "ai_explanation_cache"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    cache_key: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    context_type: Mapped[str] = mapped_column(String(80), nullable=False)
    response_text: Mapped[str] = mapped_column(Text, nullable=False)
    model_name: Mapped[Optional[str]] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class MockInterview(Base):
    __tablename__ = "mock_interviews"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    job_role_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("job_roles.id", ondelete="CASCADE"), nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="in_progress")
    total_questions: Mapped[int] = mapped_column(Integer, default=5)
    overall_score: Mapped[Optional[float]] = mapped_column(Float)
    technical_score: Mapped[Optional[float]] = mapped_column(Float)
    communication_score: Mapped[Optional[float]] = mapped_column(Float)
    ai_summary: Mapped[Optional[str]] = mapped_column(Text)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    turns: Mapped[List["MockInterviewTurn"]] = relationship(
        back_populates="interview",
        cascade="all, delete-orphan",
        order_by="MockInterviewTurn.turn_number",
    )


class MockInterviewTurn(Base):
    __tablename__ = "mock_interview_turns"
    __table_args__ = (UniqueConstraint("interview_id", "turn_number", name="uq_mock_interview_turn"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    interview_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("mock_interviews.id", ondelete="CASCADE"), nullable=False)
    turn_number: Mapped[int] = mapped_column(Integer, nullable=False)
    skill_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("skills.id", ondelete="SET NULL"))
    skill_name: Mapped[str] = mapped_column(String(160), nullable=False)
    difficulty: Mapped[str] = mapped_column(String(40), default="intermediate")
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    transcript_text: Mapped[Optional[str]] = mapped_column(Text)
    audio_duration_seconds: Mapped[Optional[float]] = mapped_column(Float)
    transcription_model: Mapped[Optional[str]] = mapped_column(String(80))
    technical_accuracy: Mapped[Optional[float]] = mapped_column(Float)
    clarity_score: Mapped[Optional[float]] = mapped_column(Float)
    completeness_score: Mapped[Optional[float]] = mapped_column(Float)
    turn_score: Mapped[Optional[float]] = mapped_column(Float)
    strengths: Mapped[List[str]] = mapped_column(JSON, default=list)
    improvements: Mapped[List[str]] = mapped_column(JSON, default=list)
    ai_feedback: Mapped[Optional[str]] = mapped_column(Text)
    evaluation_source: Mapped[Optional[str]] = mapped_column(String(60))
    answered_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    interview: Mapped["MockInterview"] = relationship(back_populates="turns")


class CollegeExamFormat(Base):
    __tablename__ = "college_exam_formats"
    __table_args__ = (UniqueConstraint("student_id", "name", name="uq_student_exam_format_name"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    components: Mapped[List[dict[str, Any]]] = mapped_column(JSON, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class StudentSubjectMark(Base):
    __tablename__ = "student_subject_marks"
    __table_args__ = (UniqueConstraint("student_course_id", "component_code", name="uq_course_component_mark"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    student_course_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("student_courses.id", ondelete="CASCADE"), nullable=False)
    exam_format_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("college_exam_formats.id", ondelete="SET NULL"))
    component_code: Mapped[str] = mapped_column(String(40), nullable=False)
    component_name: Mapped[str] = mapped_column(String(120), nullable=False)
    marks_obtained: Mapped[float] = mapped_column(Float, nullable=False)
    max_marks: Mapped[float] = mapped_column(Float, nullable=False)
    weight_percentage: Mapped[float] = mapped_column(Float, nullable=False)
    remarks: Mapped[Optional[str]] = mapped_column(Text)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class StudentProjectEvaluation(Base):
    __tablename__ = "student_project_evaluations"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    job_role_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid, ForeignKey("job_roles.id", ondelete="SET NULL"))
    github_url: Mapped[str] = mapped_column(Text, nullable=False)
    repo_owner: Mapped[str] = mapped_column(String(120), nullable=False)
    repo_name: Mapped[str] = mapped_column(String(180), nullable=False)
    default_branch: Mapped[Optional[str]] = mapped_column(String(100))
    repo_description: Mapped[Optional[str]] = mapped_column(Text)
    readme_excerpt: Mapped[Optional[str]] = mapped_column(Text)
    readme_found: Mapped[bool] = mapped_column(Boolean, default=False)
    total_files_scanned: Mapped[int] = mapped_column(Integer, default=0)
    extension_breakdown: Mapped[dict[str, int]] = mapped_column(JSON, default=dict)
    detected_tech_stack: Mapped[List[str]] = mapped_column(JSON, default=list)
    matched_role_skills: Mapped[List[str]] = mapped_column(JSON, default=list)
    project_score: Mapped[float] = mapped_column(Float, nullable=False)
    documentation_score: Mapped[float] = mapped_column(Float, nullable=False)
    architecture_score: Mapped[float] = mapped_column(Float, nullable=False)
    role_alignment_score: Mapped[float] = mapped_column(Float, nullable=False)
    judgment_tier: Mapped[str] = mapped_column(String(80), nullable=False)
    ai_summary: Mapped[Optional[str]] = mapped_column(Text)
    strengths: Mapped[List[str]] = mapped_column(JSON, default=list)
    recommendations: Mapped[List[str]] = mapped_column(JSON, default=list)
    evaluation_source: Mapped[Optional[str]] = mapped_column(String(60))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
