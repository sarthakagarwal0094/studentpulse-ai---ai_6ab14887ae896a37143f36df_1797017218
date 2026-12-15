"""Deterministic Python learning roadmap generator based on skill gaps and curriculum coverage."""

from dataclasses import dataclass
from typing import List

from app.algorithms.gap_analysis import SkillGapItem


@dataclass(frozen=True)
class PlannedRoadmapTask:
    skill_id: str
    skill_name: str
    horizon: str  # immediate | short_term | medium_term | long_term
    priority: str  # critical | high | medium | maintenance
    title: str
    description: str
    current_proficiency: float
    target_proficiency: float
    estimated_hours: int
    activities: List[str]
    covered_by_curriculum: bool
    sort_order: int


def build_learning_roadmap_plan(
    gap_items: List[SkillGapItem],
    job_role_title: str,
) -> List[PlannedRoadmapTask]:
    """Generate an ordered multi-horizon improvement plan from deterministic skill gap items."""
    if not gap_items:
        return []

    tasks: List[PlannedRoadmapTask] = []
    # Sort descending by priority score so highest-impact gaps appear first
    ordered = sorted(gap_items, key=lambda x: (-x.weighted_gap_priority, -x.gap, x.skill_name))

    for idx, item in enumerate(ordered):
        if item.classification == "Needs Improvement" and (not item.covered_by_curriculum or item.is_core):
            horizon = "immediate" if idx < 3 else "short_term"
            priority = "critical" if item.is_core else "high"
        elif item.classification == "Needs Improvement":
            horizon = "short_term"
            priority = "high"
        elif item.classification == "Developing":
            horizon = "short_term" if idx < 5 else "medium_term"
            priority = "medium"
        else:
            horizon = "long_term"
            priority = "maintenance"

        gap_amount = max(5.0, item.gap)
        estimated_hours = int(max(4, min(36, round(gap_amount * 0.45))))

        curriculum_note = (
            "Align practice directly with your active academic coursework."
            if item.covered_by_curriculum
            else "Not covered in your current semester courses — prioritize self-directed modules."
        )

        if item.classification == "Strong":
            title = f"Maintain & Apply {item.skill_name} in {job_role_title} Projects"
            activities = [
                f"Build one portfolio artifact combining {item.skill_name} with core {job_role_title} workflows.",
                f"Review advanced edge cases and benchmark optimizations for {item.skill_name}.",
            ]
        else:
            title = f"Close {round(item.gap)}-Point {item.skill_name} Benchmark Gap"
            activities = [
                f"Complete focused concept drills raising {item.skill_name} from {round(item.student_score)}% toward {round(item.industry_benchmark)}%.",
                f"Solve 3 applied exercises targeting industry competencies for {job_role_title}.",
                f"Retake the diagnostic assessment to verify measurable score improvement.",
            ]

        tasks.append(
            PlannedRoadmapTask(
                skill_id=item.skill_id,
                skill_name=item.skill_name,
                horizon=horizon,
                priority=priority,
                title=title,
                description=(
                    f"Current score: {round(item.student_score)}/100 vs industry benchmark "
                    f"{round(item.industry_benchmark)}/100. {curriculum_note}"
                ),
                current_proficiency=item.student_score,
                target_proficiency=item.industry_benchmark,
                estimated_hours=estimated_hours,
                activities=activities,
                covered_by_curriculum=item.covered_by_curriculum,
                sort_order=idx,
            )
        )

    return tasks
