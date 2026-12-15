"""Pytest fixtures for isolated SQLite-backed FastAPI integration testing."""

import sys
import uuid
from pathlib import Path

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings, get_settings
from app.core.database import Base, get_db
from app.seeds.seed_data import seed_all
from main import app


TEST_JWT_SECRET = "test-only-studentpulse-jwt-secret-key-min-32-bytes"


@pytest.fixture()
def test_env(tmp_path):
    db_file = tmp_path / "studentpulse_test.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    with TestingSessionLocal() as db:
        seed_all(db)

    test_settings = Settings(
        environment="test",
        supabase_url="https://test-project.supabase.co",
        supabase_anon_key="test-anon-key",
        supabase_jwt_secret=TEST_JWT_SECRET,
        database_url=f"sqlite:///{db_file}",
        groq_api_key="",
        gemini_api_key="",
    )

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    def override_get_settings():
        return test_settings

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_settings] = override_get_settings

    with TestClient(app) as client:
        yield client, TestingSessionLocal

    app.dependency_overrides.clear()
    engine.dispose()


def make_auth_headers(user_id: uuid.UUID, email: str, full_name: str = "Test Student") -> dict:
    token = jwt.encode(
        {
            "sub": str(user_id),
            "email": email,
            "aud": "authenticated",
            "role": "authenticated",
            "user_metadata": {"full_name": full_name},
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}
