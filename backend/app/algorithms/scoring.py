"""Deterministic Python scoring algorithms for diagnostic skill assessments."""

from dataclasses import dataclass
from typing import Dict, List, Optional


DIFFICULTY_WEIGHTS: Dict[str, float] = {
    "beginner": 1.0,
    "intermediate": 1.25,
    "advanced": 1.5,
}


@dataclass(frozen=True)
class EvaluatedQuestionInput:
    question_id: str
    skill_id: str
    skill_name: str
    domain_name: str
    difficulty: str
    is_correct: bool


@dataclass(frozen=True)
class SkillScoreResult:
    skill_id: str
    skill_name: str
    score: float
    proficiency_level: str
    questions_answered: int
    correct_count: int


@dataclass(frozen=True)
class AssessmentScoreSummary:
    overall_score: float
    total_questions: int
    correct_answers: int
    skill_scores: List[SkillScoreResult]
    domain_scores: Dict[str, float]
    strongest_skills: List[str]
    weakest_skills: List[str]


def classify_proficiency(score: float) -> str:
    """Map a 0-100 score into a deterministic proficiency tier."""
    if score >= 85.0:
        return "Advanced"
    if score >= 65.0:
        return "Proficient"
    if score >= 45.0:
        return "Developing"
    return "Foundational"


def calculate_assessment_scores(
    items: List[EvaluatedQuestionInput],
) -> AssessmentScoreSummary:
    """Compute difficulty-weighted overall, skill-wise, and domain-wise scores (0-100)."""
    if not items:
        return AssessmentScoreSummary(
            overall_score=0.0,
            total_questions=0,
            correct_answers=0,
            skill_scores=[],
            domain_scores={},
            strongest_skills=[],
            weakest_skills=[],
        )

    total_weight = 0.0
    earned_weight = 0.0
    correct_total = 0

    skill_buckets: Dict[str, dict] = {}
    domain_buckets: Dict[str, dict] = {}

    for item in items:
        weight = DIFFICULTY_WEIGHTS.get(item.difficulty.lower(), 1.0)
        total_weight += weight
        if item.is_correct:
            earned_weight += weight
            correct_total += 1

        sb = skill_buckets.setdefault(
            item.skill_id,
            {
                "skill_name": item.skill_name,
                "total_weight": 0.0,
                "earned_weight": 0.0,
                "total": 0,
                "correct": 0,
            },
        )
        sb["total_weight"] += weight
        sb["total"] += 1
        if item.is_correct:
            sb["earned_weight"] += weight
            sb["correct"] += 1

        dom_key = item.domain_name or "General Competencies"
        db = domain_buckets.setdefault(dom_key, {"total_weight": 0.0, "earned_weight": 0.0})
        db["total_weight"] += weight
        if item.is_correct:
            db["earned_weight"] += weight

    overall_score = round((earned_weight / total_weight) * 100.0, 2) if total_weight > 0 else 0.0

    skill_results: List[SkillScoreResult] = []
    for skill_id, bucket in skill_buckets.items():
        s_score = (
            round((bucket["earned_weight"] / bucket["total_weight"]) * 100.0, 2)
            if bucket["total_weight"] > 0
            else 0.0
        )
        skill_results.append(
            SkillScoreResult(
                skill_id=skill_id,
                skill_name=bucket["skill_name"],
                score=s_score,
                proficiency_level=classify_proficiency(s_score),
                questions_answered=bucket["total"],
                correct_count=bucket["correct"],
            )
        )

    skill_results.sort(key=lambda r: (-r.score, r.skill_name))

    domain_scores: Dict[str, float] = {
        dom: round((b["earned_weight"] / b["total_weight"]) * 100.0, 2) if b["total_weight"] > 0 else 0.0
        for dom, b in domain_buckets.items()
    }

    strongest = [s.skill_name for s in skill_results[:3] if s.score >= 60.0]
    weakest = [s.skill_name for s in sorted(skill_results, key=lambda r: (r.score, r.skill_name))[:3] if s.score < 75.0]

    return AssessmentScoreSummary(
        overall_score=overall_score,
        total_questions=len(items),
        correct_answers=correct_total,
        skill_scores=skill_results,
        domain_scores=domain_scores,
        strongest_skills=strongest,
        weakest_skills=weakest,
    )
