"""Student courses and canonical academic subject catalog router."""

import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_or_create_student_profile
from app.models.entities import AcademicSubject, Profile, StudentCourse
from app.schemas.schemas import CourseCreateRequest, CourseResponse, CourseUpdateRequest

router = APIRouter(prefix="/courses", tags=["Courses"])


@router.get("/catalog")
def list_academic_subjects_catalog(db: Session = Depends(get_db)):
    """Return canonical academic subjects and institutions/programs for onboarding & autocomplete."""
    subjects = db.scalars(select(AcademicSubject).order_by(AcademicSubject.name.asc())).all()
    return [
        {
            "id": str(s.id),
            "slug": s.slug,
            "name": s.name,
            "typical_code": s.typical_code,
            "department": s.department,
            "description": s.description,
        }
        for s in subjects
    ]


@router.get("", response_model=List[CourseResponse])
def list_student_courses(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """List courses enrolled by the authenticated student."""
    rows = db.scalars(
        select(StudentCourse)
        .where(StudentCourse.student_id == profile.id)
        .order_by(StudentCourse.semester.asc(), StudentCourse.subject_name.asc())
    ).all()
    return [
        CourseResponse(
            id=r.id,
            subject_name=r.subject_name,
            subject_code=r.subject_code,
            semester=r.semester,
            credits=r.credits,
            description=r.description,
            academic_subject_id=r.academic_subject_id,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.post("", response_model=CourseResponse, status_code=status.HTTP_201_CREATED)
def add_student_course(
    payload: CourseCreateRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Add a subject/course to the authenticated student's curriculum."""
    existing = db.scalar(
        select(StudentCourse).where(
            StudentCourse.student_id == profile.id,
            StudentCourse.subject_name == payload.subject_name.strip(),
            StudentCourse.semester == payload.semester,
        )
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This subject is already added for the selected semester.",
        )

    matched_id = payload.academic_subject_id
    if not matched_id:
        subj = db.scalar(
            select(AcademicSubject).where(AcademicSubject.name.ilike(payload.subject_name.strip()))
        )
        if subj:
            matched_id = subj.id

    course = StudentCourse(
        student_id=profile.id,
        academic_subject_id=matched_id,
        subject_name=payload.subject_name.strip(),
        subject_code=payload.subject_code.strip() if payload.subject_code else None,
        semester=payload.semester,
        credits=payload.credits,
        description=payload.description.strip() if payload.description else None,
    )
    db.add(course)
    db.commit()
    db.refresh(course)

    return CourseResponse(
        id=course.id,
        subject_name=course.subject_name,
        subject_code=course.subject_code,
        semester=course.semester,
        credits=course.credits,
        description=course.description,
        academic_subject_id=course.academic_subject_id,
        created_at=course.created_at,
    )


@router.patch("/{course_id}", response_model=CourseResponse)
def update_student_course(
    course_id: uuid.UUID,
    payload: CourseUpdateRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Update an existing enrolled subject owned by the authenticated student."""
    course = db.get(StudentCourse, course_id)
    if not course or course.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    updates = payload.model_dump(exclude_unset=True)
    new_name = updates.get("subject_name", course.subject_name).strip()
    new_semester = updates.get("semester", course.semester)

    if new_name != course.subject_name or new_semester != course.semester:
        conflict = db.scalar(
            select(StudentCourse).where(
                StudentCourse.student_id == profile.id,
                StudentCourse.subject_name == new_name,
                StudentCourse.semester == new_semester,
                StudentCourse.id != course.id,
            )
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This subject is already added for the selected semester.",
            )

    if "subject_name" in updates and updates["subject_name"] is not None:
        course.subject_name = new_name
        if "academic_subject_id" not in updates:
            subj = db.scalar(select(AcademicSubject).where(AcademicSubject.name.ilike(new_name)))
            course.academic_subject_id = subj.id if subj else None
    if "academic_subject_id" in updates:
        course.academic_subject_id = updates["academic_subject_id"]
    if "subject_code" in updates:
        course.subject_code = updates["subject_code"].strip() if updates["subject_code"] else None
    if "semester" in updates and updates["semester"] is not None:
        course.semester = updates["semester"]
    if "credits" in updates:
        course.credits = updates["credits"]
    if "description" in updates:
        course.description = updates["description"].strip() if updates["description"] else None

    db.commit()
    db.refresh(course)
    return CourseResponse(
        id=course.id,
        subject_name=course.subject_name,
        subject_code=course.subject_code,
        semester=course.semester,
        credits=course.credits,
        description=course.description,
        academic_subject_id=course.academic_subject_id,
        created_at=course.created_at,
    )


@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_student_course(
    course_id: uuid.UUID,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Delete a course owned by the authenticated student."""
    course = db.get(StudentCourse, course_id)
    if not course or course.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    db.delete(course)
    db.commit()
