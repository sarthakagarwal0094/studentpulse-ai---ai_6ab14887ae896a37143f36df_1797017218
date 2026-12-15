"""Supabase JWT authentication and authorization dependencies."""

import uuid
from dataclasses import dataclass
from typing import Optional

import httpx
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.models.entities import Profile

bearer_scheme = HTTPBearer(auto_error=False)
_jwk_client: Optional[PyJWKClient] = None


@dataclass(frozen=True)
class AuthenticatedUser:
    """Verified identity extracted from Supabase JWT."""

    user_id: uuid.UUID
    email: str
    full_name: Optional[str] = None
    avatar_url: Optional[str] = None
    institution_name: Optional[str] = None
    program_name: Optional[str] = None
    specialization: Optional[str] = None
    current_semester: Optional[int] = None
    academic_year: Optional[str] = None
    role: str = "authenticated"


def _get_jwk_client(supabase_url: str) -> PyJWKClient:
    global _jwk_client
    jwks_url = f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    if _jwk_client is None:
        _jwk_client = PyJWKClient(jwks_url)
    return _jwk_client


def verify_supabase_token(token: str, settings: Settings) -> AuthenticatedUser:
    """Verify a Supabase Auth JWT via HS256 secret, JWKS, or Supabase Auth API."""
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token.",
        )

    try:
        header = jwt.get_unverified_header(token)
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Malformed authentication token: {exc}",
        ) from exc

    alg = header.get("alg", "HS256")

    # 1. Symmetric HS256 verification when project JWT secret is configured
    if alg == "HS256" and settings.supabase_jwt_secret:
        try:
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
            )
            return _user_from_claims(payload)
        except jwt.InvalidTokenError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid authentication token: {exc}",
            ) from exc

    # 2. Asymmetric JWKS verification (RS256 / ES256) against Supabase Auth
    if alg != "HS256" and settings.supabase_url:
        try:
            signing_key = _get_jwk_client(settings.supabase_url).get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience="authenticated",
            )
            return _user_from_claims(payload)
        except jwt.InvalidTokenError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid authentication token: {exc}",
            ) from exc
        except Exception:
            pass

    # 3. Fallback when JWT secret is not configured: verify token with Supabase /auth/v1/user
    if settings.supabase_url and settings.supabase_anon_key:
        try:
            resp = httpx.get(
                f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
                headers={
                    "Authorization": f"Bearer {token}",
                    "apikey": settings.supabase_anon_key,
                },
                timeout=5.0,
            )
            if resp.status_code == 200:
                data = resp.json()
                meta = data.get("user_metadata") or {}
                return AuthenticatedUser(
                    user_id=uuid.UUID(data["id"]),
                    email=data.get("email", ""),
                    full_name=meta.get("full_name") or meta.get("name"),
                    avatar_url=meta.get("avatar_url") or meta.get("picture"),
                    institution_name=meta.get("institution_name"),
                    program_name=meta.get("program_name"),
                    specialization=meta.get("specialization"),
                    current_semester=_parse_int_or_none(meta.get("current_semester")),
                    academic_year=meta.get("academic_year"),
                    role=data.get("role", "authenticated"),
                )
        except httpx.HTTPError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to reach Supabase authentication service.",
            ) from exc

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication credentials could not be verified.",
    )


def _parse_int_or_none(value) -> Optional[int]:
    if value is None or value == "":
        return None
    try:
        parsed = int(value)
        return parsed if 1 <= parsed <= 12 else None
    except (TypeError, ValueError):
        return None


def _user_from_claims(payload: dict) -> AuthenticatedUser:
    sub = payload.get("sub")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject claim.",
        )
    meta = payload.get("user_metadata") or {}
    return AuthenticatedUser(
        user_id=uuid.UUID(sub),
        email=payload.get("email", ""),
        full_name=meta.get("full_name") or meta.get("name"),
        avatar_url=meta.get("avatar_url") or meta.get("picture"),
        institution_name=meta.get("institution_name"),
        program_name=meta.get("program_name"),
        specialization=meta.get("specialization"),
        current_semester=_parse_int_or_none(meta.get("current_semester")),
        academic_year=meta.get("academic_year"),
        role=payload.get("role", "authenticated"),
    )


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    """FastAPI dependency returning the verified caller identity."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in.",
        )
    return verify_supabase_token(credentials.credentials, settings)


def get_or_create_student_profile(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Profile:
    """Load the authenticated student's Profile, creating it on first API contact if needed."""
    profile = db.get(Profile, user.user_id)
    if profile is None:
        display_name = user.full_name or (user.email.split("@")[0] if user.email else "Student")
        profile = Profile(
            id=user.user_id,
            email=user.email or f"{user.user_id}@student.local",
            full_name=display_name,
            institution_name=user.institution_name,
            program_name=user.program_name,
            specialization=user.specialization,
            current_semester=user.current_semester,
            academic_year=user.academic_year,
            avatar_url=user.avatar_url,
        )
        db.add(profile)
        try:
            db.commit()
            db.refresh(profile)
        except IntegrityError:
            db.rollback()
            existing = db.get(Profile, user.user_id)
            if existing is None:
                raise
            return existing
    return profile
