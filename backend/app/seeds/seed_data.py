"""Idempotent database seed runner for StudentPulse AI reference catalogs."""

from typing import Dict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import Base, get_engine, get_session_factory
from app.models.entities import (
    AcademicProgram,
    AcademicSubject,
    AssessmentOption,
    AssessmentQuestion,
    AssessmentTemplate,
    CareerCategory,
    Competency,
    CompetencyDomain,
    CompetencySkill,
    CourseSkillMapping,
    CourseTopic,
    IndustryBenchmark,
    Institution,
    JobRole,
    JobRoleSkill,
    LearningResource,
    Semester,
    Skill,
)
from app.seeds.competency_catalog import CORE_DOMAINS, build_competency_catalog
from app.seeds.question_bank import QUESTION_BANK
from app.seeds.reference_catalog import (
    ACADEMIC_PROGRAMS,
    ACADEMIC_SUBJECTS,
    CAREER_CATEGORIES,
    INSTITUTIONS,
    JOB_ROLES,
    LEARNING_RESOURCES,
    SKILLS,
)


def seed_all(db: Session) -> Dict[str, int]:
    """Seed all reference catalogs idempotently and return created/total counts."""
    # 1. Institutions
    existing_inst = {r.name: r for r in db.scalars(select(Institution)).all()}
    for item in INSTITUTIONS:
        if item["name"] not in existing_inst:
            db.add(Institution(**item))

    # 2. Academic Programs
    existing_progs = {r.name: r for r in db.scalars(select(AcademicProgram)).all()}
    for item in ACADEMIC_PROGRAMS:
        if item["name"] not in existing_progs:
            db.add(AcademicProgram(**item))

    # 3. Semesters (1..8)
    existing_sems = {r.number: r for r in db.scalars(select(Semester)).all()}
    for num in range(1, 9):
        if num not in existing_sems:
            db.add(Semester(number=num, label=f"Semester {num}"))

    # 4. Career Categories
    cat_by_slug: Dict[str, CareerCategory] = {
        r.slug: r for r in db.scalars(select(CareerCategory)).all()
    }
    for item in CAREER_CATEGORIES:
        if item["slug"] not in cat_by_slug:
            obj = CareerCategory(**item)
            db.add(obj)
            cat_by_slug[item["slug"]] = obj
    db.flush()

    # 5. Skills
    skill_by_slug: Dict[str, Skill] = {
        r.slug: r for r in db.scalars(select(Skill)).all()
    }
    for item in SKILLS:
        if item["slug"] not in skill_by_slug:
            obj = Skill(**item)
            db.add(obj)
            skill_by_slug[item["slug"]] = obj
    db.flush()

    # 6. Job Roles & JobRoleSkill Mappings
    role_by_slug: Dict[str, JobRole] = {
        r.slug: r for r in db.scalars(select(JobRole)).all()
    }
    existing_role_skills = {
        (str(r.job_role_id), str(r.skill_id))
        for r in db.scalars(select(JobRoleSkill)).all()
    }
    existing_templates = {
        str(r.job_role_id): r for r in db.scalars(select(AssessmentTemplate)).all()
    }

    for item in JOB_ROLES:
        category = cat_by_slug[item["category_slug"]]
        role = role_by_slug.get(item["slug"])
        if role is None:
            role = JobRole(
                category_id=category.id,
                slug=item["slug"],
                title=item["title"],
                description=item["description"],
                experience_level=item["experience_level"],
                demand_outlook=item["demand_outlook"],
            )
            db.add(role)
            db.flush()
            role_by_slug[item["slug"]] = role

        for skill_slug, req_prof, bench_score, weight, is_core in item["skills"]:
            skill = skill_by_slug[skill_slug]
            key = (str(role.id), str(skill.id))
            if key not in existing_role_skills:
                db.add(
                    JobRoleSkill(
                        job_role_id=role.id,
                        skill_id=skill.id,
                        required_proficiency=req_prof,
                        industry_benchmark_score=bench_score,
                        importance_weight=weight,
                        is_core=is_core,
                    )
                )
                existing_role_skills.add(key)

        if str(role.id) not in existing_templates:
            db.add(
                AssessmentTemplate(
                    job_role_id=role.id,
                    title=f"{role.title} Diagnostic Skill Assessment",
                    description=f"Evaluate your readiness across core industry competencies for {role.title}.",
                    duration_minutes=20,
                    total_questions=min(18, len(item["skills"]) * 2),
                    is_active=True,
                )
            )
    db.flush()

    # 7. Competency Domains & 468 Competencies
    domain_by_slug: Dict[str, CompetencyDomain] = {
        r.slug: r for r in db.scalars(select(CompetencyDomain)).all()
    }
    for item in CORE_DOMAINS:
        if item["slug"] not in domain_by_slug:
            dom = CompetencyDomain(**item)
            db.add(dom)
            domain_by_slug[item["slug"]] = dom
    db.flush()

    comp_by_code: Dict[str, Competency] = {
        r.code: r for r in db.scalars(select(Competency)).all()
    }
    existing_comp_skills = {
        (str(r.competency_id), str(r.skill_id))
        for r in db.scalars(select(CompetencySkill)).all()
    }
    competency_catalog = build_competency_catalog()

    for entry in competency_catalog:
        comp = comp_by_code.get(entry["code"])
        if comp is None:
            dom = domain_by_slug[entry["domain_slug"]]
            comp = Competency(
                domain_id=dom.id,
                code=entry["code"],
                name=entry["name"],
                description=entry["description"],
                category=entry["category"],
                subcategory=entry["subcategory"],
                required_proficiency_level=entry["required_proficiency_level"],
                benchmark_score=entry["benchmark_score"],
                industry_relevance=entry["industry_relevance"],
            )
            db.add(comp)
            db.flush()
            comp_by_code[entry["code"]] = comp

        for s_slug in entry["skill_slugs"]:
            skill = skill_by_slug.get(s_slug)
            if skill:
                cs_key = (str(comp.id), str(skill.id))
                if cs_key not in existing_comp_skills:
                    db.add(CompetencySkill(competency_id=comp.id, skill_id=skill.id, relevance_weight=1.0))
                    existing_comp_skills.add(cs_key)
    db.flush()

    # 8. Industry Benchmarks linking Job Roles -> Competencies (deterministic via shared skills)
    existing_benchmarks = {
        (str(r.job_role_id), str(r.competency_id))
        for r in db.scalars(select(IndustryBenchmark)).all()
    }
    # Build skill -> competencies lookup
    skill_to_comps: Dict[str, list] = {}
    for entry in competency_catalog:
        comp = comp_by_code[entry["code"]]
        for s_slug in entry["skill_slugs"]:
            skill_to_comps.setdefault(s_slug, []).append(comp)

    for role_item in JOB_ROLES:
        role = role_by_slug[role_item["slug"]]
        for s_slug, _req, bench_score, _w, is_core in role_item["skills"]:
            skill = skill_by_slug[s_slug]
            for comp in skill_to_comps.get(s_slug, []):
                b_key = (str(role.id), str(comp.id))
                if b_key not in existing_benchmarks:
                    expected = round((comp.benchmark_score * 0.5) + (bench_score * 0.5))
                    db.add(
                        IndustryBenchmark(
                            job_role_id=role.id,
                            competency_id=comp.id,
                            skill_id=skill.id,
                            expected_score=max(55, min(98, expected)),
                            priority_tier="core" if is_core else "supporting",
                        )
                    )
                    existing_benchmarks.add(b_key)

    # 9. Academic Subjects, Topics & Course-to-Skill Mappings
    subj_by_slug: Dict[str, AcademicSubject] = {
        r.slug: r for r in db.scalars(select(AcademicSubject)).all()
    }
    existing_topics = {
        (str(r.academic_subject_id), r.topic_name)
        for r in db.scalars(select(CourseTopic)).all()
    }
    existing_course_skills = {
        (str(r.academic_subject_id), str(r.skill_id))
        for r in db.scalars(select(CourseSkillMapping)).all()
    }

    for subj_item in ACADEMIC_SUBJECTS:
        subj = subj_by_slug.get(subj_item["slug"])
        if subj is None:
            subj = AcademicSubject(
                slug=subj_item["slug"],
                name=subj_item["name"],
                typical_code=subj_item["typical_code"],
                department=subj_item["department"],
                description=subj_item["description"],
            )
            db.add(subj)
            db.flush()
            subj_by_slug[subj_item["slug"]] = subj

        for t_name, t_desc, t_week in subj_item["topics"]:
            t_key = (str(subj.id), t_name)
            if t_key not in existing_topics:
                db.add(
                    CourseTopic(
                        academic_subject_id=subj.id,
                        topic_name=t_name,
                        description=t_desc,
                        week_number=t_week,
                    )
                )
                existing_topics.add(t_key)

        for s_slug, strength, depth, rationale in subj_item["mappings"]:
            skill = skill_by_slug[s_slug]
            cs_key = (str(subj.id), str(skill.id))
            if cs_key not in existing_course_skills:
                db.add(
                    CourseSkillMapping(
                        academic_subject_id=subj.id,
                        skill_id=skill.id,
                        relevance_strength=strength,
                        coverage_depth=depth,
                        rationale=rationale,
                    )
                )
                existing_course_skills.add(cs_key)

    # 10. Assessment Questions & Options
    existing_prompts = {r.prompt for r in db.scalars(select(AssessmentQuestion)).all()}
    # Map skill -> primary domain from competency_catalog
    skill_domain_map: Dict[str, CompetencyDomain] = {}
    for entry in competency_catalog:
        for s_slug in entry["skill_slugs"]:
            if s_slug not in skill_domain_map:
                skill_domain_map[s_slug] = domain_by_slug[entry["domain_slug"]]

    labels = ["A", "B", "C", "D"]
    for q_item in QUESTION_BANK:
        if q_item["prompt"] in existing_prompts:
            continue
        skill = skill_by_slug[q_item["skill_slug"]]
        dom = skill_domain_map.get(q_item["skill_slug"])
        q = AssessmentQuestion(
            skill_id=skill.id,
            domain_id=dom.id if dom else None,
            question_type=q_item["question_type"],
            difficulty=q_item["difficulty"],
            prompt=q_item["prompt"],
            explanation=q_item["explanation"],
            is_ai_generated=False,
            is_validated=True,
        )
        db.add(q)
        db.flush()
        for idx, (opt_text, is_correct) in enumerate(q_item["options"]):
            db.add(
                AssessmentOption(
                    question_id=q.id,
                    option_label=labels[idx],
                    option_text=opt_text,
                    is_correct=is_correct,
                    sort_order=idx,
                )
            )
        existing_prompts.add(q_item["prompt"])

    # 11. Learning Resources
    existing_res = {
        (str(r.skill_id), r.title) for r in db.scalars(select(LearningResource)).all()
    }
    for res in LEARNING_RESOURCES:
        skill = skill_by_slug[res["skill_slug"]]
        r_key = (str(skill.id), res["title"])
        if r_key not in existing_res:
            db.add(
                LearningResource(
                    skill_id=skill.id,
                    title=res["title"],
                    provider=res["provider"],
                    resource_type=res["resource_type"],
                    url=res["url"],
                    difficulty=res["difficulty"],
                    estimated_hours=res["estimated_hours"],
                    is_free=res["is_free"],
                )
            )
            existing_res.add(r_key)

    db.commit()
    return {
        "career_categories": len(cat_by_slug),
        "job_roles": len(role_by_slug),
        "skills": len(skill_by_slug),
        "competency_domains": len(domain_by_slug),
        "competencies": len(comp_by_code),
        "academic_subjects": len(subj_by_slug),
        "questions": len(existing_prompts),
    }


def main():
    engine = get_engine()
    if engine is None:
        raise RuntimeError(
            "DATABASE_URL is not configured. Copy .env.example to backend/.env and set DATABASE_URL."
        )
    Base.metadata.create_all(bind=engine)
    factory = get_session_factory()
    with factory() as db:
        counts = seed_all(db)
        print("Seeded StudentPulse AI reference data:", counts)


if __name__ == "__main__":
    main()
