"""Pydantic v2 request and response schemas across all StudentPulse AI API routers."""

import uuid
from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, Field, field_validator


# ---------------------------------------------------------------------------
# Profile & Onboarding
# ---------------------------------------------------------------------------

class CourseCreateRequest(BaseModel):
    subject_name: str = Field(..., min_length=2, max_length=200)
    subject_code: Optional[str] = Field(default=None, max_length=40)
    semester: int = Field(..., ge=1, le=12)
    credits: Optional[float] = Field(default=None, ge=0.5, le=20.0)
    description: Optional[str] = Field(default=None, max_length=800)
    academic_subject_id: Optional[uuid.UUID] = None


class CourseUpdateRequest(BaseModel):
    subject_name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    subject_code: Optional[str] = Field(default=None, max_length=40)
    semester: Optional[int] = Field(default=None, ge=1, le=12)
    credits: Optional[float] = Field(default=None, ge=0.5, le=20.0)
    description: Optional[str] = Field(default=None, max_length=800)
    academic_subject_id: Optional[uuid.UUID] = None


class CourseResponse(BaseModel):
    id: uuid.UUID
    subject_name: str
    subject_code: Optional[str]
    semester: int
    credits: Optional[float]
    description: Optional[str]
    academic_subject_id: Optional[uuid.UUID]
    created_at: datetime


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    institution_name: Optional[str] = Field(default=None, max_length=255)
    program_name: Optional[str] = Field(default=None, max_length=255)
    specialization: Optional[str] = Field(default=None, max_length=200)
    current_semester: Optional[int] = Field(default=None, ge=1, le=12)
    academic_year: Optional[str] = Field(default=None, max_length=60)
    career_category_id: Optional[uuid.UUID] = None
    job_role_id: Optional[uuid.UUID] = None
    onboarding_completed: Optional[bool] = None


class OnboardingCompleteRequest(BaseModel):
    institution_name: str = Field(..., min_length=2, max_length=255)
    program_name: str = Field(..., min_length=2, max_length=255)
    specialization: Optional[str] = Field(default=None, max_length=200)
    current_semester: int = Field(..., ge=1, le=12)
    academic_year: str = Field(..., min_length=2, max_length=60)
    career_category_id: uuid.UUID
    job_role_id: uuid.UUID
    courses: List[CourseCreateRequest] = Field(..., min_length=1)


class ProfileResponse(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str
    institution_name: Optional[str]
    program_name: Optional[str]
    specialization: Optional[str]
    current_semester: Optional[int]
    academic_year: Optional[str]
    career_category_id: Optional[uuid.UUID]
    career_category_name: Optional[str] = None
    job_role_id: Optional[uuid.UUID]
    job_role_title: Optional[str] = None
    onboarding_completed: bool
    avatar_url: Optional[str] = None
    courses: List[CourseResponse] = []


# ---------------------------------------------------------------------------
# Careers, Job Roles, Skills & Competencies
# ---------------------------------------------------------------------------

class CareerCategoryResponse(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    description: str
    icon_name: str
    role_count: int = 0


class JobRoleSkillItem(BaseModel):
    skill_id: uuid.UUID
    slug: str
    name: str
    description: str
    skill_category: str
    required_proficiency: int
    industry_benchmark_score: int
    importance_weight: float
    is_core: bool


class JobRoleResponse(BaseModel):
    id: uuid.UUID
    category_id: uuid.UUID
    category_name: Optional[str] = None
    slug: str
    title: str
    description: str
    experience_level: str
    demand_outlook: str
    skill_count: int = 0


class JobRoleDetailResponse(JobRoleResponse):
    skills: List[JobRoleSkillItem] = []


class SkillResponse(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    description: str
    skill_category: str


class SkillDetailResponse(SkillResponse):
    competency_count: int = 0
    resources: List["RoadmapResourceItem"] = []


class IndustryBenchmarkItemResponse(BaseModel):
    id: uuid.UUID
    job_role_id: uuid.UUID
    job_role_title: str
    competency_id: uuid.UUID
    competency_code: str
    competency_name: str
    domain_name: str
    skill_id: Optional[uuid.UUID] = None
    skill_name: Optional[str] = None
    expected_score: int
    priority_tier: str


class CompetencyDomainSummary(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    description: str
    competency_count: int


class CompetencyItemResponse(BaseModel):
    id: uuid.UUID
    code: str
    domain_id: uuid.UUID
    domain_name: str
    name: str
    description: str
    category: str
    subcategory: str
    required_proficiency_level: str
    benchmark_score: int
    industry_relevance: float


# ---------------------------------------------------------------------------
# Assessments
# ---------------------------------------------------------------------------

class AssessmentStartRequest(BaseModel):
    job_role_id: Optional[uuid.UUID] = None
    question_count: int = Field(default=12, ge=5, le=30)
    include_ai_question: bool = False


class AssessmentOptionPublic(BaseModel):
    id: uuid.UUID
    option_label: str
    option_text: str


class AssessmentQuestionPublic(BaseModel):
    id: uuid.UUID
    skill_id: uuid.UUID
    skill_name: str
    difficulty: str
    question_type: str
    prompt: str
    options: List[AssessmentOptionPublic]


class AssessmentSessionResponse(BaseModel):
    assessment_id: uuid.UUID
    job_role_id: uuid.UUID
    job_role_title: str
    status: str
    total_questions: int
    started_at: datetime
    questions: List[AssessmentQuestionPublic]


class AnswerSubmissionItem(BaseModel):
    question_id: uuid.UUID
    selected_option_id: uuid.UUID
    time_spent_seconds: int = Field(default=0, ge=0, le=3600)


class AssessmentSubmitRequest(BaseModel):
    answers: List[AnswerSubmissionItem] = Field(..., min_length=1)

    @field_validator("answers")
    @classmethod
    def ensure_unique_questions(cls, value: List[AnswerSubmissionItem]) -> List[AnswerSubmissionItem]:
        seen = set()
        for ans in value:
            if ans.question_id in seen:
                raise ValueError(f"Duplicate answer submitted for question {ans.question_id}")
            seen.add(ans.question_id)
        return value


class SkillScoreResponse(BaseModel):
    skill_id: str
    skill_name: str
    score: float
    proficiency_level: str
    questions_answered: int
    correct_count: int


class QuestionReviewItem(BaseModel):
    question_id: uuid.UUID
    skill_id: uuid.UUID
    skill_name: str
    difficulty: str
    question_type: str
    prompt: str
    selected_option_id: Optional[uuid.UUID] = None
    selected_option_label: Optional[str] = None
    selected_option_text: Optional[str] = None
    correct_option_id: Optional[uuid.UUID] = None
    correct_option_label: Optional[str] = None
    correct_option_text: Optional[str] = None
    is_correct: bool
    explanation: str
    time_spent_seconds: int = 0


class AssessmentResultResponse(BaseModel):
    assessment_id: uuid.UUID
    job_role_id: uuid.UUID
    job_role_title: str
    status: str
    overall_score: float
    total_questions: int
    correct_answers: int
    skill_scores: List[SkillScoreResponse]
    domain_scores: Dict[str, float]
    strongest_skills: List[str]
    weakest_skills: List[str]
    previous_score: Optional[float] = None
    score_delta: Optional[float] = None
    question_reviews: List[QuestionReviewItem] = []
    completed_at: datetime


class AssessmentHistoryItem(BaseModel):
    assessment_id: uuid.UUID
    job_role_id: uuid.UUID
    job_role_title: str
    overall_score: Optional[float]
    total_questions: int
    correct_answers: int
    status: str
    started_at: datetime
    completed_at: Optional[datetime]


# ---------------------------------------------------------------------------
# Skill Gap Analysis, Curriculum Mapping, Roadmap & Analytics
# ---------------------------------------------------------------------------

class SkillGapItemResponse(BaseModel):
    skill_id: str
    skill_name: str
    skill_category: str
    student_score: float
    industry_benchmark: float
    gap: float
    weighted_gap_priority: float
    importance_weight: float
    is_core: bool
    classification: str
    covered_by_curriculum: bool


class SkillGapAnalysisResponse(BaseModel):
    analysis_id: uuid.UUID
    job_role_id: uuid.UUID
    job_role_title: str
    career_readiness_score: float
    curriculum_coverage_score: float
    strong_count: int
    developing_count: int
    needs_improvement_count: int
    items: List[SkillGapItemResponse]
    ai_explanation: str
    ai_source: str
    created_at: datetime


class CurriculumAlignmentResponse(BaseModel):
    job_role_id: uuid.UUID
    job_role_title: str
    curriculum_coverage_score: float
    total_required_skills: int
    covered_skills_count: int
    uncovered_skills_count: int
    mastered_skills_count: int
    course_matches: List[dict]
    covered_skills: List[dict]
    uncovered_skills: List[dict]
    ai_explanation: str
    ai_source: str


class RoadmapTaskUpdateRequest(BaseModel):
    status: Optional[str] = Field(default=None, pattern="^(pending|in_progress|completed)$")
    progress_percentage: Optional[int] = Field(default=None, ge=0, le=100)


class RoadmapResourceItem(BaseModel):
    title: str
    provider: str
    resource_type: str
    url: str
    difficulty: str
    estimated_hours: int
    is_free: bool


class RoadmapTaskResponse(BaseModel):
    id: uuid.UUID
    skill_id: uuid.UUID
    skill_name: str
    horizon: str
    priority: str
    title: str
    description: Optional[str]
    current_proficiency: float
    target_proficiency: float
    estimated_hours: int
    activities: List[str]
    status: str
    progress_percentage: int
    covered_by_curriculum: bool
    resources: List[RoadmapResourceItem] = []


class LearningRoadmapResponse(BaseModel):
    roadmap_id: uuid.UUID
    job_role_id: uuid.UUID
    job_role_title: str
    title: str
    ai_overview: str
    completion_percentage: float
    total_tasks: int
    completed_tasks: int
    tasks: List[RoadmapTaskResponse]
    updated_at: datetime


class SkillGapHistoryItem(BaseModel):
    analysis_id: uuid.UUID
    job_role_id: uuid.UUID
    job_role_title: str
    career_readiness_score: float
    curriculum_coverage_score: float
    strong_count: int
    developing_count: int
    needs_improvement_count: int
    created_at: datetime


class SkillProgressPoint(BaseModel):
    recorded_at: datetime
    score: float
    proficiency_level: str
    assessment_id: Optional[uuid.UUID] = None


class SkillProgressSeries(BaseModel):
    skill_id: uuid.UUID
    skill_name: str
    latest_score: float
    delta_from_first: float
    points: List[SkillProgressPoint]


class DashboardAnalyticsResponse(BaseModel):
    student_name: str
    current_semester: Optional[int]
    academic_year: Optional[str]
    institution_name: Optional[str]
    program_name: Optional[str]
    job_role_id: Optional[uuid.UUID]
    job_role_title: Optional[str]
    career_readiness_score: float
    curriculum_coverage_score: float
    assessments_completed: int
    skills_to_improve: int
    strong_skills_count: int
    roadmap_completion_percentage: float
    total_competencies_catalog: int
    core_domains_count: int
    strongest_skills: List[dict]
    weakest_skills: List[dict]
    skill_comparison: List[dict]
    domain_performance: List[dict]
    assessment_trend: List[dict]
    immediate_roadmap_tasks: List[RoadmapTaskResponse]
    recent_activity: List[dict]


# ---------------------------------------------------------------------------
# Voice Mock Interviews (Groq Whisper + AI Evaluation)
# ---------------------------------------------------------------------------

class MockInterviewStartRequest(BaseModel):
    job_role_id: Optional[uuid.UUID] = None
    question_count: int = Field(default=5, ge=3, le=8)


class WhisperTranscriptionResponse(BaseModel):
    turn_id: uuid.UUID
    transcript_text: str
    audio_duration_seconds: Optional[float] = None
    transcription_model: str


class MockInterviewEvaluateRequest(BaseModel):
    transcript_text: str = Field(..., min_length=2, max_length=6000)
    audio_duration_seconds: Optional[float] = Field(default=None, ge=0, le=3600)
    transcription_model: Optional[str] = Field(default=None, max_length=80)


class MockInterviewTurnResponse(BaseModel):
    id: uuid.UUID
    turn_number: int
    skill_id: Optional[uuid.UUID] = None
    skill_name: str
    difficulty: str
    question_text: str
    transcript_text: Optional[str] = None
    audio_duration_seconds: Optional[float] = None
    transcription_model: Optional[str] = None
    technical_accuracy: Optional[float] = None
    clarity_score: Optional[float] = None
    completeness_score: Optional[float] = None
    turn_score: Optional[float] = None
    strengths: List[str] = []
    improvements: List[str] = []
    ai_feedback: Optional[str] = None
    evaluation_source: Optional[str] = None
    answered_at: Optional[datetime] = None


class MockInterviewSessionResponse(BaseModel):
    interview_id: uuid.UUID
    job_role_id: uuid.UUID
    job_role_title: str
    status: str
    total_questions: int
    answered_count: int
    overall_score: Optional[float] = None
    technical_score: Optional[float] = None
    communication_score: Optional[float] = None
    ai_summary: Optional[str] = None
    started_at: datetime
    completed_at: Optional[datetime] = None
    turns: List[MockInterviewTurnResponse] = []


class MockInterviewHistoryItem(BaseModel):
    interview_id: uuid.UUID
    job_role_title: str
    status: str
    total_questions: int
    overall_score: Optional[float] = None
    technical_score: Optional[float] = None
    communication_score: Optional[float] = None
    started_at: datetime
    completed_at: Optional[datetime] = None


# ---------------------------------------------------------------------------
# College Exam Formats & Subject Marks Judging
# ---------------------------------------------------------------------------

class ExamComponentSchema(BaseModel):
    code: str = Field(..., min_length=1, max_length=24)
    name: str = Field(..., min_length=2, max_length=120)
    max_marks: float = Field(..., gt=0, le=1000)
    weight_percentage: float = Field(..., gt=0, le=100)


class ExamFormatCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    components: List[ExamComponentSchema] = Field(..., min_length=1, max_length=10)
    set_active: bool = True

    @field_validator("components")
    @classmethod
    def validate_weights_and_codes(cls, value: List[ExamComponentSchema]) -> List[ExamComponentSchema]:
        seen = set()
        total_weight = 0.0
        for comp in value:
            code = comp.code.strip().upper()
            if code in seen:
                raise ValueError(f"Duplicate exam component code: {code}")
            seen.add(code)
            total_weight += comp.weight_percentage
        if abs(total_weight - 100.0) > 0.5:
            raise ValueError(f"Component weights must sum to 100% (currently {total_weight:.1f}%).")
        return value


class ExamFormatResponse(BaseModel):
    id: uuid.UUID
    name: str
    components: List[ExamComponentSchema]
    is_active: bool
    created_at: datetime


class SubjectMarkEntryRequest(BaseModel):
    component_code: str = Field(..., min_length=1, max_length=40)
    component_name: str = Field(..., min_length=2, max_length=120)
    marks_obtained: float = Field(..., ge=0, le=1000)
    max_marks: float = Field(..., gt=0, le=1000)
    weight_percentage: float = Field(..., gt=0, le=100)
    remarks: Optional[str] = Field(default=None, max_length=400)


class CourseMarksUpsertRequest(BaseModel):
    exam_format_id: Optional[uuid.UUID] = None
    marks: List[SubjectMarkEntryRequest] = Field(..., min_length=1)


class EvaluatedComponentMarkResponse(BaseModel):
    component_code: str
    component_name: str
    marks_obtained: float
    max_marks: float
    weight_percentage: float
    percentage: float
    remarks: Optional[str] = None


class SubjectKnowledgeSummaryResponse(BaseModel):
    course_id: uuid.UUID
    subject_name: str
    subject_code: Optional[str] = None
    semester: int
    weighted_score: float
    evaluation_completeness_pct: float
    judgment_tier: str
    trend: str
    components: List[EvaluatedComponentMarkResponse]
    mapped_skills: List[str]
    advisory_note: str


class AcademicMarksOverviewResponse(BaseModel):
    active_format: ExamFormatResponse
    overall_academic_score: float
    graded_subjects_count: int
    total_subjects_count: int
    strong_subjects_count: int
    at_risk_subjects_count: int
    subjects: List[SubjectKnowledgeSummaryResponse]


# ---------------------------------------------------------------------------
# GitHub Project Evaluations
# ---------------------------------------------------------------------------

class ProjectEvaluateRequest(BaseModel):
    github_url: str = Field(..., min_length=10, max_length=500)
    job_role_id: Optional[uuid.UUID] = None


class ProjectEvaluationResponse(BaseModel):
    id: uuid.UUID
    job_role_id: Optional[uuid.UUID] = None
    job_role_title: Optional[str] = None
    github_url: str
    repo_owner: str
    repo_name: str
    default_branch: Optional[str] = None
    repo_description: Optional[str] = None
    readme_excerpt: Optional[str] = None
    readme_found: bool
    total_files_scanned: int
    extension_breakdown: Dict[str, int]
    detected_tech_stack: List[str]
    matched_role_skills: List[str]
    project_score: float
    documentation_score: float
    architecture_score: float
    role_alignment_score: float
    judgment_tier: str
    ai_summary: str
    strengths: List[str]
    recommendations: List[str]
    evaluation_source: str
    created_at: datetime


SkillDetailResponse.model_rebuild()
