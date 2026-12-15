"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Typed runtime settings for StudentPulse AI backend."""

    model_config = SettingsConfigDict(
        env_file=str(_BACKEND_ENV_PATH),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: str = "development"
    api_prefix: str = "/api"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Supabase & PostgreSQL
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""
    database_url: str = ""

    # Google Gemini API (fallback / semantic explanations)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    # Groq API (primary for assessment generation, Whisper STT & roadmap preparation)
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    groq_whisper_model: str = "whisper-large-v3-turbo"
    groq_whisper_fallback_model: str = "whisper-large-v3"

    # Optional GitHub token for higher repo inspection rate limits
    github_token: str = ""

    # Configurable gap classification thresholds (0-100 scale)
    threshold_strong_max_gap: float = 15.0
    threshold_developing_max_gap: float = 35.0

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_anon_key and self.database_url)

    @property
    def is_gemini_configured(self) -> bool:
        return bool(self.gemini_api_key)

    @property
    def is_groq_configured(self) -> bool:
        return bool(self.groq_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
