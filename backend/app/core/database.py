"""SQLAlchemy engine and session management for Supabase PostgreSQL."""

from typing import Generator
from urllib.parse import quote, unquote
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from fastapi import HTTPException, status

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Declarative base for all ORM entities."""


_engine = None
_SessionLocal = None


def normalize_database_url(database_url: str) -> str:
    """Ensure PostgreSQL URLs target psycopg v3 and safely encode special chars in credentials."""
    if database_url.startswith("postgres://"):
        database_url = "postgresql+psycopg://" + database_url[len("postgres://") :]
    elif database_url.startswith("postgresql://"):
        database_url = "postgresql+psycopg://" + database_url[len("postgresql://") :]

    if "://" in database_url and not database_url.startswith("sqlite"):
        scheme, rest = database_url.split("://", 1)
        if "/" in rest:
            authority, suffix = rest.split("/", 1)
            suffix = "/" + suffix
        elif "?" in rest:
            authority, suffix = rest.split("?", 1)
            suffix = "?" + suffix
        else:
            authority, suffix = rest, ""

        if "@" in authority:
            userinfo, hostport = authority.rsplit("@", 1)
            if ":" in userinfo:
                user, password = userinfo.split(":", 1)
                safe_user = quote(unquote(user), safe="")
                safe_password = quote(unquote(password), safe="")
                return f"{scheme}://{safe_user}:{safe_password}@{hostport}{suffix}"
    return database_url


def _build_engine():
    settings = get_settings()
    if not settings.database_url:
        return None
    db_url = normalize_database_url(settings.database_url)
    connect_args = {}
    if db_url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
    return create_engine(
        db_url,
        pool_pre_ping=True,
        connect_args=connect_args,
    )


def get_engine():
    global _engine
    if _engine is None:
        _engine = _build_engine()
    return _engine


def get_session_factory():
    global _SessionLocal
    engine = get_engine()
    if engine is None:
        return None
    if _SessionLocal is None:
        _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    return _SessionLocal


def reset_engine_cache():
    """Reset cached engine/sessionmaker (useful in tests when overriding settings)."""
    global _engine, _SessionLocal
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _SessionLocal = None


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a database session."""
    factory = get_session_factory()
    if factory is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Database is not configured. Set DATABASE_URL, SUPABASE_URL, and "
                "SUPABASE_ANON_KEY in backend/.env to connect to Supabase PostgreSQL."
            ),
        )
    db = factory()
    try:
        yield db
    finally:
        db.close()
