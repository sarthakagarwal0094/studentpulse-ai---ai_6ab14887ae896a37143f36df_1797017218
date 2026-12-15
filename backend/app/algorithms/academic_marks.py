"""Deterministic Python evaluation engine for college exam formats and subject marks."""

from dataclasses import dataclass
from typing import Dict, List, Optional


DEFAULT_EXAM_COMPONENTS: List[dict] = [
    {"code": "MSE1", "name": "Mid-Semester Exam 1", "max_marks": 30.0, "weight_percentage": 20.0},
    {"code": "MSE2", "name": "Mid-Semester Exam 2", "max_marks": 30.0, "weight_percentage": 20.0},
    {"code": "ESE", "name": "End-Semester Exam", "max_marks": 100.0, "weight_percentage": 60.0},
]


@dataclass(frozen=True)
class RecordedMarkInput:
    component_code: str
    component_name: str
    marks_obtained: float
    max_marks: float
    weight_percentage: float
    remarks: Optional[str] = None


@dataclass(frozen=True)
class EvaluatedComponentMark:
    component_code: str
    component_name: str
    marks_obtained: float
    max_marks: float
    weight_percentage: float
    percentage: float
    remarks: Optional[str]


@dataclass(frozen=True)
class SubjectKnowledgeJudgment:
    course_id: str
    subject_name: str
    subject_code: Optional[str]
    semester: int
    weighted_score: float
    evaluation_completeness_pct: float
    judgment_tier: str
    trend: str
    components: List[EvaluatedComponentMark]
    mapped_skills: List[str]
    advisory_note: str


def classify_subject_knowledge(score: float, has_marks: bool) -> str:
    """Map deterministic subject percentage (0-100) into a knowledge judgment tier."""
    if not has_marks:
        return "Not Graded Yet"
    if score >= 85.0:
        return "Strong Subject Mastery"
    if score >= 70.0:
        return "Solid Conceptual Grasp"
    if score >= 55.0:
        return "Developing Subject Knowledge"
    return "Needs Focused Revision"


def compute_exam_trajectory(ordered_percentages: List[float]) -> str:
    """Determine improvement trend across chronological exams (e.g., MSE1 -> MSE2 -> ESE)."""
    if len(ordered_percentages) == 0:
        return "No Exams Recorded"
    if len(ordered_percentages) == 1:
        return "Single Exam Recorded"
    delta = ordered_percentages[-1] - ordered_percentages[0]
    if delta >= 5.0:
        return "Improving"
    if delta <= -5.0:
        return "Declining"
    return "Consistent"


def evaluate_subject_marks(
    course_id: str,
    subject_name: str,
    subject_code: Optional[str],
    semester: int,
    format_components: List[dict],
    recorded_marks: List[RecordedMarkInput],
    mapped_skills: List[str],
) -> SubjectKnowledgeJudgment:
    """Deterministically evaluate a student's college marks against their chosen exam format."""
    marks_by_code: Dict[str, RecordedMarkInput] = {
        m.component_code.strip().upper(): m for m in recorded_marks
    }

    evaluated: List[EvaluatedComponentMark] = []
    ordered_pcts: List[float] = []
    weighted_sum = 0.0
    entered_weight_sum = 0.0

    # Preserve component order defined by the student's college exam format
    seen_codes = set()
    for comp in format_components:
        code = str(comp["code"]).strip().upper()
        seen_codes.add(code)
        rec = marks_by_code.get(code)
        if not rec:
            continue
        max_m = max(1.0, float(rec.max_marks or comp["max_marks"]))
        obtained = max(0.0, min(max_m, float(rec.marks_obtained)))
        weight = max(0.1, float(rec.weight_percentage or comp["weight_percentage"]))
        pct = round((obtained / max_m) * 100.0, 2)

        weighted_sum += pct * weight
        entered_weight_sum += weight
        ordered_pcts.append(pct)
        evaluated.append(
            EvaluatedComponentMark(
                component_code=code,
                component_name=rec.component_name or str(comp["name"]),
                marks_obtained=round(obtained, 2),
                max_marks=round(max_m, 2),
                weight_percentage=round(weight, 2),
                percentage=pct,
                remarks=rec.remarks,
            )
        )

    # Include any extra custom component marks recorded outside the active format
    for code, rec in marks_by_code.items():
        if code in seen_codes:
            continue
        max_m = max(1.0, float(rec.max_marks))
        obtained = max(0.0, min(max_m, float(rec.marks_obtained)))
        weight = max(0.1, float(rec.weight_percentage))
        pct = round((obtained / max_m) * 100.0, 2)
        weighted_sum += pct * weight
        entered_weight_sum += weight
        ordered_pcts.append(pct)
        evaluated.append(
            EvaluatedComponentMark(
                component_code=code,
                component_name=rec.component_name,
                marks_obtained=round(obtained, 2),
                max_marks=round(max_m, 2),
                weight_percentage=round(weight, 2),
                percentage=pct,
                remarks=rec.remarks,
            )
        )

    has_marks = len(evaluated) > 0
    weighted_score = round(weighted_sum / entered_weight_sum, 2) if entered_weight_sum > 0 else 0.0
    completeness = round(min(100.0, entered_weight_sum), 2)
    tier = classify_subject_knowledge(weighted_score, has_marks)
    trend = compute_exam_trajectory(ordered_pcts)

    if not has_marks:
        note = "Enter MSE1, MSE2, or ESE marks to judge academic knowledge in this subject."
    elif weighted_score < 60.0:
        skill_note = f" Mapped career skills ({', '.join(mapped_skills[:3])}) need extra diagnostic practice." if mapped_skills else ""
        note = f"Weighted academic score is {weighted_score:.1f}% ({trend}). Revise core concepts before final exams.{skill_note}"
    elif trend == "Declining":
        note = f"Overall score is {weighted_score:.1f}%, though recent exam scores dipped. Review weak topics from your latest exam."
    else:
        note = f"Demonstrating {tier.lower()} ({weighted_score:.1f}% across {completeness:.0f}% of exam weight; trend: {trend})."

    return SubjectKnowledgeJudgment(
        course_id=course_id,
        subject_name=subject_name,
        subject_code=subject_code,
        semester=semester,
        weighted_score=weighted_score,
        evaluation_completeness_pct=completeness,
        judgment_tier=tier,
        trend=trend,
        components=evaluated,
        mapped_skills=mapped_skills,
        advisory_note=note,
    )
