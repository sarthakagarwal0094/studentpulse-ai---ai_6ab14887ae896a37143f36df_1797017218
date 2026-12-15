"""Integration tests for Voice Mock Interview, College Exam Marks, and GitHub Project Evaluation."""

import io
import uuid
from unittest.mock import patch

from sqlalchemy import select

from app.integrations.github_service import GitHubRepoSnapshot
from app.models.entities import JobRole
from tests.conftest import make_auth_headers


def _onboard_student(client, TestingSessionLocal, user_id: uuid.UUID, email: str, name: str):
    with TestingSessionLocal() as db:
        role = db.scalar(select(JobRole).where(JobRole.slug == "backend-engineer"))
        assert role is not None
        role_id = str(role.id)
        cat_id = str(role.category_id)

    headers = make_auth_headers(user_id, email, name)
    resp = client.post(
        "/api/profile/onboarding",
        headers=headers,
        json={
            "institution_name": "State Engineering University",
            "program_name": "B.Tech Computer Science",
            "specialization": "Computer Science & Engineering",
            "current_semester": 6,
            "academic_year": "Third Year (Junior)",
            "career_category_id": cat_id,
            "job_role_id": role_id,
            "courses": [
                {"subject_name": "Database Management Systems", "subject_code": "CS501", "semester": 5, "credits": 4},
                {"subject_name": "Operating Systems", "subject_code": "CS502", "semester": 5, "credits": 4},
            ],
        },
    )
    assert resp.status_code == 200, resp.text
    return headers, role_id


def test_mock_interview_lifecycle_and_student_isolation(test_env):
    client, TestingSessionLocal = test_env
    headers_a, role_id = _onboard_student(client, TestingSessionLocal, uuid.uuid4(), "alice@uni.edu", "Alice")
    headers_b, _ = _onboard_student(client, TestingSessionLocal, uuid.uuid4(), "bob@uni.edu", "Bob")

    # Start a 3-question interview
    start_resp = client.post(
        "/api/interviews/start",
        headers=headers_a,
        json={"job_role_id": role_id, "question_count": 3},
    )
    assert start_resp.status_code == 201, start_resp.text
    session = start_resp.json()
    interview_id = session["interview_id"]
    assert session["total_questions"] == 3
    assert session["status"] == "in_progress"
    assert len(session["turns"]) == 3

    turn1 = session["turns"][0]
    turn2 = session["turns"][1]

    # Reject invalid audio file extension and empty audio
    bad_ext = client.post(
        f"/api/interviews/{interview_id}/turns/{turn1['id']}/transcribe",
        headers=headers_a,
        files={"audio": ("notes.txt", io.BytesIO(b"hello"), "text/plain")},
    )
    assert bad_ext.status_code == 400

    empty_audio = client.post(
        f"/api/interviews/{interview_id}/turns/{turn1['id']}/transcribe",
        headers=headers_a,
        files={"audio": ("answer.wav", io.BytesIO(b""), "audio/wav")},
    )
    assert empty_audio.status_code == 400

    # Mock Groq Whisper STT for audio upload endpoints while exercising full multipart parsing & DB persistence
    fake_stt = {
        "transcript": (
            "Normalized PostgreSQL tables reduce redundancy while composite B-tree indexes speed up filtered joins."
        ),
        "duration_seconds": 5.4,
        "model": "whisper-large-v3-turbo",
    }
    with patch("app.integrations.gemini_service.GeminiAdvisorService.transcribe_interview_audio", return_value=fake_stt):
        trans_resp = client.post(
            f"/api/interviews/{interview_id}/turns/{turn1['id']}/transcribe",
            headers=headers_a,
            files={"audio": ("turn1.wav", io.BytesIO(b"RIFF0000WAVE"), "audio/wav")},
        )
        assert trans_resp.status_code == 200, trans_resp.text
        assert trans_resp.json()["transcription_model"] == "whisper-large-v3-turbo"
        assert "Normalized PostgreSQL" in trans_resp.json()["transcript_text"]

        # Evaluate edited transcript on turn 1
        eval_resp = client.post(
            f"/api/interviews/{interview_id}/turns/{turn1['id']}/evaluate",
            headers=headers_a,
            json={"transcript_text": trans_resp.json()["transcript_text"]},
        )
        assert eval_resp.status_code == 200, eval_resp.text
        assert eval_resp.json()["turn_score"] > 0

        # Combined WhisperFlow answer-audio endpoint on turn 2
        combo_resp = client.post(
            f"/api/interviews/{interview_id}/turns/{turn2['id']}/answer-audio",
            headers=headers_a,
            files={"audio": ("turn2.webm", io.BytesIO(b"WEBM_BYTES"), "audio/webm")},
        )
        assert combo_resp.status_code == 200, combo_resp.text
        assert combo_resp.json()["turn_score"] > 0
        assert combo_resp.json()["transcription_model"] == "whisper-large-v3-turbo"

    # Cross-student isolation check
    assert client.get(f"/api/interviews/{interview_id}", headers=headers_b).status_code == 404
    assert client.post(f"/api/interviews/{interview_id}/complete", headers=headers_b).status_code == 404

    # Complete interview & check history
    complete_resp = client.post(f"/api/interviews/{interview_id}/complete", headers=headers_a)
    assert complete_resp.status_code == 200, complete_resp.text
    completed = complete_resp.json()
    assert completed["status"] == "completed"
    assert completed["answered_count"] == 2
    assert completed["overall_score"] > 0

    history_resp = client.get("/api/interviews/history", headers=headers_a)
    assert history_resp.status_code == 200
    assert len(history_resp.json()) == 1
    assert history_resp.json()[0]["interview_id"] == interview_id


def test_college_exam_formats_and_subject_marks_lifecycle(test_env):
    client, TestingSessionLocal = test_env
    headers_a, _ = _onboard_student(client, TestingSessionLocal, uuid.uuid4(), "marks_a@uni.edu", "Maya")
    headers_b, _ = _onboard_student(client, TestingSessionLocal, uuid.uuid4(), "marks_b@uni.edu", "Ravi")

    # Auto-create default MSE1/MSE2/ESE format
    fmt_resp = client.get("/api/academic-marks/formats", headers=headers_a)
    assert fmt_resp.status_code == 200
    formats = fmt_resp.json()
    assert len(formats) == 1
    assert [c["code"] for c in formats[0]["components"]] == ["MSE1", "MSE2", "ESE"]

    # Reject weights != 100%
    bad_fmt = client.post(
        "/api/academic-marks/formats",
        headers=headers_a,
        json={
            "name": "Invalid Format",
            "components": [
                {"code": "MSE1", "name": "Mid Sem 1", "max_marks": 30, "weight_percentage": 40},
                {"code": "ESE", "name": "End Sem", "max_marks": 100, "weight_percentage": 40},
            ],
            "set_active": True,
        },
    )
    assert bad_fmt.status_code == 422

    # Create valid custom MSE1 + MSE2 + LAB + ESE format
    custom_fmt = client.post(
        "/api/academic-marks/formats",
        headers=headers_a,
        json={
            "name": "Engineering Pattern with Lab",
            "components": [
                {"code": "MSE1", "name": "MSE 1", "max_marks": 30, "weight_percentage": 15},
                {"code": "MSE2", "name": "MSE 2", "max_marks": 30, "weight_percentage": 15},
                {"code": "LAB", "name": "Lab Practical", "max_marks": 50, "weight_percentage": 20},
                {"code": "ESE", "name": "End Semester Exam", "max_marks": 100, "weight_percentage": 50},
            ],
            "set_active": True,
        },
    )
    assert custom_fmt.status_code == 201, custom_fmt.text
    custom_fmt_id = custom_fmt.json()["id"]

    # List enrolled courses and upsert subject marks for DBMS
    courses = client.get("/api/courses", headers=headers_a).json()
    dbms_course = next(c for c in courses if "Database" in c["subject_name"])
    course_id = dbms_course["id"]

    # Reject marks exceeding max_marks
    too_high = client.put(
        f"/api/academic-marks/courses/{course_id}",
        headers=headers_a,
        json={
            "marks": [
                {"component_code": "MSE1", "component_name": "MSE 1", "marks_obtained": 35, "max_marks": 30, "weight_percentage": 15}
            ]
        },
    )
    assert too_high.status_code == 400

    upsert_resp = client.put(
        f"/api/academic-marks/courses/{course_id}",
        headers=headers_a,
        json={
            "exam_format_id": custom_fmt_id,
            "marks": [
                {"component_code": "MSE1", "component_name": "MSE 1", "marks_obtained": 21, "max_marks": 30, "weight_percentage": 15},
                {"component_code": "MSE2", "component_name": "MSE 2", "marks_obtained": 27, "max_marks": 30, "weight_percentage": 15},
                {"component_code": "LAB", "component_name": "Lab Practical", "marks_obtained": 45, "max_marks": 50, "weight_percentage": 20},
                {"component_code": "ESE", "component_name": "End Semester Exam", "marks_obtained": 88, "max_marks": 100, "weight_percentage": 50},
            ],
        },
    )
    assert upsert_resp.status_code == 200, upsert_resp.text
    subject_eval = upsert_resp.json()
    # 0.15*70 + 0.15*90 + 0.20*90 + 0.50*88 = 10.5 + 13.5 + 18 + 44 = 86.0
    assert subject_eval["weighted_score"] == 86.0
    assert subject_eval["trend"] == "Improving"
    assert subject_eval["judgment_tier"] == "Strong Subject Mastery"
    assert "SQL" in subject_eval["mapped_skills"]

    summary_resp = client.get("/api/academic-marks/summary", headers=headers_a)
    assert summary_resp.status_code == 200
    assert summary_resp.json()["overall_academic_score"] == 86.0
    assert summary_resp.json()["graded_subjects_count"] == 1

    # Cross-student isolation & delete mark component
    assert client.put(
        f"/api/academic-marks/courses/{course_id}",
        headers=headers_b,
        json={"marks": [{"component_code": "MSE1", "component_name": "MSE 1", "marks_obtained": 10, "max_marks": 30, "weight_percentage": 20}]},
    ).status_code == 404
    assert client.delete(f"/api/academic-marks/formats/{custom_fmt_id}", headers=headers_b).status_code == 404

    del_resp = client.delete(f"/api/academic-marks/courses/{course_id}/LAB", headers=headers_a)
    assert del_resp.status_code == 204


def test_github_project_evaluation_lifecycle_and_isolation(test_env):
    client, TestingSessionLocal = test_env
    headers_a, role_id = _onboard_student(client, TestingSessionLocal, uuid.uuid4(), "proj_a@uni.edu", "Neha")
    headers_b, _ = _onboard_student(client, TestingSessionLocal, uuid.uuid4(), "proj_b@uni.edu", "Karan")

    snapshot = GitHubRepoSnapshot(
        github_url="https://github.com/neha-dev/fastapi-sql-service",
        owner="neha-dev",
        repo="fastapi-sql-service",
        default_branch="main",
        description="REST API service in FastAPI with PostgreSQL migrations and pytest suite",
        readme_text=(
            "# FastAPI SQL Service\n"
            "## Architecture & Setup\n"
            "Built with FastAPI, SQLAlchemy, PostgreSQL migrations, REST API endpoints, and pytest coverage.\n"
            + ("Endpoint usage and setup instructions. " * 15)
        ),
        readme_found=True,
        total_files_scanned=7,
        extension_breakdown={".py": 4, ".sql": 1, ".md": 1, ".txt": 1},
        file_paths=[
            "README.md",
            "main.py",
            "app/routes.py",
            "app/models.py",
            "tests/test_routes.py",
            "migrations/001.sql",
            "requirements.txt",
        ],
    )

    with patch("app.integrations.github_service.GitHubRepoInspector.fetch_repository", return_value=snapshot):
        eval_resp = client.post(
            "/api/projects/evaluate",
            headers=headers_a,
            json={"github_url": "https://github.com/neha-dev/fastapi-sql-service", "job_role_id": role_id},
        )
    assert eval_resp.status_code == 201, eval_resp.text
    proj = eval_resp.json()
    eval_id = proj["id"]
    assert proj["repo_owner"] == "neha-dev"
    assert proj["repo_name"] == "fastapi-sql-service"
    assert proj["readme_found"] is True
    assert proj["extension_breakdown"][".py"] == 4
    assert "Python" in proj["detected_tech_stack"]
    assert proj["project_score"] > 60.0

    # Listing & single retrieval
    assert len(client.get("/api/projects", headers=headers_a).json()) == 1
    assert client.get(f"/api/projects/{eval_id}", headers=headers_a).status_code == 200

    # Student B isolation & deletion
    assert client.get(f"/api/projects/{eval_id}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/projects/{eval_id}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/projects/{eval_id}", headers=headers_a).status_code == 204
    assert len(client.get("/api/projects", headers=headers_a).json()) == 0
