"""Student GitHub project inspection and evaluation router."""

import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.algorithms.project_evaluator import evaluate_github_project
from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.security import get_or_create_student_profile
from app.integrations.gemini_service import GeminiAdvisorService
from app.integrations.github_service import GitHubRepoInspector
from app.models.entities import JobRole, JobRoleSkill, Profile, Skill, StudentProjectEvaluation
from app.schemas.schemas import ProjectEvaluateRequest, ProjectEvaluationResponse

router = APIRouter(prefix="/projects", tags=["GitHub Project Evaluation"])


def _serialize_project(row: StudentProjectEvaluation, role_title: str | None) -> ProjectEvaluationResponse:
    return ProjectEvaluationResponse(
        id=row.id,
        job_role_id=row.job_role_id,
        job_role_title=role_title,
        github_url=row.github_url,
        repo_owner=row.repo_owner,
        repo_name=row.repo_name,
        default_branch=row.default_branch,
        repo_description=row.repo_description,
        readme_excerpt=row.readme_excerpt,
        readme_found=row.readme_found,
        total_files_scanned=row.total_files_scanned,
        extension_breakdown=row.extension_breakdown or {},
        detected_tech_stack=row.detected_tech_stack or [],
        matched_role_skills=row.matched_role_skills or [],
        project_score=float(row.project_score),
        documentation_score=float(row.documentation_score),
        architecture_score=float(row.architecture_score),
        role_alignment_score=float(row.role_alignment_score),
        judgment_tier=row.judgment_tier,
        ai_summary=row.ai_summary or "",
        strengths=row.strengths or [],
        recommendations=row.recommendations or [],
        evaluation_source=row.evaluation_source or "deterministic_fallback",
        created_at=row.created_at,
    )


@router.post("/evaluate", response_model=ProjectEvaluationResponse, status_code=status.HTTP_201_CREATED)
def evaluate_student_github_project(
    payload: ProjectEvaluateRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Fetch a student's GitHub repository README & file extensions, score it, and generate technical judgment."""
    target_role_id = payload.job_role_id or profile.job_role_id
    role = db.get(JobRole, target_role_id) if target_role_id else None
    if target_role_id and role is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target job role not found.")

    inspector = GitHubRepoInspector(settings)
    snapshot = inspector.fetch_repository(payload.github_url)

    role_skill_targets = []
    if role:
        skills = {s.id: s for s in db.scalars(select(Skill)).all()}
        reqs = db.scalars(select(JobRoleSkill).where(JobRoleSkill.job_role_id == role.id)).all()
        for req in reqs:
            sk = skills.get(req.skill_id)
            if sk:
                role_skill_targets.append((sk.slug, sk.name, float(req.importance_weight)))

    metrics = evaluate_github_project(
        readme_text=snapshot.readme_text,
        repo_description=snapshot.description,
        extension_breakdown=snapshot.extension_breakdown,
        file_paths=snapshot.file_paths,
        role_skill_targets=role_skill_targets,
    )

    advisor = GeminiAdvisorService(settings)
    narrative = advisor.evaluate_github_project_narrative(
        repo_name=f"{snapshot.owner}/{snapshot.repo}",
        job_role_title=role.title if role else "Software & Engineering Roles",
        readme_excerpt=snapshot.readme_text,
        extension_breakdown=snapshot.extension_breakdown,
        matched_skills=metrics.matched_role_skills,
        deterministic_scores={
            "project_score": metrics.project_score,
            "documentation_score": metrics.documentation_score,
            "architecture_score": metrics.architecture_score,
            "role_alignment_score": metrics.role_alignment_score,
            "total_files_scanned": snapshot.total_files_scanned,
        },
    )

    record = StudentProjectEvaluation(
        student_id=profile.id,
        job_role_id=role.id if role else None,
        github_url=snapshot.github_url,
        repo_owner=snapshot.owner,
        repo_name=snapshot.repo,
        default_branch=snapshot.default_branch,
        repo_description=snapshot.description,
        readme_excerpt=snapshot.readme_text[:2500] if snapshot.readme_text else None,
        readme_found=snapshot.readme_found,
        total_files_scanned=snapshot.total_files_scanned,
        extension_breakdown=snapshot.extension_breakdown,
        detected_tech_stack=metrics.detected_tech_stack,
        matched_role_skills=metrics.matched_role_skills,
        project_score=metrics.project_score,
        documentation_score=metrics.documentation_score,
        architecture_score=metrics.architecture_score,
        role_alignment_score=metrics.role_alignment_score,
        judgment_tier=metrics.judgment_tier,
        ai_summary=narrative["ai_summary"],
        strengths=narrative["strengths"],
        recommendations=narrative["recommendations"],
        evaluation_source=narrative["source"],
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return _serialize_project(record, role.title if role else None)


@router.get("", response_model=List[ProjectEvaluationResponse])
def list_student_projects(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """List evaluated GitHub projects owned by the authenticated student."""
    rows = db.scalars(
        select(StudentProjectEvaluation)
        .where(StudentProjectEvaluation.student_id == profile.id)
        .order_by(StudentProjectEvaluation.created_at.desc())
    ).all()
    roles = {r.id: r.title for r in db.scalars(select(JobRole)).all()}
    return [_serialize_project(r, roles.get(r.job_role_id) if r.job_role_id else None) for r in rows]


@router.get("/{evaluation_id}", response_model=ProjectEvaluationResponse)
def get_student_project(
    evaluation_id: uuid.UUID,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Retrieve a single evaluated project owned by the authenticated student."""
    row = db.get(StudentProjectEvaluation, evaluation_id)
    if not row or row.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project evaluation not found.")
    role = db.get(JobRole, row.job_role_id) if row.job_role_id else None
    return _serialize_project(row, role.title if role else None)


@router.delete("/{evaluation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_student_project(
    evaluation_id: uuid.UUID,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Delete a saved project evaluation owned by the authenticated student."""
    row = db.get(StudentProjectEvaluation, evaluation_id)
    if not row or row.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project evaluation not found.")
    db.delete(row)
    db.commit()
