"""Unit tests for WhisperFlow mock interview, college exam marks, and GitHub project evaluators."""

from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from app.algorithms.academic_marks import (
    DEFAULT_EXAM_COMPONENTS,
    RecordedMarkInput,
    evaluate_subject_marks,
)
from app.algorithms.project_evaluator import evaluate_github_project
from app.core.config import Settings
from app.integrations.gemini_service import GeminiAdvisorService
from app.integrations.github_service import extract_file_extension, parse_github_repo_url


def test_academic_marks_mse1_mse2_ese_weighting_and_trends():
    # Student improves from MSE1 (20/30 = 66.67%) -> MSE2 (24/30 = 80%) -> ESE (90/100 = 90%)
    marks = [
        RecordedMarkInput("MSE1", "Mid-Semester Exam 1", 20.0, 30.0, 20.0),
        RecordedMarkInput("MSE2", "Mid-Semester Exam 2", 24.0, 30.0, 20.0),
        RecordedMarkInput("ESE", "End-Semester Exam", 90.0, 100.0, 60.0),
    ]
    res = evaluate_subject_marks(
        course_id="c-1",
        subject_name="Database Management Systems",
        subject_code="CS401",
        semester=4,
        format_components=DEFAULT_EXAM_COMPONENTS,
        recorded_marks=marks,
        mapped_skills=["SQL", "Database Design"],
    )
    # 0.2 * 66.67 + 0.2 * 80 + 0.6 * 90 = 13.334 + 16 + 54 = 83.33
    assert res.weighted_score == pytest.approx(83.33, abs=0.05)
    assert res.evaluation_completeness_pct == 100.0
    assert res.trend == "Improving"
    assert res.judgment_tier == "Solid Conceptual Grasp"
    assert res.mapped_skills == ["SQL", "Database Design"]

    # Partial semester (only MSE1 + MSE2 entered -> 40% weight completeness, declining trend)
    declining = evaluate_subject_marks(
        course_id="c-2",
        subject_name="Operating Systems",
        subject_code="CS402",
        semester=4,
        format_components=DEFAULT_EXAM_COMPONENTS,
        recorded_marks=[
            RecordedMarkInput("MSE1", "Mid-Semester Exam 1", 24.0, 30.0, 20.0),
            RecordedMarkInput("MSE2", "Mid-Semester Exam 2", 12.0, 30.0, 20.0),
        ],
        mapped_skills=["Operating Systems"],
    )
    assert declining.weighted_score == pytest.approx(60.0, abs=0.05)
    assert declining.evaluation_completeness_pct == 40.0
    assert declining.trend == "Declining"
    assert declining.judgment_tier == "Developing Subject Knowledge"


def test_academic_marks_empty_subject_returns_not_graded():
    res = evaluate_subject_marks(
        course_id="c-empty",
        subject_name="Mathematics",
        subject_code="MA101",
        semester=1,
        format_components=DEFAULT_EXAM_COMPONENTS,
        recorded_marks=[],
        mapped_skills=["Statistics", "Probability"],
    )
    assert res.weighted_score == 0.0
    assert res.evaluation_completeness_pct == 0.0
    assert res.judgment_tier == "Not Graded Yet"
    assert res.trend == "No Exams Recorded"


def test_project_evaluator_scores_readme_extensions_and_role_alignment():
    strong_readme = (
        "# StudentPulse FastAPI Backend\n"
        "Architecture overview with PostgreSQL schema migration, REST API endpoints, JWT auth, "
        "unit tests with pytest, Docker deployment, and GitHub Actions CI setup instructions.\n"
        + ("Detailed setup usage feature documentation " * 25)
    )
    file_paths = [
        "README.md",
        "backend/main.py",
        "backend/app/routes.py",
        "backend/app/models.py",
        "backend/app/service.py",
        "backend/tests/test_api.py",
        "migrations/001_init.sql",
        "frontend/src/App.jsx",
        "frontend/src/Dashboard.jsx",
        "requirements.txt",
        "Dockerfile",
        ".github/workflows/ci.yml",
    ]
    ext_counts = {".py": 5, ".jsx": 2, ".sql": 1, ".md": 1, ".yml": 1, ".dockerfile": 1, ".txt": 1}
    metrics = evaluate_github_project(
        readme_text=strong_readme,
        repo_description="Full-stack FastAPI + React + PostgreSQL analytics app",
        extension_breakdown=ext_counts,
        file_paths=file_paths,
        role_skill_targets=[
            ("python", "Python", 1.5),
            ("sql", "SQL", 1.2),
            ("rest-apis", "REST APIs", 1.3),
            ("docker-containers", "Docker", 0.8),
        ],
    )
    assert metrics.documentation_score >= 85.0
    assert metrics.architecture_score >= 80.0
    assert metrics.role_alignment_score == 100.0
    assert metrics.project_score >= 85.0
    assert metrics.judgment_tier == "Production-Ready Alignment"
    assert "Python" in metrics.detected_tech_stack
    assert "Docker" in metrics.detected_tech_stack
    assert set(metrics.matched_role_skills) == {"Python", "SQL", "REST APIs", "Docker"}

    weak = evaluate_github_project(
        readme_text="",
        repo_description="",
        extension_breakdown={".py": 1},
        file_paths=["script.py"],
        role_skill_targets=[("python", "Python", 1.0), ("sql", "SQL", 1.0)],
    )
    assert weak.documentation_score == 0.0
    assert weak.role_alignment_score == 50.0
    assert weak.project_score < 35.0
    assert weak.judgment_tier == "Early Starter / Needs Documentation"


def test_github_url_parser_and_extension_extractor():
    assert parse_github_repo_url("https://github.com/fastapi/fastapi") == ("fastapi", "fastapi")
    assert parse_github_repo_url("https://www.github.com/encode/httpx.git") == ("encode", "httpx")
    assert parse_github_repo_url("github.com/my-org/student_repo/tree/main") == ("my-org", "student_repo")

    for bad_url in [
        "",
        "https://localhost:8000/owner/repo",
        "http://169.254.169.254/latest/meta-data",
        "https://gitlab.com/owner/repo",
        "https://github.com/onlyowner",
    ]:
        with pytest.raises(HTTPException) as exc:
            parse_github_repo_url(bad_url)
        assert exc.value.status_code == 400

    assert extract_file_extension("backend/Dockerfile") == ".dockerfile"
    assert extract_file_extension("frontend/src/App.JSX") == ".jsx"
    assert extract_file_extension("Makefile") == "[no-ext]"


def test_whisper_transcribe_primary_and_fallback_and_interview_eval():
    settings = Settings(
        groq_api_key="gsk_test_mock",
        groq_whisper_model="whisper-large-v3-turbo",
        groq_whisper_fallback_model="whisper-large-v3",
        gemini_api_key="",
        supabase_url="",
        supabase_anon_key="",
        supabase_jwt_secret="",
        database_url="sqlite:///./test.db",
    )
    service = GeminiAdvisorService(settings)

    # First model succeeds
    mock_groq = MagicMock()
    mock_groq.audio.transcriptions.create.return_value = SimpleNamespace(
        text="B-tree indexes improve SQL lookup speed from O(N) to O(log N).",
        duration=4.25,
    )
    service._groq_client = mock_groq
    stt = service.transcribe_interview_audio(b"RIFF....", filename="answer.wav")
    assert stt["model"] == "whisper-large-v3-turbo"
    assert stt["duration_seconds"] == 4.25
    assert "B-tree indexes" in stt["transcript"]

    # Primary Whisper fails -> falls back to whisper-large-v3
    mock_groq.audio.transcriptions.create.side_effect = [
        RuntimeError("turbo rate limit"),
        SimpleNamespace(text="Fallback transcript ready.", duration=2.0),
    ]
    stt_fb = service.transcribe_interview_audio(b"RIFF....", filename="answer.wav")
    assert stt_fb["model"] == "whisper-large-v3"
    assert stt_fb["transcript"] == "Fallback transcript ready."

    # Short < 3 words triggers brief answer rubric without external call
    brief = service.evaluate_interview_answer("Explain ACID", "SQL", "Backend Engineer", "not sure")
    assert brief["turn_score"] == 15.0
    assert brief["source"] == "deterministic_fallback"

    # Substantive answer with Groq JSON mocked
    mock_groq.chat.completions.create.return_value = SimpleNamespace(
        choices=[
            SimpleNamespace(
                message=SimpleNamespace(
                    content=(
                        '{"technical_accuracy": 88, "clarity_score": 80, "completeness_score": 84, '
                        '"strengths": ["Clear B-tree complexity explanation"], '
                        '"improvements": ["Mention write amplification tradeoff"], '
                        '"feedback": "Strong answer covering read complexity."}'
                    )
                )
            )
        ]
    )
    eval_res = service.evaluate_interview_answer(
        "How do database indexes work?",
        "SQL",
        "Backend Engineer",
        "B-tree indexes maintain sorted keys so lookups run in logarithmic time while speeding up WHERE queries.",
    )
    assert eval_res["source"] == "groq"
    # 0.50*88 + 0.25*84 + 0.25*80 = 44 + 21 + 20 = 85.0
    assert eval_res["turn_score"] == 85.0
    assert eval_res["strengths"] == ["Clear B-tree complexity explanation"]
