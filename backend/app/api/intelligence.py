"""Skill gap analysis, curriculum-to-career mapping, learning roadmap, and dashboard analytics router."""

import uuid
from dataclasses import asdict
from datetime import datetime, timezone
from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.algorithms.roadmap_engine import build_learning_roadmap_plan
from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.security import get_or_create_student_profile
from app.integrations.gemini_service import GeminiAdvisorService
from app.models.entities import (
    Competency,
    CompetencyDomain,
    JobRole,
    LearningResource,
    LearningRoadmap,
    Profile,
    RoadmapTask,
    Skill,
    SkillGapAnalysis,
    StudentAssessment,
    StudentSkillScore,
)
from app.schemas.schemas import (
    CurriculumAlignmentResponse,
    DashboardAnalyticsResponse,
    LearningRoadmapResponse,
    RoadmapResourceItem,
    RoadmapTaskResponse,
    RoadmapTaskUpdateRequest,
    SkillGapAnalysisResponse,
    SkillGapHistoryItem,
    SkillGapItemResponse,
    SkillProgressPoint,
    SkillProgressSeries,
)
from app.services.intelligence_service import (
    run_curriculum_alignment_for_student,
    run_gap_analysis_for_student,
)

router = APIRouter(tags=["Skill Gap, Curriculum, Roadmap & Analytics"])


def _require_student_role(db: Session, profile: Profile) -> JobRole:
    if not profile.job_role_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No target career job role selected yet. Complete onboarding or update your career goal.",
        )
    role = db.get(JobRole, profile.job_role_id)
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target job role not found.")
    return role


def _serialize_roadmap(
    db: Session,
    roadmap: LearningRoadmap,
    role_title: str,
) -> LearningRoadmapResponse:
    tasks = db.scalars(
        select(RoadmapTask)
        .where(RoadmapTask.roadmap_id == roadmap.id)
        .order_by(RoadmapTask.sort_order.asc())
    ).all()
    skills = {s.id: s.name for s in db.scalars(select(Skill)).all()}
    resources_by_skill: Dict[uuid.UUID, List[RoadmapResourceItem]] = {}
    for res in db.scalars(select(LearningResource)).all():
        resources_by_skill.setdefault(res.skill_id, []).append(
            RoadmapResourceItem(
                title=res.title,
                provider=res.provider,
                resource_type=res.resource_type,
                url=res.url,
                difficulty=res.difficulty,
                estimated_hours=res.estimated_hours,
                is_free=res.is_free,
            )
        )

    completed_count = sum(1 for t in tasks if t.status == "completed")
    total_count = len(tasks)
    completion_pct = round((completed_count / total_count) * 100.0, 1) if total_count else 0.0

    return LearningRoadmapResponse(
        roadmap_id=roadmap.id,
        job_role_id=roadmap.job_role_id,
        job_role_title=role_title,
        title=roadmap.title,
        ai_overview=roadmap.ai_overview or "",
        completion_percentage=completion_pct,
        total_tasks=total_count,
        completed_tasks=completed_count,
        tasks=[
            RoadmapTaskResponse(
                id=t.id,
                skill_id=t.skill_id,
                skill_name=skills.get(t.skill_id, "Skill"),
                horizon=t.horizon,
                priority=t.priority,
                title=t.title,
                description=t.description,
                current_proficiency=t.current_proficiency,
                target_proficiency=t.target_proficiency,
                estimated_hours=t.estimated_hours,
                activities=t.activities or [],
                status=t.status,
                progress_percentage=t.progress_percentage,
                covered_by_curriculum=t.covered_by_curriculum,
                resources=resources_by_skill.get(t.skill_id, []),
            )
            for t in tasks
        ],
        updated_at=roadmap.updated_at,
    )


@router.get("/skill-analysis", response_model=SkillGapAnalysisResponse)
def get_skill_gap_analysis(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Run deterministic skill gap analysis comparing latest assessment scores against industry benchmarks."""
    role = _require_student_role(db, profile)
    gap_result, curriculum_report, latest_assessment = run_gap_analysis_for_student(
        db, profile, role, settings
    )

    gap_dicts = [asdict(item) for item in gap_result.items]
    uncovered_names = [u.skill_name for u in curriculum_report.uncovered_skills]

    advisor = GeminiAdvisorService(settings)
    explanation_res = advisor.explain_skill_gaps(
        db=db,
        job_role_title=role.title,
        readiness_score=gap_result.career_readiness_score,
        top_gaps=[g for g in gap_dicts if g["gap"] > 0],
        uncovered_skills=uncovered_names,
    )

    latest_assessment_id = latest_assessment.id if latest_assessment else None
    latest_snapshot = db.scalar(
        select(SkillGapAnalysis)
        .where(
            SkillGapAnalysis.student_id == profile.id,
            SkillGapAnalysis.job_role_id == role.id,
        )
        .order_by(SkillGapAnalysis.created_at.desc())
        .limit(1)
    )

    if (
        latest_snapshot is not None
        and latest_snapshot.assessment_id == latest_assessment_id
        and float(latest_snapshot.career_readiness_score) == float(gap_result.career_readiness_score)
        and float(latest_snapshot.curriculum_coverage_score) == float(curriculum_report.curriculum_coverage_score)
        and latest_snapshot.gap_details == gap_dicts
    ):
        snapshot = latest_snapshot
        if snapshot.ai_summary != explanation_res["text"]:
            snapshot.ai_summary = explanation_res["text"]
            db.commit()
            db.refresh(snapshot)
    else:
        snapshot = SkillGapAnalysis(
            student_id=profile.id,
            job_role_id=role.id,
            assessment_id=latest_assessment_id,
            career_readiness_score=gap_result.career_readiness_score,
            curriculum_coverage_score=curriculum_report.curriculum_coverage_score,
            strong_count=gap_result.strong_count,
            developing_count=gap_result.developing_count,
            needs_improvement_count=gap_result.needs_improvement_count,
            gap_details=gap_dicts,
            ai_summary=explanation_res["text"],
        )
        db.add(snapshot)
        db.commit()
        db.refresh(snapshot)

    return SkillGapAnalysisResponse(
        analysis_id=snapshot.id,
        job_role_id=role.id,
        job_role_title=role.title,
        career_readiness_score=gap_result.career_readiness_score,
        curriculum_coverage_score=curriculum_report.curriculum_coverage_score,
        strong_count=gap_result.strong_count,
        developing_count=gap_result.developing_count,
        needs_improvement_count=gap_result.needs_improvement_count,
        items=[SkillGapItemResponse(**g) for g in gap_dicts],
        ai_explanation=explanation_res["text"],
        ai_source=explanation_res["source"],
        created_at=snapshot.created_at,
    )


@router.get("/skill-analysis/history", response_model=List[SkillGapHistoryItem])
def list_skill_gap_history(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Return historical skill gap analysis snapshots for longitudinal readiness tracking."""
    rows = db.scalars(
        select(SkillGapAnalysis)
        .where(SkillGapAnalysis.student_id == profile.id)
        .order_by(SkillGapAnalysis.created_at.desc())
        .limit(20)
    ).all()
    roles = {r.id: r.title for r in db.scalars(select(JobRole)).all()}
    return [
        SkillGapHistoryItem(
            analysis_id=row.id,
            job_role_id=row.job_role_id,
            job_role_title=roles.get(row.job_role_id, "Target Role"),
            career_readiness_score=float(row.career_readiness_score),
            curriculum_coverage_score=float(row.curriculum_coverage_score),
            strong_count=row.strong_count,
            developing_count=row.developing_count,
            needs_improvement_count=row.needs_improvement_count,
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.get("/curriculum-mapping", response_model=CurriculumAlignmentResponse)
def get_curriculum_alignment(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Map the student's academic courses to industry skills required by their target job role."""
    role = _require_student_role(db, profile)
    report = run_curriculum_alignment_for_student(db, profile, role)

    course_matches = [asdict(cm) for cm in report.course_matches]
    covered = [asdict(cs) for cs in report.covered_skills]
    uncovered = [asdict(us) for us in report.uncovered_skills]

    advisor = GeminiAdvisorService(settings)
    explanation_res = advisor.explain_curriculum_alignment(
        db=db,
        job_role_title=role.title,
        coverage_score=report.curriculum_coverage_score,
        course_matches=course_matches,
        uncovered_skills=[u["skill_name"] for u in uncovered],
    )

    return CurriculumAlignmentResponse(
        job_role_id=role.id,
        job_role_title=role.title,
        curriculum_coverage_score=report.curriculum_coverage_score,
        total_required_skills=report.total_required_skills,
        covered_skills_count=report.covered_skills_count,
        uncovered_skills_count=report.uncovered_skills_count,
        mastered_skills_count=report.mastered_skills_count,
        course_matches=course_matches,
        covered_skills=covered,
        uncovered_skills=uncovered,
        ai_explanation=explanation_res["text"],
        ai_source=explanation_res["source"],
    )


def _roadmap_matches_current_gaps(db: Session, roadmap: LearningRoadmap, gap_items: list) -> bool:
    """Return True if stored roadmap tasks match the student's current scores and curriculum coverage."""
    existing_tasks = db.scalars(select(RoadmapTask).where(RoadmapTask.roadmap_id == roadmap.id)).all()
    if len(existing_tasks) != len(gap_items):
        return False
    by_skill = {str(t.skill_id): t for t in existing_tasks}
    for item in gap_items:
        task = by_skill.get(item.skill_id)
        if task is None:
            return False
        if round(float(task.current_proficiency), 2) != round(float(item.student_score), 2):
            return False
        if bool(task.covered_by_curriculum) != bool(item.covered_by_curriculum):
            return False
        if round(float(task.target_proficiency), 2) != round(float(item.industry_benchmark), 2):
            return False
    return True


def _create_or_refresh_roadmap(
    db: Session,
    profile: Profile,
    role: JobRole,
    settings: Settings,
    force_regenerate: bool = False,
) -> LearningRoadmap:
    existing = db.scalar(
        select(LearningRoadmap)
        .where(
            LearningRoadmap.student_id == profile.id,
            LearningRoadmap.job_role_id == role.id,
        )
        .order_by(LearningRoadmap.updated_at.desc())
    )
    gap_result, curriculum_report, _ = run_gap_analysis_for_student(db, profile, role, settings)
    if existing and not force_regenerate and _roadmap_matches_current_gaps(db, existing, gap_result.items):
        return existing

    planned = build_learning_roadmap_plan(gap_result.items, role.title)

    immediate_names = [t.skill_name for t in planned if t.horizon == "immediate"]
    short_names = [t.skill_name for t in planned if t.horizon == "short_term"]
    uncovered_names = [u.skill_name for u in curriculum_report.uncovered_skills]

    advisor = GeminiAdvisorService(settings)
    prep = advisor.prepare_roadmap_guidance(
        db=db,
        job_role_title=role.title,
        immediate_skills=immediate_names,
        short_term_skills=short_names,
        uncovered_skills=uncovered_names,
    )
    skill_tips = prep.get("skill_tips") or {}

    # Preserve completed status by skill_id when refreshing an existing roadmap
    previous_status: Dict[uuid.UUID, tuple] = {}
    if existing:
        old_tasks = db.scalars(select(RoadmapTask).where(RoadmapTask.roadmap_id == existing.id)).all()
        for ot in old_tasks:
            previous_status[ot.skill_id] = (ot.status, ot.progress_percentage, ot.completed_at)
        db.delete(existing)
        db.flush()

    roadmap = LearningRoadmap(
        student_id=profile.id,
        job_role_id=role.id,
        title=f"Personalized {role.title} Improvement Roadmap",
        ai_overview=prep["overview"],
        completion_percentage=0.0,
    )
    db.add(roadmap)
    db.flush()

    completed_count = 0
    for item in planned:
        sid = uuid.UUID(item.skill_id)
        prev_status, prev_pct, prev_done = previous_status.get(sid, ("pending", 0, None))
        if prev_status == "completed":
            completed_count += 1
        activities = list(item.activities)
        tip = skill_tips.get(item.skill_name)
        if isinstance(tip, str) and tip.strip():
            activities.append(tip.strip())
        db.add(
            RoadmapTask(
                roadmap_id=roadmap.id,
                student_id=profile.id,
                skill_id=sid,
                horizon=item.horizon,
                priority=item.priority,
                title=item.title,
                description=item.description,
                current_proficiency=item.current_proficiency,
                target_proficiency=item.target_proficiency,
                estimated_hours=item.estimated_hours,
                activities=activities,
                status=prev_status,
                progress_percentage=prev_pct,
                covered_by_curriculum=item.covered_by_curriculum,
                sort_order=item.sort_order,
                completed_at=prev_done,
            )
        )

    roadmap.completion_percentage = round((completed_count / len(planned)) * 100.0, 1) if planned else 0.0
    db.commit()
    db.refresh(roadmap)
    return roadmap


@router.get("/roadmap", response_model=LearningRoadmapResponse)
def get_learning_roadmap(
    regenerate: bool = Query(default=False),
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Retrieve or generate the student's personalized learning roadmap for their target job role."""
    role = _require_student_role(db, profile)
    roadmap = _create_or_refresh_roadmap(db, profile, role, settings, force_regenerate=regenerate)
    return _serialize_roadmap(db, roadmap, role.title)


@router.patch("/roadmap/tasks/{task_id}", response_model=RoadmapTaskResponse)
def update_roadmap_task(
    task_id: uuid.UUID,
    payload: RoadmapTaskUpdateRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Update task progress or completion status and recalculate roadmap completion."""
    task = db.get(RoadmapTask, task_id)
    if not task or task.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Roadmap task not found.")

    if payload.status is not None:
        task.status = payload.status
        if payload.status == "completed":
            task.progress_percentage = 100
            task.completed_at = datetime.now(timezone.utc)
        elif payload.status == "pending":
            task.progress_percentage = 0
            task.completed_at = None
        elif payload.status == "in_progress" and task.progress_percentage == 0:
            task.progress_percentage = 35

    if payload.progress_percentage is not None:
        task.progress_percentage = payload.progress_percentage
        if payload.progress_percentage == 100:
            task.status = "completed"
            task.completed_at = datetime.now(timezone.utc)
        elif payload.progress_percentage > 0 and task.status == "pending":
            task.status = "in_progress"

    db.flush()
    roadmap = db.get(LearningRoadmap, task.roadmap_id)
    if roadmap:
        sibling_tasks = db.scalars(
            select(RoadmapTask).where(RoadmapTask.roadmap_id == roadmap.id)
        ).all()
        done_count = sum(1 for t in sibling_tasks if t.status == "completed")
        roadmap.completion_percentage = round((done_count / len(sibling_tasks)) * 100.0, 1) if sibling_tasks else 0.0

    db.commit()
    db.refresh(task)

    skill = db.get(Skill, task.skill_id)
    resources = [
        RoadmapResourceItem(
            title=r.title,
            provider=r.provider,
            resource_type=r.resource_type,
            url=r.url,
            difficulty=r.difficulty,
            estimated_hours=r.estimated_hours,
            is_free=r.is_free,
        )
        for r in db.scalars(select(LearningResource).where(LearningResource.skill_id == task.skill_id)).all()
    ]

    return RoadmapTaskResponse(
        id=task.id,
        skill_id=task.skill_id,
        skill_name=skill.name if skill else "Skill",
        horizon=task.horizon,
        priority=task.priority,
        title=task.title,
        description=task.description,
        current_proficiency=task.current_proficiency,
        target_proficiency=task.target_proficiency,
        estimated_hours=task.estimated_hours,
        activities=task.activities or [],
        status=task.status,
        progress_percentage=task.progress_percentage,
        covered_by_curriculum=task.covered_by_curriculum,
        resources=resources,
    )


@router.get("/analytics/dashboard", response_model=DashboardAnalyticsResponse)
def get_dashboard_analytics(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Aggregate real calculated dashboard metrics, chart series, and recent activity from Supabase."""
    total_competencies = db.scalar(select(func.count(Competency.id))) or 0
    domains_count = db.scalar(select(func.count(CompetencyDomain.id))) or 0

    completed_assessments = db.scalars(
        select(StudentAssessment)
        .where(
            StudentAssessment.student_id == profile.id,
            StudentAssessment.status == "completed",
        )
        .order_by(StudentAssessment.completed_at.asc())
    ).all()

    role = db.get(JobRole, profile.job_role_id) if profile.job_role_id else None

    if not role:
        return DashboardAnalyticsResponse(
            student_name=profile.full_name,
            current_semester=profile.current_semester,
            academic_year=profile.academic_year,
            institution_name=profile.institution_name,
            program_name=profile.program_name,
            job_role_id=None,
            job_role_title=None,
            career_readiness_score=0.0,
            curriculum_coverage_score=0.0,
            assessments_completed=len(completed_assessments),
            skills_to_improve=0,
            strong_skills_count=0,
            roadmap_completion_percentage=0.0,
            total_competencies_catalog=total_competencies,
            core_domains_count=domains_count,
            strongest_skills=[],
            weakest_skills=[],
            skill_comparison=[],
            domain_performance=[],
            assessment_trend=[],
            immediate_roadmap_tasks=[],
            recent_activity=[],
        )

    gap_result, curriculum_report, latest_assessment = run_gap_analysis_for_student(
        db, profile, role, settings
    )
    roadmap = _create_or_refresh_roadmap(db, profile, role, settings, force_regenerate=False)
    serialized_roadmap = _serialize_roadmap(db, roadmap, role.title)

    # Strongest / Weakest from calculated gap items
    by_student_score = sorted(gap_result.items, key=lambda x: (-x.student_score, x.skill_name))
    strongest_skills = [
        {"skill_name": s.skill_name, "score": s.student_score, "benchmark": s.industry_benchmark}
        for s in by_student_score[:4]
        if s.student_score > 0
    ]
    weakest_skills = [
        {"skill_name": s.skill_name, "score": s.student_score, "benchmark": s.industry_benchmark, "gap": s.gap}
        for s in sorted(gap_result.items, key=lambda x: (-x.gap, x.student_score))[:4]
        if s.gap > 0
    ]

    skill_comparison = [
        {
            "skill": s.skill_name,
            "studentScore": s.student_score,
            "industryBenchmark": s.industry_benchmark,
            "gap": s.gap,
            "classification": s.classification,
            "coveredByCurriculum": s.covered_by_curriculum,
        }
        for s in gap_result.items
    ]

    # Domain performance from latest completed assessment, or structured domain baseline if not yet assessed
    domain_performance = []
    domains = db.scalars(select(CompetencyDomain).order_by(CompetencyDomain.display_order.asc())).all()
    latest_domain_scores = latest_assessment.domain_scores if latest_assessment and latest_assessment.domain_scores else {}
    for d in domains:
        domain_performance.append(
            {
                "domain": d.name,
                "score": float(latest_domain_scores.get(d.name, 0.0)),
            }
        )

    roles = {r.id: r.title for r in db.scalars(select(JobRole)).all()}
    assessment_trend = [
        {
            "attempt": f"Attempt #{idx + 1}",
            "date": a.completed_at.strftime("%b %d") if a.completed_at else "",
            "score": float(a.overall_score or 0.0),
            "job_role_title": roles.get(a.job_role_id, role.title),
            "correct_answers": a.correct_answers,
            "total_questions": a.total_questions,
        }
        for idx, a in enumerate(completed_assessments)
    ]

    recent_activity = []
    for a in reversed(completed_assessments[-4:]):
        attempt_role_title = roles.get(a.job_role_id, role.title)
        recent_activity.append(
            {
                "type": "assessment",
                "title": f"Completed {attempt_role_title} Diagnostic Assessment",
                "detail": f"Score: {a.overall_score:.1f}% ({a.correct_answers}/{a.total_questions} correct)",
                "timestamp": a.completed_at.isoformat() if a.completed_at else a.started_at.isoformat(),
            }
        )
    for t in serialized_roadmap.tasks:
        if t.status == "completed":
            recent_activity.append(
                {
                    "type": "roadmap",
                    "title": f"Completed learning milestone: {t.skill_name}",
                    "detail": t.title,
                    "timestamp": serialized_roadmap.updated_at.isoformat(),
                }
            )
    recent_activity.sort(key=lambda x: x["timestamp"], reverse=True)

    return DashboardAnalyticsResponse(
        student_name=profile.full_name,
        current_semester=profile.current_semester,
        academic_year=profile.academic_year,
        institution_name=profile.institution_name,
        program_name=profile.program_name,
        job_role_id=role.id,
        job_role_title=role.title,
        career_readiness_score=gap_result.career_readiness_score,
        curriculum_coverage_score=curriculum_report.curriculum_coverage_score,
        assessments_completed=len(completed_assessments),
        skills_to_improve=gap_result.needs_improvement_count + gap_result.developing_count,
        strong_skills_count=gap_result.strong_count,
        roadmap_completion_percentage=serialized_roadmap.completion_percentage,
        total_competencies_catalog=total_competencies,
        core_domains_count=domains_count,
        strongest_skills=strongest_skills,
        weakest_skills=weakest_skills,
        skill_comparison=skill_comparison,
        domain_performance=domain_performance,
        assessment_trend=assessment_trend,
        immediate_roadmap_tasks=[t for t in serialized_roadmap.tasks if t.horizon in ("immediate", "short_term")][:4],
        recent_activity=recent_activity[:6],
    )


@router.get("/analytics/skill-progress", response_model=List[SkillProgressSeries])
def get_skill_progress_history(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Return longitudinal skill score progression across assessments for the authenticated student."""
    rows = db.scalars(
        select(StudentSkillScore)
        .where(StudentSkillScore.student_id == profile.id)
        .order_by(StudentSkillScore.recorded_at.asc())
    ).all()
    if not rows:
        return []

    skills = {s.id: s.name for s in db.scalars(select(Skill)).all()}
    grouped: Dict[uuid.UUID, List[SkillProgressPoint]] = {}
    for row in rows:
        grouped.setdefault(row.skill_id, []).append(
            SkillProgressPoint(
                recorded_at=row.recorded_at,
                score=float(row.score),
                proficiency_level=row.proficiency_level,
                assessment_id=row.assessment_id,
            )
        )

    series: List[SkillProgressSeries] = []
    for skill_id, points in grouped.items():
        latest_score = points[-1].score
        delta = round(latest_score - points[0].score, 2)
        series.append(
            SkillProgressSeries(
                skill_id=skill_id,
                skill_name=skills.get(skill_id, "Skill"),
                latest_score=latest_score,
                delta_from_first=delta,
                points=points,
            )
        )

    series.sort(key=lambda s: (-s.latest_score, s.skill_name))
    return series
