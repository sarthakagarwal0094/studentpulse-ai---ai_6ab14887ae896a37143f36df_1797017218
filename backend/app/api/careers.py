"""Career categories, job roles, skills, and industry competency benchmarks router."""

import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import (
    AcademicProgram,
    CareerCategory,
    Competency,
    CompetencyDomain,
    CompetencySkill,
    IndustryBenchmark,
    Institution,
    JobRole,
    JobRoleSkill,
    LearningResource,
    Semester,
    Skill,
)
from app.schemas.schemas import (
    CareerCategoryResponse,
    CompetencyDomainSummary,
    CompetencyItemResponse,
    IndustryBenchmarkItemResponse,
    JobRoleDetailResponse,
    JobRoleResponse,
    JobRoleSkillItem,
    RoadmapResourceItem,
    SkillDetailResponse,
    SkillResponse,
)

router = APIRouter(tags=["Career Intelligence & Benchmarks"])


@router.get("/reference/academic-options")
def list_reference_academic_options(db: Session = Depends(get_db)):
    """Return seeded institutions, academic programs, and semesters for onboarding/profile dropdowns."""
    institutions = db.scalars(select(Institution).order_by(Institution.name.asc())).all()
    programs = db.scalars(select(AcademicProgram).order_by(AcademicProgram.name.asc())).all()
    semesters = db.scalars(select(Semester).order_by(Semester.number.asc())).all()
    return {
        "institutions": [{"id": str(i.id), "name": i.name, "country": i.country} for i in institutions],
        "programs": [
            {"id": str(p.id), "name": p.name, "degree_level": p.degree_level, "department": p.department}
            for p in programs
        ],
        "semesters": [{"id": str(s.id), "number": s.number, "label": s.label} for s in semesters],
    }


@router.get("/careers/categories", response_model=List[CareerCategoryResponse])
def list_career_categories(db: Session = Depends(get_db)):
    """Fetch all database-driven career categories with role counts."""
    categories = db.scalars(
        select(CareerCategory).order_by(CareerCategory.display_order.asc(), CareerCategory.name.asc())
    ).all()
    counts = dict(
        db.execute(select(JobRole.category_id, func.count(JobRole.id)).group_by(JobRole.category_id)).all()
    )
    return [
        CareerCategoryResponse(
            id=c.id,
            slug=c.slug,
            name=c.name,
            description=c.description,
            icon_name=c.icon_name,
            role_count=counts.get(c.id, 0),
        )
        for c in categories
    ]


@router.get("/job-roles", response_model=List[JobRoleResponse])
def list_job_roles(
    category_id: Optional[uuid.UUID] = Query(default=None),
    db: Session = Depends(get_db),
):
    """Fetch job roles, optionally filtered by career category."""
    stmt = select(JobRole).order_by(JobRole.title.asc())
    if category_id:
        stmt = stmt.where(JobRole.category_id == category_id)
    roles = db.scalars(stmt).all()

    categories = {c.id: c.name for c in db.scalars(select(CareerCategory)).all()}
    skill_counts = dict(
        db.execute(
            select(JobRoleSkill.job_role_id, func.count(JobRoleSkill.id)).group_by(JobRoleSkill.job_role_id)
        ).all()
    )
    return [
        JobRoleResponse(
            id=r.id,
            category_id=r.category_id,
            category_name=categories.get(r.category_id),
            slug=r.slug,
            title=r.title,
            description=r.description,
            experience_level=r.experience_level,
            demand_outlook=r.demand_outlook,
            skill_count=skill_counts.get(r.id, 0),
        )
        for r in roles
    ]


@router.get("/job-roles/{role_id}", response_model=JobRoleDetailResponse)
def get_job_role_detail(role_id: uuid.UUID, db: Session = Depends(get_db)):
    """Fetch a job role and its database-mapped required skills and benchmarks."""
    role = db.get(JobRole, role_id)
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job role not found.")
    category = db.get(CareerCategory, role.category_id)
    reqs = db.scalars(
        select(JobRoleSkill)
        .where(JobRoleSkill.job_role_id == role.id)
        .order_by(JobRoleSkill.importance_weight.desc())
    ).all()
    skills = {s.id: s for s in db.scalars(select(Skill)).all()}

    skill_items = []
    for req in reqs:
        sk = skills.get(req.skill_id)
        if not sk:
            continue
        skill_items.append(
            JobRoleSkillItem(
                skill_id=sk.id,
                slug=sk.slug,
                name=sk.name,
                description=sk.description,
                skill_category=sk.skill_category,
                required_proficiency=req.required_proficiency,
                industry_benchmark_score=req.industry_benchmark_score,
                importance_weight=req.importance_weight,
                is_core=req.is_core,
            )
        )

    return JobRoleDetailResponse(
        id=role.id,
        category_id=role.category_id,
        category_name=category.name if category else None,
        slug=role.slug,
        title=role.title,
        description=role.description,
        experience_level=role.experience_level,
        demand_outlook=role.demand_outlook,
        skill_count=len(skill_items),
        skills=skill_items,
    )


@router.get("/skills", response_model=List[SkillResponse])
def list_skills(db: Session = Depends(get_db)):
    """Fetch all canonical industry skills."""
    rows = db.scalars(select(Skill).order_by(Skill.skill_category.asc(), Skill.name.asc())).all()
    return [
        SkillResponse(
            id=r.id,
            slug=r.slug,
            name=r.name,
            description=r.description,
            skill_category=r.skill_category,
        )
        for r in rows
    ]


@router.get("/skills/{skill_id}", response_model=SkillDetailResponse)
def get_skill_detail(skill_id: uuid.UUID, db: Session = Depends(get_db)):
    """Fetch a single skill along with its competency count and curated learning resources."""
    skill = db.get(Skill, skill_id)
    if not skill:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found.")
    comp_count = db.scalar(
        select(func.count(CompetencySkill.id)).where(CompetencySkill.skill_id == skill.id)
    ) or 0
    resources = db.scalars(
        select(LearningResource).where(LearningResource.skill_id == skill.id)
    ).all()
    return SkillDetailResponse(
        id=skill.id,
        slug=skill.slug,
        name=skill.name,
        description=skill.description,
        skill_category=skill.skill_category,
        competency_count=comp_count,
        resources=[
            RoadmapResourceItem(
                title=r.title,
                provider=r.provider,
                resource_type=r.resource_type,
                url=r.url,
                difficulty=r.difficulty,
                estimated_hours=r.estimated_hours,
                is_free=r.is_free,
            )
            for r in resources
        ],
    )


@router.get("/competencies/domains", response_model=List[CompetencyDomainSummary])
def list_competency_domains(db: Session = Depends(get_db)):
    """Fetch the 4 core industry competency domains and their competency counts."""
    domains = db.scalars(select(CompetencyDomain).order_by(CompetencyDomain.display_order.asc())).all()
    counts = dict(
        db.execute(
            select(Competency.domain_id, func.count(Competency.id)).group_by(Competency.domain_id)
        ).all()
    )
    return [
        CompetencyDomainSummary(
            id=d.id,
            slug=d.slug,
            name=d.name,
            description=d.description,
            competency_count=counts.get(d.id, 0),
        )
        for d in domains
    ]


@router.get("/competencies")
def list_competencies(
    domain_id: Optional[uuid.UUID] = Query(default=None),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=40, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    """Paginated query of the 450+ industry benchmark competencies."""
    stmt = select(Competency).order_by(Competency.code.asc())
    count_stmt = select(func.count(Competency.id))

    if domain_id:
        stmt = stmt.where(Competency.domain_id == domain_id)
        count_stmt = count_stmt.where(Competency.domain_id == domain_id)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(Competency.name.ilike(pattern) | Competency.category.ilike(pattern))
        count_stmt = count_stmt.where(Competency.name.ilike(pattern) | Competency.category.ilike(pattern))

    total = db.scalar(count_stmt) or 0
    rows = db.scalars(stmt.offset(offset).limit(limit)).all()
    domains = {d.id: d.name for d in db.scalars(select(CompetencyDomain)).all()}

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "items": [
            CompetencyItemResponse(
                id=c.id,
                code=c.code,
                domain_id=c.domain_id,
                domain_name=domains.get(c.domain_id, ""),
                name=c.name,
                description=c.description,
                category=c.category,
                subcategory=c.subcategory,
                required_proficiency_level=c.required_proficiency_level,
                benchmark_score=c.benchmark_score,
                industry_relevance=c.industry_relevance,
            )
            for c in rows
        ],
    }


@router.get("/competencies/benchmarks")
def list_industry_benchmarks(
    job_role_id: Optional[uuid.UUID] = Query(default=None),
    domain_id: Optional[uuid.UUID] = Query(default=None),
    priority_tier: Optional[str] = Query(default=None),
    limit: int = Query(default=40, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    """Paginated industry benchmark expectations linking job roles, domains, and competencies."""
    stmt = (
        select(IndustryBenchmark, JobRole, Competency, CompetencyDomain, Skill)
        .join(JobRole, IndustryBenchmark.job_role_id == JobRole.id)
        .join(Competency, IndustryBenchmark.competency_id == Competency.id)
        .join(CompetencyDomain, Competency.domain_id == CompetencyDomain.id)
        .outerjoin(Skill, IndustryBenchmark.skill_id == Skill.id)
    )
    count_stmt = (
        select(func.count(IndustryBenchmark.id))
        .join(Competency, IndustryBenchmark.competency_id == Competency.id)
    )

    if job_role_id:
        stmt = stmt.where(IndustryBenchmark.job_role_id == job_role_id)
        count_stmt = count_stmt.where(IndustryBenchmark.job_role_id == job_role_id)
    if domain_id:
        stmt = stmt.where(Competency.domain_id == domain_id)
        count_stmt = count_stmt.where(Competency.domain_id == domain_id)
    if priority_tier:
        stmt = stmt.where(IndustryBenchmark.priority_tier == priority_tier)
        count_stmt = count_stmt.where(IndustryBenchmark.priority_tier == priority_tier)

    total = db.scalar(count_stmt) or 0
    rows = db.execute(
        stmt.order_by(IndustryBenchmark.expected_score.desc(), Competency.code.asc())
        .offset(offset)
        .limit(limit)
    ).all()

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "items": [
            IndustryBenchmarkItemResponse(
                id=ib.id,
                job_role_id=role.id,
                job_role_title=role.title,
                competency_id=comp.id,
                competency_code=comp.code,
                competency_name=comp.name,
                domain_name=dom.name,
                skill_id=sk.id if sk else None,
                skill_name=sk.name if sk else None,
                expected_score=ib.expected_score,
                priority_tier=ib.priority_tier,
            )
            for ib, role, comp, dom, sk in rows
        ],
    }
