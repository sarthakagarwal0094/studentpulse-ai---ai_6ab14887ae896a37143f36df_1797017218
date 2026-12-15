"""StudentPulse AI FastAPI application entrypoint."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api import academic_marks, assessments, auth, careers, courses, intelligence, interviews, profile, projects
from app.core.config import get_settings
from app.core.database import get_engine

settings = get_settings()

app = FastAPI(
    title="StudentPulse AI API",
    description="Bridge the Gap Between Your Curriculum and Your Career.",
    version="1.0.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", tags=["System"])
def health_check():
    """Report backend, database connectivity, and external configuration status."""
    db_connected = False
    db_error = None
    engine = get_engine()
    if engine is not None:
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            db_connected = True
        except Exception as exc:
            db_error = str(exc)

    return {
        "status": "ok",
        "database_connected": db_connected,
        "database_error": db_error,
        "supabase_configured": settings.is_supabase_configured,
        "groq_configured": settings.is_groq_configured,
        "groq_model": settings.groq_model,
        "whisper_model": settings.groq_whisper_model,
        "gemini_configured": settings.is_gemini_configured,
        "gemini_model": settings.gemini_model,
    }


api_prefix = settings.api_prefix
app.include_router(auth.router, prefix=api_prefix)
app.include_router(profile.router, prefix=api_prefix)
app.include_router(courses.router, prefix=api_prefix)
app.include_router(careers.router, prefix=api_prefix)
app.include_router(assessments.router, prefix=api_prefix)
app.include_router(intelligence.router, prefix=api_prefix)
app.include_router(interviews.router, prefix=api_prefix)
app.include_router(academic_marks.router, prefix=api_prefix)
app.include_router(projects.router, prefix=api_prefix)
