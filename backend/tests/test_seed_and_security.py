"""Unit and database tests for seed catalog completeness, URL normalization, JWT claims, and Gemini validation."""

import sys
import uuid
from pathlib import Path
from types import SimpleNamespace

import jwt
from sqlalchemy import func, select

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings
from app.core.database import normalize_database_url
from app.core.security import verify_supabase_token
from app.integrations.gemini_service import GeminiAdvisorService
from app.models.entities import (
    AssessmentOption,
    AssessmentQuestion,
    Competency,
    CompetencyDomain,
    JobRole,
    JobRoleSkill,
    Skill,
)
from app.seeds.seed_data import seed_all
from tests.conftest import TEST_JWT_SECRET


def test_normalize_database_url_handles_driver_and_special_chars():
    assert normalize_database_url("sqlite:///./local.db") == "sqlite:///./local.db"
    assert (
        normalize_database_url("postgres://user:pass@word@db.example.com:5432/postgres")
        == "postgresql+psycopg://user:pass%40word@db.example.com:5432/postgres"
    )
    assert (
        normalize_database_url("postgresql://postgres:abc#123@db.example.com:5432/postgres?sslmode=require")
        == "postgresql+psycopg://postgres:abc%23123@db.example.com:5432/postgres?sslmode=require"
    )
    assert (
        normalize_database_url("postgresql+psycopg://postgres:plain@db.example.com:5432/postgres")
        == "postgresql+psycopg://postgres:plain@db.example.com:5432/postgres"
    )


def test_google_oauth_jwt_metadata_claims_extracted():
    uid = uuid.uuid4()
    token = jwt.encode(
        {
            "sub": str(uid),
            "email": "oauth.student@university.edu",
            "aud": "authenticated",
            "role": "authenticated",
            "user_metadata": {
                "name": "OAuth Student",
                "picture": "https://example.com/avatar.png",
                "current_semester": "6",
            },
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )
    settings = Settings(supabase_jwt_secret=TEST_JWT_SECRET)
    user = verify_supabase_token(token, settings)
    assert user.user_id == uid
    assert user.full_name == "OAuth Student"
    assert user.avatar_url == "https://example.com/avatar.png"
    assert user.current_semester == 6


def test_seed_catalog_integrity_and_idempotency(test_env):
    _, SessionLocal = test_env
    with SessionLocal() as db:
        first_counts = seed_all(db)
        second_counts = seed_all(db)
        assert first_counts == second_counts

        domains_count = db.scalar(select(func.count(CompetencyDomain.id)))
        comp_count = db.scalar(select(func.count(Competency.id)))
        assert domains_count == 4
        assert comp_count >= 450

        # Every job role has mapped skill requirements
        roles = db.scalars(select(JobRole)).all()
        assert len(roles) >= 15
        for role in roles:
            mapped_count = db.scalar(
                select(func.count(JobRoleSkill.id)).where(JobRoleSkill.job_role_id == role.id)
            )
            assert mapped_count >= 5

        # Every skill has validated questions and every question has 4 options with exactly 1 correct
        skills = db.scalars(select(Skill)).all()
        for skill in skills:
            q_count = db.scalar(
                select(func.count(AssessmentQuestion.id)).where(
                    AssessmentQuestion.skill_id == skill.id,
                    AssessmentQuestion.is_validated.is_(True),
                )
            )
            assert q_count >= 3, f"Skill {skill.slug} has fewer than 3 questions"

        questions = db.scalars(select(AssessmentQuestion)).all()
        for q in questions:
            opts = db.scalars(
                select(AssessmentOption).where(AssessmentOption.question_id == q.id)
            ).all()
            assert len(opts) == 4
            assert sum(1 for o in opts if o.is_correct) == 1


def test_gemini_advisor_caching_and_question_validation(test_env):
    _, SessionLocal = test_env
    settings_no_key = Settings(groq_api_key="", gemini_api_key="")
    advisor_fallback = GeminiAdvisorService(settings_no_key)
    assert advisor_fallback.is_available is False

    with SessionLocal() as db:
        fb = advisor_fallback.explain_skill_gaps(
            db,
            "Data Scientist",
            58.5,
            [{"skill_name": "SQL", "student_score": 40, "industry_benchmark": 85}],
            ["Machine Learning"],
        )
        assert fb["source"] == "deterministic_fallback"
        assert "58.5%" in fb["text"]

        # Test Gemini response caching & strict validation with a stubbed client
        advisor = GeminiAdvisorService(settings_no_key)
        calls = {"count": 0}

        def fake_generate_content(**kwargs):
            calls["count"] += 1
            if kwargs["config"].response_schema is not None:
                # First call returns invalid 2-correct-options payload -> rejected
                if calls["count"] == 2:
                    return SimpleNamespace(
                        text='{"prompt":"Which SQL keyword filters groups after aggregation?","difficulty":"intermediate","question_type":"mcq","explanation":"HAVING filters grouped rows after GROUP BY.","options":[{"option_text":"HAVING","is_correct":true},{"option_text":"GROUP","is_correct":true},{"option_text":"FROM","is_correct":false},{"option_text":"ORDER","is_correct":false}]}'
                    )
                return SimpleNamespace(
                    text='{"prompt":"Which SQL keyword filters groups after aggregation?","difficulty":"intermediate","question_type":"mcq","explanation":"HAVING filters grouped rows after GROUP BY.","options":[{"option_text":"HAVING","is_correct":true},{"option_text":"WHERE","is_correct":false},{"option_text":"FROM","is_correct":false},{"option_text":"ORDER","is_correct":false}]}'
                )
            return SimpleNamespace(text="Focus first on SQL joins and Machine Learning projects.")

        advisor._client = SimpleNamespace(models=SimpleNamespace(generate_content=fake_generate_content))

        res1 = advisor.explain_skill_gaps(
            db,
            "Data Scientist",
            62.0,
            [{"skill_name": "SQL", "student_score": 50, "industry_benchmark": 85}],
            ["Machine Learning"],
        )
        res2 = advisor.explain_skill_gaps(
            db,
            "Data Scientist",
            62.0,
            [{"skill_name": "SQL", "student_score": 50, "industry_benchmark": 85}],
            ["Machine Learning"],
        )
        assert res1["source"] == "gemini"
        assert res2["source"] == "gemini_cache"
        assert calls["count"] == 1

        invalid_q = advisor.generate_validated_question("SQL", "Data Scientist")
        assert invalid_q is None
        valid_q = advisor.generate_validated_question("SQL", "Data Scientist")
        assert valid_q is not None
        assert sum(1 for o in valid_q.options if o.is_correct) == 1


def test_groq_primary_with_gemini_fallback_for_assessment_and_roadmap(test_env):
    _, SessionLocal = test_env
    settings = Settings(groq_api_key="", gemini_api_key="")

    with SessionLocal() as db:
        # 1. Groq primary succeeds for assessment question (normalizes multiple_choice -> mcq) and roadmap prep
        svc = GeminiAdvisorService(settings)
        groq_calls = {"count": 0}

        def fake_groq_create(**kwargs):
            groq_calls["count"] += 1
            user_text = kwargs["messages"][-1]["content"]
            if "ROADMAP_INPUT" in user_text:
                return SimpleNamespace(
                    choices=[
                        SimpleNamespace(
                            message=SimpleNamespace(
                                content='{"overview":"Focus immediately on SQL joins and Machine Learning baselines.","skill_tips":{"SQL":"Practice window functions on realistic student event tables."}}'
                            )
                        )
                    ]
                )
            return SimpleNamespace(
                choices=[
                    SimpleNamespace(
                        message=SimpleNamespace(
                            content='{"prompt":"Which SQL window clause calculates a rolling average per student without collapsing rows?","difficulty":"intermediate","question_type":"multiple_choice","explanation":"OVER (PARTITION BY ...) preserves row granularity while aggregating.","options":[{"option_text":"AVG(score) OVER (PARTITION BY student_id)","is_correct":true},{"option_text":"GROUP BY student_id HAVING AVG(score)","is_correct":false},{"option_text":"DISTINCT AVG(score)","is_correct":false},{"option_text":"ORDER BY AVG(score)","is_correct":false}]}'
                        )
                    )
                ]
            )

        svc._groq_client = SimpleNamespace(
            chat=SimpleNamespace(completions=SimpleNamespace(create=fake_groq_create))
        )

        q = svc.generate_validated_question("SQL", "Data Scientist")
        assert q is not None
        assert q.question_type == "mcq"
        assert sum(1 for o in q.options if o.is_correct) == 1

        prep1 = svc.prepare_roadmap_guidance(db, "Data Scientist", ["SQL"], ["Machine Learning"], ["Machine Learning"])
        assert prep1["source"] == "groq"
        assert "SQL" in prep1["skill_tips"]

        # Second call hits DB cache without re-invoking Groq
        prep2 = svc.prepare_roadmap_guidance(db, "Data Scientist", ["SQL"], ["Machine Learning"], ["Machine Learning"])
        assert prep2["source"] == "groq_cache"
        assert groq_calls["count"] == 2

        # 2. When Groq raises an error, service falls back cleanly to Gemini
        def failing_groq(**kwargs):
            raise RuntimeError("Simulated Groq rate limit")

        svc_fallback = GeminiAdvisorService(settings)
        svc_fallback._groq_client = SimpleNamespace(
            chat=SimpleNamespace(completions=SimpleNamespace(create=failing_groq))
        )
        svc_fallback._client = SimpleNamespace(
            models=SimpleNamespace(
                generate_content=lambda **kwargs: SimpleNamespace(
                    text=(
                        '{"overview":"Fallback Gemini strategy: tackle Statistics before Machine Learning.","skill_tips":{"Statistics":"Review hypothesis testing assumptions."}}'
                        if "ROADMAP_INPUT" in kwargs["contents"]
                        else '{"prompt":"Why is stratified cross-validation recommended for imbalanced classification?","difficulty":"intermediate","question_type":"conceptual","explanation":"Stratification preserves class proportions across folds.","options":[{"option_text":"It preserves minority class proportions in each fold","is_correct":true},{"option_text":"It deletes minority examples from validation","is_correct":false},{"option_text":"It removes the need for test sets","is_correct":false},{"option_text":"It converts labels to strings","is_correct":false}]}'
                    )
                )
            )
        )

        q_fb = svc_fallback.generate_validated_question("Machine Learning", "Data Scientist")
        assert q_fb is not None
        assert q_fb.question_type == "conceptual"

        prep_fb = svc_fallback.prepare_roadmap_guidance(
            db, "Data Scientist", ["Statistics"], ["Machine Learning"], ["Deep Learning"]
        )
        assert prep_fb["source"] == "gemini"
        assert "Fallback Gemini strategy" in prep_fb["overview"]
