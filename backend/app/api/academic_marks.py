"""College exam formats and subject marks judging router."""

import uuid
from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.algorithms.academic_marks import (
    DEFAULT_EXAM_COMPONENTS,
    RecordedMarkInput,
    evaluate_subject_marks,
)
from app.algorithms.curriculum_mapping import (
    CanonicalSubjectCatalogEntry,
    EnrolledCourseInput,
    match_student_course_to_catalog,
)
from app.core.database import get_db
from app.core.security import get_or_create_student_profile
from app.models.entities import (
    AcademicSubject,
    CollegeExamFormat,
    CourseSkillMapping,
    Profile,
    Skill,
    StudentCourse,
    StudentSubjectMark,
)
from app.schemas.schemas import (
    AcademicMarksOverviewResponse,
    CourseMarksUpsertRequest,
    EvaluatedComponentMarkResponse,
    ExamComponentSchema,
    ExamFormatCreateRequest,
    ExamFormatResponse,
    SubjectKnowledgeSummaryResponse,
)

router = APIRouter(prefix="/academic-marks", tags=["College Exam Formats & Marks"])


def _ensure_default_exam_format(db: Session, student_id: uuid.UUID) -> CollegeExamFormat:
    formats = db.scalars(
        select(CollegeExamFormat)
        .where(CollegeExamFormat.student_id == student_id)
        .order_by(CollegeExamFormat.created_at.asc())
    ).all()
    if formats:
        active = next((f for f in formats if f.is_active), None)
        if active:
            return active
        formats[0].is_active = True
        db.commit()
        db.refresh(formats[0])
        return formats[0]

    default_fmt = CollegeExamFormat(
        student_id=student_id,
        name="Standard College Pattern (MSE 1 + MSE 2 + ESE)",
        components=DEFAULT_EXAM_COMPONENTS,
        is_active=True,
    )
    db.add(default_fmt)
    db.commit()
    db.refresh(default_fmt)
    return default_fmt


def _serialize_format(fmt: CollegeExamFormat) -> ExamFormatResponse:
    return ExamFormatResponse(
        id=fmt.id,
        name=fmt.name,
        components=[ExamComponentSchema(**c) for c in (fmt.components or [])],
        is_active=fmt.is_active,
        created_at=fmt.created_at,
    )


def _resolve_mapped_skill_names(
    course: StudentCourse,
    catalog: List[CanonicalSubjectCatalogEntry],
    edges_by_subject: Dict[str, List[str]],
) -> List[str]:
    if course.academic_subject_id:
        return edges_by_subject.get(str(course.academic_subject_id), [])
    matched = match_student_course_to_catalog(
        EnrolledCourseInput(
            course_id=str(course.id),
            subject_name=course.subject_name,
            subject_code=course.subject_code,
            semester=course.semester,
            academic_subject_id=None,
        ),
        catalog,
    )
    return edges_by_subject.get(matched.academic_subject_id, []) if matched else []


@router.get("/formats", response_model=List[ExamFormatResponse])
def list_exam_formats(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """List the student's configured college exam formats (auto-creating default MSE1/MSE2/ESE template if empty)."""
    _ensure_default_exam_format(db, profile.id)
    rows = db.scalars(
        select(CollegeExamFormat)
        .where(CollegeExamFormat.student_id == profile.id)
        .order_by(CollegeExamFormat.is_active.desc(), CollegeExamFormat.created_at.desc())
    ).all()
    return [_serialize_format(r) for r in rows]


@router.post("/formats", response_model=ExamFormatResponse, status_code=status.HTTP_201_CREATED)
def create_exam_format(
    payload: ExamFormatCreateRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Create a custom college exam format (e.g., MSE1, MSE2, Lab, ESE) and optionally set it active."""
    existing = db.scalar(
        select(CollegeExamFormat).where(
            CollegeExamFormat.student_id == profile.id,
            CollegeExamFormat.name == payload.name.strip(),
        )
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An exam format with this name already exists.",
        )

    if payload.set_active:
        for row in db.scalars(select(CollegeExamFormat).where(CollegeExamFormat.student_id == profile.id)).all():
            row.is_active = False

    fmt = CollegeExamFormat(
        student_id=profile.id,
        name=payload.name.strip(),
        components=[
            {
                "code": c.code.strip().upper(),
                "name": c.name.strip(),
                "max_marks": round(float(c.max_marks), 2),
                "weight_percentage": round(float(c.weight_percentage), 2),
            }
            for c in payload.components
        ],
        is_active=payload.set_active,
    )
    db.add(fmt)
    db.commit()
    db.refresh(fmt)
    return _serialize_format(fmt)


@router.post("/formats/{format_id}/activate", response_model=ExamFormatResponse)
def activate_exam_format(
    format_id: uuid.UUID,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Set an existing saved college exam format as the active format."""
    target = db.get(CollegeExamFormat, format_id)
    if not target or target.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam format not found.")
    for row in db.scalars(select(CollegeExamFormat).where(CollegeExamFormat.student_id == profile.id)).all():
        row.is_active = row.id == target.id
    db.commit()
    db.refresh(target)
    return _serialize_format(target)


@router.delete("/formats/{format_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_exam_format(
    format_id: uuid.UUID,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Delete a saved exam format owned by the authenticated student."""
    fmt = db.get(CollegeExamFormat, format_id)
    if not fmt or fmt.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam format not found.")
    all_formats = db.scalars(select(CollegeExamFormat).where(CollegeExamFormat.student_id == profile.id)).all()
    if len(all_formats) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one college exam format must remain active.",
        )
    was_active = fmt.is_active
    db.delete(fmt)
    db.flush()
    if was_active:
        remaining = db.scalar(select(CollegeExamFormat).where(CollegeExamFormat.student_id == profile.id))
        if remaining:
            remaining.is_active = True
    db.commit()


@router.get("/summary", response_model=AcademicMarksOverviewResponse)
def get_academic_marks_summary(
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Evaluate subject-wise knowledge across all enrolled courses using active exam format & entered marks."""
    active_format = _ensure_default_exam_format(db, profile.id)
    courses = db.scalars(
        select(StudentCourse)
        .where(StudentCourse.student_id == profile.id)
        .order_by(StudentCourse.semester.asc(), StudentCourse.subject_name.asc())
    ).all()
    marks = db.scalars(
        select(StudentSubjectMark).where(StudentSubjectMark.student_id == profile.id)
    ).all()
    marks_by_course: Dict[uuid.UUID, List[RecordedMarkInput]] = {}
    for m in marks:
        marks_by_course.setdefault(m.student_course_id, []).append(
            RecordedMarkInput(
                component_code=m.component_code,
                component_name=m.component_name,
                marks_obtained=float(m.marks_obtained),
                max_marks=float(m.max_marks),
                weight_percentage=float(m.weight_percentage),
                remarks=m.remarks,
            )
        )

    subjects = db.scalars(select(AcademicSubject)).all()
    catalog = [
        CanonicalSubjectCatalogEntry(str(s.id), s.name, s.slug, s.typical_code)
        for s in subjects
    ]
    skills = {str(s.id): s.name for s in db.scalars(select(Skill)).all()}
    edges_by_subject: Dict[str, List[str]] = {}
    for edge in db.scalars(select(CourseSkillMapping)).all():
        sname = skills.get(str(edge.skill_id))
        if sname:
            edges_by_subject.setdefault(str(edge.academic_subject_id), []).append(sname)

    evaluated_subjects: List[SubjectKnowledgeSummaryResponse] = []
    graded_scores: List[float] = []
    strong_count = 0
    at_risk_count = 0

    for c in courses:
        c_marks = marks_by_course.get(c.id, [])
        mapped_skills = _resolve_mapped_skill_names(c, catalog, edges_by_subject)
        judgment = evaluate_subject_marks(
            course_id=str(c.id),
            subject_name=c.subject_name,
            subject_code=c.subject_code,
            semester=c.semester,
            format_components=active_format.components or DEFAULT_EXAM_COMPONENTS,
            recorded_marks=c_marks,
            mapped_skills=mapped_skills,
        )
        if c_marks:
            graded_scores.append(judgment.weighted_score)
            if judgment.weighted_score >= 70.0:
                strong_count += 1
            elif judgment.weighted_score < 55.0:
                at_risk_count += 1

        evaluated_subjects.append(
            SubjectKnowledgeSummaryResponse(
                course_id=c.id,
                subject_name=judgment.subject_name,
                subject_code=judgment.subject_code,
                semester=judgment.semester,
                weighted_score=judgment.weighted_score,
                evaluation_completeness_pct=judgment.evaluation_completeness_pct,
                judgment_tier=judgment.judgment_tier,
                trend=judgment.trend,
                components=[
                    EvaluatedComponentMarkResponse(
                        component_code=comp.component_code,
                        component_name=comp.component_name,
                        marks_obtained=comp.marks_obtained,
                        max_marks=comp.max_marks,
                        weight_percentage=comp.weight_percentage,
                        percentage=comp.percentage,
                        remarks=comp.remarks,
                    )
                    for comp in judgment.components
                ],
                mapped_skills=judgment.mapped_skills,
                advisory_note=judgment.advisory_note,
            )
        )

    overall_academic = round(sum(graded_scores) / len(graded_scores), 2) if graded_scores else 0.0

    return AcademicMarksOverviewResponse(
        active_format=_serialize_format(active_format),
        overall_academic_score=overall_academic,
        graded_subjects_count=len(graded_scores),
        total_subjects_count=len(courses),
        strong_subjects_count=strong_count,
        at_risk_subjects_count=at_risk_count,
        subjects=evaluated_subjects,
    )


@router.put("/courses/{course_id}", response_model=SubjectKnowledgeSummaryResponse)
def upsert_course_marks(
    course_id: uuid.UUID,
    payload: CourseMarksUpsertRequest,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Save or update exam component marks (MSE1, MSE2, ESE, etc.) for one of the student's subjects."""
    course = db.get(StudentCourse, course_id)
    if not course or course.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enrolled subject not found.")

    active_format = _ensure_default_exam_format(db, profile.id)
    format_id = payload.exam_format_id or active_format.id
    if payload.exam_format_id:
        fmt = db.get(CollegeExamFormat, payload.exam_format_id)
        if not fmt or fmt.student_id != profile.id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam format not found.")
        active_format = fmt

    existing_rows = {
        row.component_code.upper(): row
        for row in db.scalars(
            select(StudentSubjectMark).where(StudentSubjectMark.student_course_id == course.id)
        ).all()
    }

    for entry in payload.marks:
        if entry.marks_obtained > entry.max_marks:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Marks obtained ({entry.marks_obtained}) cannot exceed max marks ({entry.max_marks}) for {entry.component_code}.",
            )
        code = entry.component_code.strip().upper()
        existing = existing_rows.get(code)
        if existing:
            existing.exam_format_id = format_id
            existing.component_name = entry.component_name.strip()
            existing.marks_obtained = round(float(entry.marks_obtained), 2)
            existing.max_marks = round(float(entry.max_marks), 2)
            existing.weight_percentage = round(float(entry.weight_percentage), 2)
            existing.remarks = entry.remarks.strip() if entry.remarks else None
        else:
            db.add(
                StudentSubjectMark(
                    student_id=profile.id,
                    student_course_id=course.id,
                    exam_format_id=format_id,
                    component_code=code,
                    component_name=entry.component_name.strip(),
                    marks_obtained=round(float(entry.marks_obtained), 2),
                    max_marks=round(float(entry.max_marks), 2),
                    weight_percentage=round(float(entry.weight_percentage), 2),
                    remarks=entry.remarks.strip() if entry.remarks else None,
                )
            )

    db.commit()

    overview = get_academic_marks_summary(profile=profile, db=db)
    match = next((s for s in overview.subjects if s.course_id == course.id), None)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject evaluation unavailable.")
    return match


@router.delete("/courses/{course_id}/{component_code}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course_component_mark(
    course_id: uuid.UUID,
    component_code: str,
    profile: Profile = Depends(get_or_create_student_profile),
    db: Session = Depends(get_db),
):
    """Remove a recorded exam component mark from a student's subject."""
    course = db.get(StudentCourse, course_id)
    if not course or course.student_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enrolled subject not found.")
    row = db.scalar(
        select(StudentSubjectMark).where(
            StudentSubjectMark.student_course_id == course.id,
            StudentSubjectMark.component_code == component_code.strip().upper(),
        )
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mark entry not found.")
    db.delete(row)
    db.commit()
