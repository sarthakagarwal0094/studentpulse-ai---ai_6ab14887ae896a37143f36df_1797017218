"""Authentication session and configuration status router."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.core.security import AuthenticatedUser, get_current_user, get_or_create_student_profile
from app.models.entities import Profile

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/status")
def auth_config_status(settings: Settings = Depends(get_settings)):
    """Report authentication & integration readiness without exposing secrets."""
    return {
        "supabase_configured": settings.is_supabase_configured,
        "groq_configured": settings.is_groq_configured,
        "groq_model": settings.groq_model,
        "gemini_configured": settings.is_gemini_configured,
        "gemini_model": settings.gemini_model,
        "environment": settings.environment,
    }


@router.get("/me")
def get_authenticated_identity(
    user: AuthenticatedUser = Depends(get_current_user),
    profile: Profile = Depends(get_or_create_student_profile),
):
    """Return the verified caller identity and onboarding flag."""
    return {
        "user_id": str(user.user_id),
        "email": profile.email,
        "full_name": profile.full_name,
        "onboarding_completed": profile.onboarding_completed,
    }
