"""Diagnostic skill assessment generation, submission, scoring, and history router."""

import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.algorithms.scoring import EvaluatedQuestionInput, calculate_assessment_scores
from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.security import get_or_create_student_profile
from app.integrations.gemini_service import GeminiAdvisorService
from app.models.entities import (
    AssessmentOption,
    AssessmentQuestion,
    AssessmentResponse,
    AssessmentTemplate,
    Competency,
    CompetencyDomain,
    CompetencySkill,
    JobRole,
    JobRoleSkill,
    Profile,
    Skill,
    StudentAssessment,
    StudentSkillScore,
)
from app.schemas.schemas import (
    AssessmentHistoryItem,
    AssessmentOptionPublic,
    AssessmentQuestionPublic,
    AssessmentResultResponse,
    AssessmentSessionResponse,
    AssessmentStartRequest,
    AssessmentSubmitRequest,
    QuestionReviewItem,
    SkillScoreResponse,
)

router = APIRouter(prefix="/assessments", tags=["Skill Assessments"])


def _select_questions_for_role(
    db: Session,
    role: JobRole,
    question_count: int,
    include_ai_question: bool,
    settings: Settings,
) -> List[AssessmentQuestion]:
    role_skills = db.scalars(
        select(JobRoleSkill)
        .where(JobRoleSkill.job_role_id == role.id)
        .order_by(JobRoleSkill.importance_weight.desc())
    ).all()
    if not role_skills:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected job role has no mapped skills in the database.",
        )

    skill_ids = [rs.skill_id for rs in role_skills]
    all_questions = db.scalars(
        select(AssessmentQuestion)
        .options(selectinload(AssessmentQuestion.options), selectinload(AssessmentQuestion.skill))
        .where(
            AssessmentQuestion.skill_id.in_(skill_ids),
            AssessmentQuestion.is_validated.is_(True),
        )
        .order_by(AssessmentQuestion.created_at.asc())
    ).all()

    # Optional AI-validated question enrichment (Groq openai/gpt-oss-120b primary, Gemini fallback)
    if include_ai_question and (settings.is_groq_configured or settings.is_gemini_configured) and role_skills:
        top_skill = db.get(Skill, role_skills[0].skill_id)
        if top_skill:
            advisor = GeminiAdvisorService(settings)
            generated = advisor.generate_validated_question(top_skill.name, role.title)
            if generated is not None:
                duplicate_prompt = db.scalar(
                    select(AssessmentQuestion.id).where(AssessmentQuestion.prompt == generated.prompt)
                )
                if duplicate_prompt is None:
                    domain_id = db.scalar(
                        select(Competency.domain_id)
                        .join(CompetencySkill, CompetencySkill.competency_id == Competency.id)
                        .where(CompetencySkill.skill_id == top_skill.id)
                        .limit(1)
                    )
                    labels = ["A", "B", "C", "D"]
                    ai_q = AssessmentQuestion(
                        skill_id=top_skill.id,
                        domain_id=domain_id,
                        question_type=generated.question_type,
                        difficulty=generated.difficulty,
                        prompt=generated.prompt,
                        explanation=generated.explanation,
                        is_ai_generated=True,
                        is_validated=True,
                    )
                    db.add(ai_q)
                    db.flush()
                    for idx, opt in enumerate(generated.options):
                        db.add(
                            AssessmentOption(
                                question_id=ai_q.id,
                                option_label=labels[idx],
                                option_text=opt.option_text,
                                is_correct=opt.is_correct,
                                sort_order=idx,
                            )
                        )
                    db.commit()
                    reloaded_ai_q = db.scalar(
                        select(AssessmentQuestion)
                        .options(selectinload(AssessmentQuestion.options), selectinload(AssessmentQuestion.skill))
                        .where(AssessmentQuestion.id == ai_q.id)
                    )
                    if reloaded_ai_q is not None:
                        all_questions.insert(0, reloaded_ai_q)

    # Round-robin across skills so every required skill is represented fairly
    by_skill: Dict[uuid.UUID, List[AssessmentQuestion]] = {sid: [] for sid in skill_ids}
    for q in all_questions:
        if q.skill_id in by_skill:
            by_skill[q.skill_id].append(q)

    selected: List[AssessmentQuestion] = []
    seen_ids = set()
    round_idx = 0
    while len(selected) < question_count:
        added_this_round = False
        for sid in skill_ids:
            q_list = by_skill.get(sid, [])
            if round_idx < len(q_list):
                q = q_list[round_idx]
                if q.id not in seen_ids:
                    selected.append(q)
                    seen_ids.add(q.id)
                    added_this_round = True
                    if len(selected) >= question_count:
                        break
        if not added_this_round:
            break
        round_idx += 1

    if not selected:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No validated assessment questions found for the selected job role.",
        )
    return selected


def _to_public_questions(questions: List[AssessmentQuestion]) -> List[AssessmentQuestionPublic]:
    return [
        AssessmentQuestionPublic(
            id=q.id,
            skill_id=q.skill_id,
            skill_name=q.skill.name if q.skill else "Core Skill",
            difficulty=q.difficulty,
            question_type=q.question_type,
            prompt=q.prompt,
            options=[
                AssessmentOptionPublic(
                    id=opt.id,
                    option_label=opt.option_label,
                    option_text=opt.option_text,
                )
                for opt in sorted(q.options, key=lambda o: o.sort_order)
            ],
        )
        for q in questions
    ]


@router.post("/start", response_model=AssessmentSessionResponse, status_code=status.HTTP_201_CREATED)
def start_assessment(
    payload: AssessmentStartRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Create a personalized diagnostic assessment session for the student's target role."""
    target_role_id = payload.job_role_id or profile.job_role_id
    if not target_role_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select a target job role before starting an assessment.",
        )

    role = db.get(JobRole, target_role_id)
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job role not found.")

    questions = _select_questions_for_role(
        db=db,
        role=role,
        question_count=payload.question_count,
        include_ai_question=payload.include_ai_question,
        settings=settings,
    )
    template = db.scalar(
        select(AssessmentTemplate).where(AssessmentTemplate.job_role_id == role.id, AssessmentTemplate.is_active.is_(True))
    )

    assessment = StudentAssessment(
        student_id=profile.id,
        job_role_id=role.id,
        template_id=template.id if template else None,
        status="in_progress",
        total_questions=len(questions),
        question_ids=[str(q.id) for q in questions],
    )
    db.add(assessment)
    db.commit()
    db.refresh(assessment)

    return AssessmentSessionResponse(
        assessment_id=assessment.id,
        job_role_id=role.id,
        job_role_title=role.title,
        status=assessment.status,
        total_questions=assessment.total_questions,
        started_at=assessment.started_at,
        questions=_to_public_questions(questions),
    )


@router.get("/history", response_model=List[AssessmentHistoryItem])
def list_assessment_history(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Return chronological assessment attempts for the authenticated student."""
    rows = db.scalars(
        select(StudentAssessment)
        .where(StudentAssessment.student_id == profile.id)
        .order_by(StudentAssessment.started_at.desc())
    ).all()
    roles = {r.id: r.title for r in db.scalars(select(JobRole)).all()}
    return [
        AssessmentHistoryItem(
            assessment_id=row.id,
            job_role_id=row.job_role_id,
            job_role_title=roles.get(row.job_role_id, "Target Role"),
            overall_score=row.overall_score,
            total_questions=row.total_questions,
            correct_answers=row.correct_answers,
            status=row.status,
            started_at=row.started_at,
            completed_at=row.completed_at,
        )
        for row in rows
    ]


def _build_completed_assessment_result(
    db: Session,
    assessment: StudentAssessment,
) -> AssessmentResultResponse:
    """Assemble deterministic scores, historical delta, and per-question explanations."""
    responses = db.scalars(
        select(AssessmentResponse).where(AssessmentResponse.assessment_id == assessment.id)
    ).all()
    resp_by_qid = {r.question_id: r for r in responses}

    ordered_qids = [uuid.UUID(qid) for qid in (assessment.question_ids or [])] or list(resp_by_qid.keys())
    questions_raw = db.scalars(
        select(AssessmentQuestion)
        .options(selectinload(AssessmentQuestion.options), selectinload(AssessmentQuestion.skill))
        .where(AssessmentQuestion.id.in_(ordered_qids))
    ).all()
    q_map = {q.id: q for q in questions_raw}
    ordered_questions = [q_map[qid] for qid in ordered_qids if qid in q_map]
    domains = {d.id: d.name for d in db.scalars(select(CompetencyDomain)).all()}

    eval_inputs: List[EvaluatedQuestionInput] = []
    reviews: List[QuestionReviewItem] = []

    for q in ordered_questions:
        resp = resp_by_qid.get(q.id)
        if not resp:
            continue
        opt_map = {opt.id: opt for opt in q.options}
        chosen_opt = opt_map.get(resp.selected_option_id) if resp.selected_option_id else None
        correct_opt = next((opt for opt in q.options if opt.is_correct), None)

        eval_inputs.append(
            EvaluatedQuestionInput(
                question_id=str(q.id),
                skill_id=str(q.skill_id),
                skill_name=q.skill.name if q.skill else "Core Skill",
                domain_name=domains.get(q.domain_id, "Core Competencies"),
                difficulty=q.difficulty,
                is_correct=bool(resp.is_correct),
            )
        )
        reviews.append(
            QuestionReviewItem(
                question_id=q.id,
                skill_id=q.skill_id,
                skill_name=q.skill.name if q.skill else "Core Skill",
                difficulty=q.difficulty,
                question_type=q.question_type,
                prompt=q.prompt,
                selected_option_id=chosen_opt.id if chosen_opt else None,
                selected_option_label=chosen_opt.option_label if chosen_opt else None,
                selected_option_text=chosen_opt.option_text if chosen_opt else None,
                correct_option_id=correct_opt.id if correct_opt else None,
                correct_option_label=correct_opt.option_label if correct_opt else None,
                correct_option_text=correct_opt.option_text if correct_opt else None,
                is_correct=bool(resp.is_correct),
                explanation=q.explanation,
                time_spent_seconds=resp.time_spent_seconds,
            )
        )

    summary = calculate_assessment_scores(eval_inputs)

    # Historical comparison against previous completed attempt (same role preferred)
    prev_same_role = db.scalar(
        select(StudentAssessment)
        .where(
            StudentAssessment.student_id == assessment.student_id,
            StudentAssessment.status == "completed",
            StudentAssessment.id != assessment.id,
            StudentAssessment.job_role_id == assessment.job_role_id,
            StudentAssessment.completed_at <= (assessment.completed_at or datetime.now(timezone.utc)),
        )
        .order_by(StudentAssessment.completed_at.desc())
        .limit(1)
    )
    prev_attempt = prev_same_role or db.scalar(
        select(StudentAssessment)
        .where(
            StudentAssessment.student_id == assessment.student_id,
            StudentAssessment.status == "completed",
            StudentAssessment.id != assessment.id,
            StudentAssessment.completed_at <= (assessment.completed_at or datetime.now(timezone.utc)),
        )
        .order_by(StudentAssessment.completed_at.desc())
        .limit(1)
    )

    previous_score: Optional[float] = (
        round(float(prev_attempt.overall_score), 2)
        if prev_attempt and prev_attempt.overall_score is not None
        else None
    )
    score_delta: Optional[float] = (
        round(summary.overall_score - previous_score, 2)
        if previous_score is not None
        else None
    )

    role = db.get(JobRole, assessment.job_role_id)
    return AssessmentResultResponse(
        assessment_id=assessment.id,
        job_role_id=assessment.job_role_id,
        job_role_title=role.title if role else "Target Role",
        status=assessment.status,
        overall_score=summary.overall_score,
        total_questions=summary.total_questions,
        correct_answers=summary.correct_answers,
        skill_scores=[
            SkillScoreResponse(
                skill_id=s.skill_id,
                skill_name=s.skill_name,
                score=s.score,
                proficiency_level=s.proficiency_level,
                questions_answered=s.questions_answered,
                correct_count=s.correct_count,
            )
            for s in summary.skill_scores
        ],
        domain_scores=summary.domain_scores,
        strongest_skills=summary.strongest_skills,
        weakest_skills=summary.weakest_skills,
        previous_score=previous_score,
        score_delta=score_delta,
        question_reviews=reviews,
        completed_at=assessment.completed_at or datetime.now(timezone.utc),
    )


@router.get("/{assessment_id}/result", response_model=AssessmentResultResponse)
def get_assessment_result(
    assessment_id: uuid.UUID,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Retrieve full scored results and per-question explanations for a completed assessment."""
    assessment = db.get(StudentAssessment, assessment_id)
    if not assessment or assessment.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assessment not found.")
    if assessment.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Results are only available after the assessment is submitted.",
        )
    return _build_completed_assessment_result(db, assessment)


@router.get("/{assessment_id}", response_model=AssessmentSessionResponse)
def get_assessment_session(
    assessment_id: uuid.UUID,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Retrieve an existing assessment session owned by the authenticated student."""
    assessment = db.get(StudentAssessment, assessment_id)
    if not assessment or assessment.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assessment not found.")

    role = db.get(JobRole, assessment.job_role_id)
    q_uuids = [uuid.UUID(qid) for qid in (assessment.question_ids or [])]
    questions_raw = db.scalars(
        select(AssessmentQuestion)
        .options(selectinload(AssessmentQuestion.options), selectinload(AssessmentQuestion.skill))
        .where(AssessmentQuestion.id.in_(q_uuids))
    ).all()
    q_map = {str(q.id): q for q in questions_raw}
    ordered_questions = [q_map[qid] for qid in (assessment.question_ids or []) if qid in q_map]

    return AssessmentSessionResponse(
        assessment_id=assessment.id,
        job_role_id=assessment.job_role_id,
        job_role_title=role.title if role else "Target Role",
        status=assessment.status,
        total_questions=assessment.total_questions,
        started_at=assessment.started_at,
        questions=_to_public_questions(ordered_questions),
    )


@router.post("/{assessment_id}/submit", response_model=AssessmentResultResponse)
def submit_assessment(
    assessment_id: uuid.UUID,
    payload: AssessmentSubmitRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Evaluate student responses deterministically and persist skill scores."""
    assessment = db.get(StudentAssessment, assessment_id)
    if not assessment or assessment.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assessment not found.")
    if assessment.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This assessment has already been submitted.",
        )

    expected_q_ids = set(assessment.question_ids or [])
    submitted_q_ids = {str(ans.question_id) for ans in payload.answers}
    if expected_q_ids and submitted_q_ids != expected_q_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="All assessment questions must be answered before submission.",
        )

    q_uuids = [ans.question_id for ans in payload.answers]
    questions = {
        q.id: q
        for q in db.scalars(
            select(AssessmentQuestion)
            .options(selectinload(AssessmentQuestion.options), selectinload(AssessmentQuestion.skill))
            .where(AssessmentQuestion.id.in_(q_uuids))
        ).all()
    }
    domains = {d.id: d.name for d in db.scalars(select(CompetencyDomain)).all()}

    eval_inputs: List[EvaluatedQuestionInput] = []
    now = datetime.now(timezone.utc)

    for ans in payload.answers:
        question = questions.get(ans.question_id)
        if not question:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown question ID: {ans.question_id}",
            )
        opt_map = {opt.id: opt for opt in question.options}
        chosen_opt = opt_map.get(ans.selected_option_id)
        if not chosen_opt:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Selected option does not belong to question {ans.question_id}",
            )

        is_correct = bool(chosen_opt.is_correct)
        db.add(
            AssessmentResponse(
                assessment_id=assessment.id,
                question_id=question.id,
                selected_option_id=chosen_opt.id,
                is_correct=is_correct,
                time_spent_seconds=ans.time_spent_seconds,
                answered_at=now,
            )
        )
        eval_inputs.append(
            EvaluatedQuestionInput(
                question_id=str(question.id),
                skill_id=str(question.skill_id),
                skill_name=question.skill.name if question.skill else "Core Skill",
                domain_name=domains.get(question.domain_id, "Core Competencies"),
                difficulty=question.difficulty,
                is_correct=is_correct,
            )
        )

    summary = calculate_assessment_scores(eval_inputs)

    assessment.status = "completed"
    assessment.overall_score = summary.overall_score
    assessment.correct_answers = summary.correct_answers
    assessment.domain_scores = summary.domain_scores
    assessment.completed_at = now

    for sk_score in summary.skill_scores:
        db.add(
            StudentSkillScore(
                student_id=profile.id,
                skill_id=uuid.UUID(sk_score.skill_id),
                assessment_id=assessment.id,
                score=sk_score.score,
                proficiency_level=sk_score.proficiency_level,
                recorded_at=now,
            )
        )

    db.commit()
    db.refresh(assessment)
    return _build_completed_assessment_result(db, assessment)
