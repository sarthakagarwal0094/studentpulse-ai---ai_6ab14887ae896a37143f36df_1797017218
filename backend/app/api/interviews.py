"""Voice mock interview router powered by Groq Whisper STT and Groq/Gemini evaluation."""

import uuid
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.security import get_or_create_student_profile
from app.integrations.gemini_service import GeminiAdvisorService
from app.models.entities import (
    JobRole,
    JobRoleSkill,
    MockInterview,
    MockInterviewTurn,
    Profile,
    Skill,
)
from app.schemas.schemas import (
    MockInterviewEvaluateRequest,
    MockInterviewHistoryItem,
    MockInterviewSessionResponse,
    MockInterviewStartRequest,
    MockInterviewTurnResponse,
    WhisperTranscriptionResponse,
)
from app.services.intelligence_service import get_latest_student_skill_scores

router = APIRouter(prefix="/interviews", tags=["Mock Interviews (Whisper)"])

_MAX_AUDIO_BYTES = 25 * 1024 * 1024
_ALLOWED_AUDIO_EXTENSIONS = {".webm", ".wav", ".mp3", ".m4a", ".ogg", ".flac", ".mp4", ".mpeg", ".mpga"}


def _serialize_turn(turn: MockInterviewTurn) -> MockInterviewTurnResponse:
    return MockInterviewTurnResponse(
        id=turn.id,
        turn_number=turn.turn_number,
        skill_id=turn.skill_id,
        skill_name=turn.skill_name,
        difficulty=turn.difficulty,
        question_text=turn.question_text,
        transcript_text=turn.transcript_text,
        audio_duration_seconds=turn.audio_duration_seconds,
        transcription_model=turn.transcription_model,
        technical_accuracy=turn.technical_accuracy,
        clarity_score=turn.clarity_score,
        completeness_score=turn.completeness_score,
        turn_score=turn.turn_score,
        strengths=turn.strengths or [],
        improvements=turn.improvements or [],
        ai_feedback=turn.ai_feedback,
        evaluation_source=turn.evaluation_source,
        answered_at=turn.answered_at,
    )


def _serialize_interview(db: Session, interview: MockInterview) -> MockInterviewSessionResponse:
    role = db.get(JobRole, interview.job_role_id)
    turns = sorted(interview.turns, key=lambda t: t.turn_number)
    answered_count = sum(1 for t in turns if t.turn_score is not None)
    return MockInterviewSessionResponse(
        interview_id=interview.id,
        job_role_id=interview.job_role_id,
        job_role_title=role.title if role else "Target Role",
        status=interview.status,
        total_questions=interview.total_questions,
        answered_count=answered_count,
        overall_score=interview.overall_score,
        technical_score=interview.technical_score,
        communication_score=interview.communication_score,
        ai_summary=interview.ai_summary,
        started_at=interview.started_at,
        completed_at=interview.completed_at,
        turns=[_serialize_turn(t) for t in turns],
    )


def _load_owned_turn(
    db: Session,
    interview_id: uuid.UUID,
    turn_id: uuid.UUID,
    student_id: uuid.UUID,
) -> tuple[MockInterview, MockInterviewTurn]:
    interview = db.scalar(
        select(MockInterview)
        .options(selectinload(MockInterview.turns))
        .where(MockInterview.id == interview_id)
    )
    if not interview or interview.student_id != student_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mock interview session not found.")
    turn = next((t for t in interview.turns if t.id == turn_id), None)
    if not turn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview question turn not found.")
    return interview, turn


def _validate_and_read_audio(audio: UploadFile) -> tuple[bytes, str]:
    filename = (audio.filename or "answer.webm").strip() or "answer.webm"
    ext = ("." + filename.rsplit(".", 1)[-1].lower()) if "." in filename else ".webm"
    if ext not in _ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported audio format '{ext}'. Upload webm, wav, mp3, m4a, ogg, or flac.",
        )
    audio_bytes = audio.file.read(_MAX_AUDIO_BYTES + 1)
    if not audio_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded audio file is empty.")
    if len(audio_bytes) > _MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Audio recording exceeds 25 MB upload limit.",
        )
    return audio_bytes, filename


@router.post("/start", response_model=MockInterviewSessionResponse, status_code=status.HTTP_201_CREATED)
def start_mock_interview(
    payload: MockInterviewStartRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Create a personalized spoken mock interview tailored to the student's target career and skill gaps."""
    target_role_id = payload.job_role_id or profile.job_role_id
    if not target_role_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select a target job role before starting a mock interview.",
        )
    role = db.get(JobRole, target_role_id)
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job role not found.")

    role_skills = db.scalars(
        select(JobRoleSkill)
        .where(JobRoleSkill.job_role_id == role.id)
        .order_by(JobRoleSkill.importance_weight.desc())
    ).all()
    if not role_skills:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected job role has no mapped skills.",
        )

    latest_scores = get_latest_student_skill_scores(db, profile.id)
    skill_map = {s.id: s for s in db.scalars(select(Skill)).all()}

    # Prioritize larger gaps / core skills first for high-impact interview prep
    skill_candidates = []
    for req in role_skills:
        sk = skill_map.get(req.skill_id)
        if not sk:
            continue
        score = latest_scores.get(str(sk.id), 0.0)
        gap = max(0.0, float(req.industry_benchmark_score) - score)
        diff = "beginner" if score < 40 else ("advanced" if score >= 75 else "intermediate")
        skill_candidates.append(
            {
                "skill_id": str(sk.id),
                "skill_name": sk.name,
                "difficulty": diff,
                "priority": gap * float(req.importance_weight),
            }
        )
    skill_candidates.sort(key=lambda s: (-s["priority"], s["skill_name"]))

    advisor = GeminiAdvisorService(settings)
    generated_questions = advisor.generate_mock_interview_questions(
        job_role_title=role.title,
        skill_candidates=skill_candidates,
        question_count=payload.question_count,
    )

    interview = MockInterview(
        student_id=profile.id,
        job_role_id=role.id,
        status="in_progress",
        total_questions=len(generated_questions),
    )
    db.add(interview)
    db.flush()

    for idx, q in enumerate(generated_questions, start=1):
        sid = uuid.UUID(q["skill_id"]) if q.get("skill_id") else None
        db.add(
            MockInterviewTurn(
                interview_id=interview.id,
                turn_number=idx,
                skill_id=sid,
                skill_name=q["skill_name"],
                difficulty=q.get("difficulty", "intermediate"),
                question_text=q["question_text"],
            )
        )

    db.commit()
    loaded = db.scalar(
        select(MockInterview)
        .options(selectinload(MockInterview.turns))
        .where(MockInterview.id == interview.id)
    )
    return _serialize_interview(db, loaded)


@router.get("/history", response_model=List[MockInterviewHistoryItem])
def list_mock_interview_history(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """List chronological mock interview sessions owned by the authenticated student."""
    rows = db.scalars(
        select(MockInterview)
        .where(MockInterview.student_id == profile.id)
        .order_by(MockInterview.started_at.desc())
    ).all()
    roles = {r.id: r.title for r in db.scalars(select(JobRole)).all()}
    return [
        MockInterviewHistoryItem(
            interview_id=row.id,
            job_role_title=roles.get(row.job_role_id, "Target Role"),
            status=row.status,
            total_questions=row.total_questions,
            overall_score=row.overall_score,
            technical_score=row.technical_score,
            communication_score=row.communication_score,
            started_at=row.started_at,
            completed_at=row.completed_at,
        )
        for row in rows
    ]


@router.get("/{interview_id}", response_model=MockInterviewSessionResponse)
def get_mock_interview(
    interview_id: uuid.UUID,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Retrieve a mock interview session and its question/answer turns."""
    interview = db.scalar(
        select(MockInterview)
        .options(selectinload(MockInterview.turns))
        .where(MockInterview.id == interview_id)
    )
    if not interview or interview.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mock interview session not found.")
    return _serialize_interview(db, interview)


@router.post("/{interview_id}/turns/{turn_id}/transcribe", response_model=WhisperTranscriptionResponse)
def transcribe_turn_audio(
    interview_id: uuid.UUID,
    turn_id: uuid.UUID,
    audio: UploadFile = File(...),
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Convert candidate's spoken audio answer to text using Groq Whisper."""
    interview, turn = _load_owned_turn(db, interview_id, turn_id, profile.id)
    if interview.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot modify a completed mock interview.",
        )
    audio_bytes, filename = _validate_and_read_audio(audio)
    advisor = GeminiAdvisorService(settings)
    try:
        stt = advisor.transcribe_interview_audio(audio_bytes, filename=filename)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    turn.transcript_text = stt["transcript"]
    turn.audio_duration_seconds = stt.get("duration_seconds")
    turn.transcription_model = stt.get("model")
    db.commit()

    return WhisperTranscriptionResponse(
        turn_id=turn.id,
        transcript_text=stt["transcript"],
        audio_duration_seconds=stt.get("duration_seconds"),
        transcription_model=stt["model"],
    )


def _apply_turn_evaluation(
    db: Session,
    interview: MockInterview,
    turn: MockInterviewTurn,
    transcript_text: str,
    audio_duration_seconds,
    transcription_model,
    settings: Settings,
) -> MockInterviewTurnResponse:
    role = db.get(JobRole, interview.job_role_id)
    advisor = GeminiAdvisorService(settings)
    eval_res = advisor.evaluate_interview_answer(
        question_text=turn.question_text,
        skill_name=turn.skill_name,
        job_role_title=role.title if role else "Target Role",
        transcript_text=transcript_text,
    )
    turn.transcript_text = transcript_text.strip()
    if audio_duration_seconds is not None:
        turn.audio_duration_seconds = audio_duration_seconds
    if transcription_model:
        turn.transcription_model = transcription_model
    turn.technical_accuracy = eval_res["technical_accuracy"]
    turn.clarity_score = eval_res["clarity_score"]
    turn.completeness_score = eval_res["completeness_score"]
    turn.turn_score = eval_res["turn_score"]
    turn.strengths = eval_res["strengths"]
    turn.improvements = eval_res["improvements"]
    turn.ai_feedback = eval_res["feedback"]
    turn.evaluation_source = eval_res["source"]
    turn.answered_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(turn)
    return _serialize_turn(turn)


@router.post("/{interview_id}/turns/{turn_id}/evaluate", response_model=MockInterviewTurnResponse)
def evaluate_turn_transcript(
    interview_id: uuid.UUID,
    turn_id: uuid.UUID,
    payload: MockInterviewEvaluateRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Evaluate a transcribed spoken answer using Groq (openai/gpt-oss-120b) with Gemini fallback."""
    interview, turn = _load_owned_turn(db, interview_id, turn_id, profile.id)
    if interview.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This mock interview has already been completed.",
        )
    return _apply_turn_evaluation(
        db=db,
        interview=interview,
        turn=turn,
        transcript_text=payload.transcript_text,
        audio_duration_seconds=payload.audio_duration_seconds or turn.audio_duration_seconds,
        transcription_model=payload.transcription_model or turn.transcription_model,
        settings=settings,
    )


@router.post("/{interview_id}/turns/{turn_id}/answer-audio", response_model=MockInterviewTurnResponse)
def transcribe_and_evaluate_turn_audio(
    interview_id: uuid.UUID,
    turn_id: uuid.UUID,
    audio: UploadFile = File(...),
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Combined Whisperflow pipeline: transcribe candidate audio via Groq Whisper and evaluate immediately."""
    interview, turn = _load_owned_turn(db, interview_id, turn_id, profile.id)
    if interview.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This mock interview has already been completed.",
        )
    audio_bytes, filename = _validate_and_read_audio(audio)
    advisor = GeminiAdvisorService(settings)
    try:
        stt = advisor.transcribe_interview_audio(audio_bytes, filename=filename)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return _apply_turn_evaluation(
        db=db,
        interview=interview,
        turn=turn,
        transcript_text=stt["transcript"] or "(No speech detected)",
        audio_duration_seconds=stt.get("duration_seconds"),
        transcription_model=stt.get("model"),
        settings=settings,
    )


@router.post("/{interview_id}/complete", response_model=MockInterviewSessionResponse)
def complete_mock_interview(
    interview_id: uuid.UUID,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Finalize the mock interview, computing deterministic aggregate scores and coaching summary."""
    interview = db.scalar(
        select(MockInterview)
        .options(selectinload(MockInterview.turns))
        .where(MockInterview.id == interview_id)
    )
    if not interview or interview.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mock interview session not found.")

    answered = [t for t in interview.turns if t.turn_score is not None]
    if not answered:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Answer at least one interview question before completing the session.",
        )

    overall_score = round(sum(float(t.turn_score or 0.0) for t in answered) / len(answered), 2)
    tech_score = round(sum(float(t.technical_accuracy or 0.0) for t in answered) / len(answered), 2)
    comm_score = round(
        sum(((float(t.clarity_score or 0.0) + float(t.completeness_score or 0.0)) / 2.0) for t in answered)
        / len(answered),
        2,
    )

    role = db.get(JobRole, interview.job_role_id)
    advisor = GeminiAdvisorService(settings)
    summary_res = advisor.summarize_mock_interview(
        job_role_title=role.title if role else "Target Role",
        overall_score=overall_score,
        technical_score=tech_score,
        communication_score=comm_score,
        turn_summaries=[
            {
                "skill": t.skill_name,
                "turn_score": t.turn_score,
                "improvements": t.improvements or [],
            }
            for t in answered
        ],
    )

    interview.status = "completed"
    interview.overall_score = overall_score
    interview.technical_score = tech_score
    interview.communication_score = comm_score
    interview.ai_summary = summary_res["text"]
    interview.completed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(interview)
    return _serialize_interview(db, interview)
