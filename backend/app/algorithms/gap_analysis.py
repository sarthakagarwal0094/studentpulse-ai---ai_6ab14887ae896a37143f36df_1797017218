"""Deterministic Python skill gap analysis and career readiness engine."""

from dataclasses import dataclass
from typing import List


@dataclass(frozen=True)
class SkillRequirementInput:
    skill_id: str
    skill_name: str
    skill_category: str
    student_score: float
    industry_benchmark: float
    importance_weight: float
    is_core: bool
    covered_by_curriculum: bool = False


@dataclass(frozen=True)
class SkillGapItem:
    skill_id: str
    skill_name: str
    skill_category: str
    student_score: float
    industry_benchmark: float
    gap: float
    weighted_gap_priority: float
    importance_weight: float
    is_core: bool
    classification: str  # Strong | Developing | Needs Improvement
    covered_by_curriculum: bool


@dataclass(frozen=True)
class GapAnalysisResult:
    career_readiness_score: float
    strong_count: int
    developing_count: int
    needs_improvement_count: int
    items: List[SkillGapItem]


def classify_skill_gap(
    gap: float,
    strong_max_gap: float = 15.0,
    developing_max_gap: float = 35.0,
) -> str:
    """Classify skill status based on configurable gap thresholds."""
    if gap <= strong_max_gap:
        return "Strong"
    if gap <= developing_max_gap:
        return "Developing"
    return "Needs Improvement"


def calculate_skill_gaps(
    requirements: List[SkillRequirementInput],
    strong_max_gap: float = 15.0,
    developing_max_gap: float = 35.0,
) -> GapAnalysisResult:
    """Compute exact skill gaps and importance-weighted career readiness score (0-100)."""
    if not requirements:
        return GapAnalysisResult(
            career_readiness_score=0.0,
            strong_count=0,
            developing_count=0,
            needs_improvement_count=0,
            items=[],
        )

    items: List[SkillGapItem] = []
    weighted_attainment_sum = 0.0
    total_weight = 0.0
    strong_count = 0
    developing_count = 0
    needs_improvement_count = 0

    for req in requirements:
        clamped_student = max(0.0, min(100.0, float(req.student_score)))
        clamped_bench = max(1.0, min(100.0, float(req.industry_benchmark)))
        raw_gap = round(max(0.0, clamped_bench - clamped_student), 2)
        classification = classify_skill_gap(raw_gap, strong_max_gap, developing_max_gap)

        if classification == "Strong":
            strong_count += 1
        elif classification == "Developing":
            developing_count += 1
        else:
            needs_improvement_count += 1

        # Attainment ratio capped at 100% per skill so exceeding one benchmark doesn't hide large gaps elsewhere
        attainment_pct = min(100.0, (clamped_student / clamped_bench) * 100.0)
        weight = max(0.1, float(req.importance_weight))
        weighted_attainment_sum += attainment_pct * weight
        total_weight += weight

        # Priority score combines raw gap, importance weight, and penalty if not covered by curriculum
        curriculum_factor = 1.0 if req.covered_by_curriculum else 1.15
        priority_score = round(raw_gap * weight * curriculum_factor, 2)

        items.append(
            SkillGapItem(
                skill_id=req.skill_id,
                skill_name=req.skill_name,
                skill_category=req.skill_category,
                student_score=round(clamped_student, 2),
                industry_benchmark=round(clamped_bench, 2),
                gap=raw_gap,
                weighted_gap_priority=priority_score,
                importance_weight=weight,
                is_core=req.is_core,
                classification=classification,
                covered_by_curriculum=req.covered_by_curriculum,
            )
        )

    readiness = round(weighted_attainment_sum / total_weight, 2) if total_weight > 0 else 0.0
    items.sort(key=lambda x: (-x.weighted_gap_priority, -x.gap, x.skill_name))

    return GapAnalysisResult(
        career_readiness_score=readiness,
        strong_count=strong_count,
        developing_count=developing_count,
        needs_improvement_count=needs_improvement_count,
        items=items,
    )
