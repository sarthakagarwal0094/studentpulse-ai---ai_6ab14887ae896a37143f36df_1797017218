"""Shared backend orchestration combining database queries, Python algorithms, and selective AI."""

from typing import Dict, List, Optional, Tuple
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.algorithms.curriculum_mapping import (
    CanonicalSubjectCatalogEntry,
    CourseSkillEdge,
    CurriculumAlignmentReport,
    EnrolledCourseInput,
    RoleSkillTarget,
    compute_curriculum_alignment,
)
from app.algorithms.gap_analysis import GapAnalysisResult, SkillRequirementInput, calculate_skill_gaps
from app.core.config import Settings
from app.models.entities import (
    AcademicSubject,
    CourseSkillMapping,
    JobRole,
    JobRoleSkill,
    Profile,
    Skill,
    StudentAssessment,
    StudentCourse,
    StudentSkillScore,
)


def get_latest_student_skill_scores(db: Session, student_id) -> Dict[str, float]:
    """Return the student's most recent verified score (0-100) for each skill_id."""
    rows = db.scalars(
        select(StudentSkillScore)
        .where(StudentSkillScore.student_id == student_id)
        .order_by(StudentSkillScore.recorded_at.desc())
    ).all()

    latest: Dict[str, float] = {}
    for row in rows:
        sid = str(row.skill_id)
        if sid not in latest:
            latest[sid] = float(row.score)
    return latest


def run_curriculum_alignment_for_student(
    db: Session,
    profile: Profile,
    role: JobRole,
    latest_scores: Optional[Dict[str, float]] = None,
) -> CurriculumAlignmentReport:
    """Execute deterministic curriculum-to-career alignment against the database."""
    if latest_scores is None:
        latest_scores = get_latest_student_skill_scores(db, profile.id)

    enrolled = db.scalars(
        select(StudentCourse)
        .where(StudentCourse.student_id == profile.id)
        .order_by(StudentCourse.semester.asc(), StudentCourse.subject_name.asc())
    ).all()
    enrolled_inputs = [
        EnrolledCourseInput(
            course_id=str(c.id),
            subject_name=c.subject_name,
            subject_code=c.subject_code,
            semester=c.semester,
            academic_subject_id=str(c.academic_subject_id) if c.academic_subject_id else None,
        )
        for c in enrolled
    ]

    subjects = db.scalars(select(AcademicSubject)).all()
    catalog = [
        CanonicalSubjectCatalogEntry(
            academic_subject_id=str(s.id),
            name=s.name,
            slug=s.slug,
            typical_code=s.typical_code,
        )
        for s in subjects
    ]
    subject_names = {str(s.id): s.name for s in subjects}

    skills = db.scalars(select(Skill)).all()
    skill_map = {str(s.id): s for s in skills}

    edges_raw = db.scalars(select(CourseSkillMapping)).all()
    edges = [
        CourseSkillEdge(
            academic_subject_id=str(e.academic_subject_id),
            academic_subject_name=subject_names.get(str(e.academic_subject_id), ""),
            skill_id=str(e.skill_id),
            skill_name=skill_map[str(e.skill_id)].name,
            relevance_strength=float(e.relevance_strength),
            coverage_depth=e.coverage_depth,
            rationale=e.rationale,
        )
        for e in edges_raw
        if str(e.skill_id) in skill_map
    ]

    role_reqs = db.scalars(
        select(JobRoleSkill).where(JobRoleSkill.job_role_id == role.id)
    ).all()
    targets = [
        RoleSkillTarget(
            skill_id=str(req.skill_id),
            skill_name=skill_map[str(req.skill_id)].name,
            skill_category=skill_map[str(req.skill_id)].skill_category,
            industry_benchmark=float(req.industry_benchmark_score),
            importance_weight=float(req.importance_weight),
            student_score=latest_scores.get(str(req.skill_id), 0.0),
        )
        for req in role_reqs
        if str(req.skill_id) in skill_map
    ]

    return compute_curriculum_alignment(enrolled_inputs, catalog, edges, targets)


def run_gap_analysis_for_student(
    db: Session,
    profile: Profile,
    role: JobRole,
    settings: Settings,
) -> Tuple[GapAnalysisResult, CurriculumAlignmentReport, Optional[StudentAssessment]]:
    """Run deterministic skill gap and curriculum coverage analysis from live DB state."""
    latest_scores = get_latest_student_skill_scores(db, profile.id)
    curriculum_report = run_curriculum_alignment_for_student(db, profile, role, latest_scores)
    covered_skill_ids = {item.skill_id for item in curriculum_report.covered_skills}

    role_reqs = db.scalars(
        select(JobRoleSkill).where(JobRoleSkill.job_role_id == role.id)
    ).all()
    skills = {str(s.id): s for s in db.scalars(select(Skill)).all()}

    req_inputs: List[SkillRequirementInput] = []
    for req in role_reqs:
        sk = skills.get(str(req.skill_id))
        if not sk:
            continue
        req_inputs.append(
            SkillRequirementInput(
                skill_id=str(sk.id),
                skill_name=sk.name,
                skill_category=sk.skill_category,
                student_score=latest_scores.get(str(sk.id), 0.0),
                industry_benchmark=float(req.industry_benchmark_score),
                importance_weight=float(req.importance_weight),
                is_core=bool(req.is_core),
                covered_by_curriculum=str(sk.id) in covered_skill_ids,
            )
        )

    gap_result = calculate_skill_gaps(
        req_inputs,
        strong_max_gap=settings.threshold_strong_max_gap,
        developing_max_gap=settings.threshold_developing_max_gap,
    )

    latest_assessment = db.scalar(
        select(StudentAssessment)
        .where(
            StudentAssessment.student_id == profile.id,
            StudentAssessment.status == "completed",
        )
        .order_by(StudentAssessment.completed_at.desc())
    )
    return gap_result, curriculum_report, latest_assessment
