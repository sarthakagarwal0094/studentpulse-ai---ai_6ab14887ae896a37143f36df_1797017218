"""Unit tests for deterministic Python scoring, gap analysis, curriculum mapping, and roadmap algorithms."""

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.algorithms.curriculum_mapping import (
    CanonicalSubjectCatalogEntry,
    CourseSkillEdge,
    EnrolledCourseInput,
    RoleSkillTarget,
    compute_curriculum_alignment,
    match_student_course_to_catalog,
)
from app.algorithms.gap_analysis import SkillRequirementInput, calculate_skill_gaps, classify_skill_gap
from app.algorithms.roadmap_engine import build_learning_roadmap_plan
from app.algorithms.scoring import EvaluatedQuestionInput, calculate_assessment_scores, classify_proficiency


def test_assessment_scoring_weights_difficulty():
    items = [
        EvaluatedQuestionInput("q1", "s1", "Python", "Software", "beginner", True),          # weight 1.0
        EvaluatedQuestionInput("q2", "s1", "Python", "Software", "advanced", False),         # weight 1.5
        EvaluatedQuestionInput("q3", "s2", "SQL", "Data & Analytics", "intermediate", True), # weight 1.25
    ]
    summary = calculate_assessment_scores(items)
    # earned = 1.0 + 1.25 = 2.25, total = 3.75 => 60.0%
    assert summary.overall_score == 60.0
    assert summary.correct_answers == 2
    assert summary.total_questions == 3
    scores = {s.skill_name: s.score for s in summary.skill_scores}
    assert scores["Python"] == 40.0
    assert scores["SQL"] == 100.0
    assert summary.domain_scores["Data & Analytics"] == 100.0
    assert summary.domain_scores["Software"] == 40.0


def test_assessment_scoring_handles_empty_and_proficiency_tiers():
    empty = calculate_assessment_scores([])
    assert empty.overall_score == 0.0
    assert empty.skill_scores == []
    assert empty.domain_scores == {}

    assert classify_proficiency(90.0) == "Advanced"
    assert classify_proficiency(70.0) == "Proficient"
    assert classify_proficiency(50.0) == "Developing"
    assert classify_proficiency(30.0) == "Foundational"


def test_skill_gap_calculation_and_thresholds():
    reqs = [
        SkillRequirementInput("1", "Python", "Programming", student_score=80, industry_benchmark=90, importance_weight=1.5, is_core=True, covered_by_curriculum=True),
        SkillRequirementInput("2", "SQL", "Data", student_score=65, industry_benchmark=85, importance_weight=1.0, is_core=True, covered_by_curriculum=True),
        SkillRequirementInput("3", "Machine Learning", "AI", student_score=30, industry_benchmark=85, importance_weight=1.5, is_core=True, covered_by_curriculum=False),
    ]
    result = calculate_skill_gaps(reqs, strong_max_gap=15.0, developing_max_gap=35.0)
    by_name = {i.skill_name: i for i in result.items}

    assert by_name["Python"].gap == 10.0
    assert by_name["Python"].classification == "Strong"
    assert by_name["SQL"].gap == 20.0
    assert by_name["SQL"].classification == "Developing"
    assert by_name["Machine Learning"].gap == 55.0
    assert by_name["Machine Learning"].classification == "Needs Improvement"
    assert result.strong_count == 1
    assert result.developing_count == 1
    assert result.needs_improvement_count == 1
    assert 0 < result.career_readiness_score < 100
    # Highest priority should be Machine Learning (large gap + uncovered + 1.5x weight)
    assert result.items[0].skill_name == "Machine Learning"


def test_skill_gap_clamps_scores_and_caps_attainment():
    reqs = [
        SkillRequirementInput("1", "Python", "Programming", student_score=120, industry_benchmark=80, importance_weight=1.0, is_core=True, covered_by_curriculum=True),
        SkillRequirementInput("2", "SQL", "Data", student_score=-10, industry_benchmark=80, importance_weight=1.0, is_core=True, covered_by_curriculum=True),
    ]
    result = calculate_skill_gaps(reqs)
    by_name = {i.skill_name: i for i in result.items}
    assert by_name["Python"].student_score == 100.0
    assert by_name["Python"].gap == 0.0
    assert by_name["SQL"].student_score == 0.0
    assert by_name["SQL"].gap == 80.0
    # Exceeding Python benchmark is capped at 100% attainment, so overall readiness is (100 + 0) / 2 = 50%
    assert result.career_readiness_score == 50.0
    assert classify_skill_gap(10.0, strong_max_gap=5.0, developing_max_gap=20.0) == "Developing"
    assert calculate_skill_gaps([]).career_readiness_score == 0.0


def test_curriculum_mapping_separates_coverage_from_mastery():
    courses = [
        EnrolledCourseInput("c1", "DBMS", "CS301", 5, None),
        EnrolledCourseInput("c2", "Mathematics", "MA201", 5, None),
        EnrolledCourseInput("c3", "World History", "HU101", 5, None),
    ]
    catalog = [
        CanonicalSubjectCatalogEntry("sub1", "Database Management Systems", "dbms", "CS301"),
        CanonicalSubjectCatalogEntry("sub2", "Mathematics (Probability, Statistics & Linear Algebra)", "math", "MA201"),
    ]
    edges = [
        CourseSkillEdge("sub1", "Database Management Systems", "sk-sql", "SQL", 0.95, "deep", "SQL joins"),
        CourseSkillEdge("sub2", "Mathematics", "sk-stat", "Statistics", 0.88, "deep", "Hypothesis testing"),
    ]
    role_skills = [
        RoleSkillTarget("sk-sql", "SQL", "Data", 85, 1.3, student_score=0.0),          # covered, NOT mastered
        RoleSkillTarget("sk-stat", "Statistics", "Math", 90, 1.4, student_score=80.0), # covered & mastered
        RoleSkillTarget("sk-ml", "Machine Learning", "AI", 85, 1.4, student_score=75.0), # self-mastered outside curriculum
        RoleSkillTarget("sk-dl", "Deep Learning", "AI", 80, 1.0, student_score=0.0),   # curriculum gap
    ]
    report = compute_curriculum_alignment(courses, catalog, edges, role_skills)
    assert report.covered_skills_count == 2
    assert report.uncovered_skills_count == 2
    assert report.mastered_skills_count == 2

    sql_item = next(i for i in report.covered_skills if i.skill_name == "SQL")
    assert sql_item.covered_by_curriculum is True
    assert sql_item.mastered_by_student is False
    assert sql_item.status_label == "Covered in Curriculum (Needs Skill Mastery)"

    ml_item = next(i for i in report.uncovered_skills if i.skill_name == "Machine Learning")
    assert ml_item.status_label == "Self-Mastered Outside Curriculum"

    dl_item = next(i for i in report.uncovered_skills if i.skill_name == "Deep Learning")
    assert dl_item.status_label == "Curriculum Gap (Not Covered)"

    # Custom unmapped course does not falsely match a catalog subject
    assert match_student_course_to_catalog(courses[2], catalog) is None


def test_roadmap_engine_prioritizes_uncovered_critical_gaps():
    reqs = [
        SkillRequirementInput("1", "Python", "Prog", 85, 90, 1.4, True, True),
        SkillRequirementInput("2", "Machine Learning", "AI", 20, 85, 1.5, True, False),
        SkillRequirementInput("3", "SQL", "Data", 65, 85, 1.0, True, True),
    ]
    gaps = calculate_skill_gaps(reqs)
    plan = build_learning_roadmap_plan(gaps.items, "Data Scientist")
    assert len(plan) == 3
    assert plan[0].skill_name == "Machine Learning"
    assert plan[0].horizon == "immediate"
    assert plan[0].priority == "critical"
    assert plan[1].skill_name == "SQL"
    assert plan[1].horizon == "short_term"
    assert plan[2].skill_name == "Python"
    assert plan[2].horizon == "long_term"
    assert build_learning_roadmap_plan([], "Data Scientist") == []
