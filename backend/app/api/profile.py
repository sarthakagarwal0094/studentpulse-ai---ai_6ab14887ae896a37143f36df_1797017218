"""Student profile and guided onboarding router."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_or_create_student_profile
from app.models.entities import (
    AcademicSubject,
    CareerCategory,
    JobRole,
    Profile,
    StudentCourse,
)
from app.schemas.schemas import (
    CourseResponse,
    OnboardingCompleteRequest,
    ProfileResponse,
    ProfileUpdateRequest,
)

router = APIRouter(prefix="/profile", tags=["Profile & Onboarding"])


def _serialize_profile(db: Session, profile: Profile) -> ProfileResponse:
    courses = db.scalars(
        select(StudentCourse)
        .where(StudentCourse.student_id == profile.id)
        .order_by(StudentCourse.semester.asc(), StudentCourse.subject_name.asc())
    ).all()

    cat_name = None
    if profile.career_category_id:
        cat = db.get(CareerCategory, profile.career_category_id)
        cat_name = cat.name if cat else None

    role_title = None
    if profile.job_role_id:
        role = db.get(JobRole, profile.job_role_id)
        role_title = role.title if role else None

    return ProfileResponse(
        id=profile.id,
        email=profile.email,
        full_name=profile.full_name,
        institution_name=profile.institution_name,
        program_name=profile.program_name,
        specialization=profile.specialization,
        current_semester=profile.current_semester,
        academic_year=profile.academic_year,
        career_category_id=profile.career_category_id,
        career_category_name=cat_name,
        job_role_id=profile.job_role_id,
        job_role_title=role_title,
        onboarding_completed=profile.onboarding_completed,
        avatar_url=profile.avatar_url,
        courses=[
            CourseResponse(
                id=c.id,
                subject_name=c.subject_name,
                subject_code=c.subject_code,
                semester=c.semester,
                credits=c.credits,
                description=c.description,
                academic_subject_id=c.academic_subject_id,
                created_at=c.created_at,
            )
            for c in courses
        ],
    )


@router.get("", response_model=ProfileResponse)
def get_my_profile(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Fetch the authenticated student's full profile and enrolled subjects."""
    return _serialize_profile(db, profile)


@router.patch("", response_model=ProfileResponse)
def update_my_profile(
    payload: ProfileUpdateRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Update student personal, academic, or target career details."""
    data = payload.model_dump(exclude_unset=True)

    if "career_category_id" in data and data["career_category_id"] is not None:
        cat = db.get(CareerCategory, data["career_category_id"])
        if not cat:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Career category not found.")

    if "job_role_id" in data and data["job_role_id"] is not None:
        role = db.get(JobRole, data["job_role_id"])
        if not role:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job role not found.")
        # Keep category consistent when job role changes
        data["career_category_id"] = role.category_id

    for field, value in data.items():
        setattr(profile, field, value)

    db.commit()
    db.refresh(profile)
    return _serialize_profile(db, profile)


@router.post("/onboarding", response_model=ProfileResponse)
def complete_onboarding(
    payload: OnboardingCompleteRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Persist academic profile, enrolled courses, and initial career goal from onboarding."""
    cat = db.get(CareerCategory, payload.career_category_id)
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected career category not found.")

    role = db.get(JobRole, payload.job_role_id)
    if not role or role.category_id != cat.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected job role does not belong to the chosen career category.",
        )

    profile.institution_name = payload.institution_name.strip()
    profile.program_name = payload.program_name.strip()
    profile.specialization = payload.specialization.strip() if payload.specialization else None
    profile.current_semester = payload.current_semester
    profile.academic_year = payload.academic_year.strip()
    profile.career_category_id = cat.id
    profile.job_role_id = role.id
    profile.onboarding_completed = True

    # Replace onboarding course snapshot cleanly while deduplicating (subject_name, semester)
    db.execute(delete(StudentCourse).where(StudentCourse.student_id == profile.id))
    catalog_subjects = {s.name.lower(): s.id for s in db.scalars(select(AcademicSubject)).all()}
    seen = set()

    for course in payload.courses:
        key = (course.subject_name.strip().lower(), course.semester)
        if key in seen:
            continue
        seen.add(key)
        resolved_subject_id = course.academic_subject_id or catalog_subjects.get(course.subject_name.strip().lower())
        db.add(
            StudentCourse(
                student_id=profile.id,
                academic_subject_id=resolved_subject_id,
                subject_name=course.subject_name.strip(),
                subject_code=course.subject_code.strip() if course.subject_code else None,
                semester=course.semester,
                credits=course.credits,
                description=course.description.strip() if course.description else None,
            )
        )

    db.commit()
    db.refresh(profile)
    return _serialize_profile(db, profile)
