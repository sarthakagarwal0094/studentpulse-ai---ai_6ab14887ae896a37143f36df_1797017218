"""Deterministic Python curriculum-to-career matching engine."""

from dataclasses import dataclass
from typing import Dict, List, Optional, Set, Tuple


@dataclass(frozen=True)
class EnrolledCourseInput:
    course_id: str
    subject_name: str
    subject_code: Optional[str]
    semester: int
    academic_subject_id: Optional[str]


@dataclass(frozen=True)
class CanonicalSubjectCatalogEntry:
    academic_subject_id: str
    name: str
    slug: str
    typical_code: Optional[str]


@dataclass(frozen=True)
class CourseSkillEdge:
    academic_subject_id: str
    academic_subject_name: str
    skill_id: str
    skill_name: str
    relevance_strength: float
    coverage_depth: str
    rationale: Optional[str]


@dataclass(frozen=True)
class RoleSkillTarget:
    skill_id: str
    skill_name: str
    skill_category: str
    industry_benchmark: float
    importance_weight: float
    student_score: float


@dataclass(frozen=True)
class CourseMatchDetail:
    course_id: str
    student_subject_name: str
    matched_catalog_subject: Optional[str]
    semester: int
    mapped_career_skills: List[dict]
    other_mapped_skills: List[dict]


@dataclass(frozen=True)
class SkillCoverageItem:
    skill_id: str
    skill_name: str
    skill_category: str
    industry_benchmark: float
    student_score: float
    covered_by_curriculum: bool
    mastered_by_student: bool
    covering_courses: List[str]
    max_relevance_strength: float
    status_label: str


@dataclass(frozen=True)
class CurriculumAlignmentReport:
    curriculum_coverage_score: float
    total_required_skills: int
    covered_skills_count: int
    uncovered_skills_count: int
    mastered_skills_count: int
    course_matches: List[CourseMatchDetail]
    covered_skills: List[SkillCoverageItem]
    uncovered_skills: List[SkillCoverageItem]


_STOPWORDS = {"and", "of", "the", "for", "in", "to", "with", "introduction", "fundamentals", "basics"}


def _tokenize(text: str) -> Set[str]:
    cleaned = "".join(ch.lower() if ch.isalnum() else " " for ch in text)
    return {tok for tok in cleaned.split() if tok and tok not in _STOPWORDS}


def match_student_course_to_catalog(
    course: EnrolledCourseInput,
    catalog: List[CanonicalSubjectCatalogEntry],
) -> Optional[CanonicalSubjectCatalogEntry]:
    """Deterministically resolve a student's course name/code to a canonical AcademicSubject."""
    if course.academic_subject_id:
        for entry in catalog:
            if entry.academic_subject_id == course.academic_subject_id:
                return entry

    name_lower = course.subject_name.strip().lower()
    code_lower = (course.subject_code or "").strip().lower()

    # Exact name or code match first
    for entry in catalog:
        if entry.name.lower() == name_lower:
            return entry
        if code_lower and entry.typical_code and entry.typical_code.lower() == code_lower:
            return entry

    # Substring or token Jaccard overlap match
    student_tokens = _tokenize(course.subject_name)
    if not student_tokens:
        return None

    best_entry: Optional[CanonicalSubjectCatalogEntry] = None
    best_score = 0.0

    # Common academic shorthand aliases
    aliases = {
        "dbms": "database management systems",
        "dsa": "data structures & algorithms",
        "os": "operating systems",
        "cn": "computer networks",
        "ml": "machine learning",
        "se": "software engineering",
        "hci": "human-computer interaction & ui design",
        "oop": "java programming",
        "java": "java programming",
        "python": "python programming",
        "math": "mathematics",
        "maths": "mathematics",
        "calculus": "mathematics",
        "linear algebra": "mathematics",
        "statistics": "mathematics",
        "probability": "mathematics",
    }
    for alias, target in aliases.items():
        if alias in student_tokens or alias == name_lower:
            for entry in catalog:
                if target in entry.name.lower():
                    return entry

    for entry in catalog:
        cat_tokens = _tokenize(entry.name)
        if not cat_tokens:
            continue
        if name_lower in entry.name.lower() or entry.name.lower() in name_lower:
            return entry
        intersection = len(student_tokens & cat_tokens)
        union = len(student_tokens | cat_tokens)
        jaccard = intersection / union if union else 0.0
        if jaccard > best_score:
            best_score = jaccard
            best_entry = entry

    return best_entry if best_score >= 0.34 else None


def compute_curriculum_alignment(
    courses: List[EnrolledCourseInput],
    catalog: List[CanonicalSubjectCatalogEntry],
    edges: List[CourseSkillEdge],
    role_skills: List[RoleSkillTarget],
    mastery_gap_threshold: float = 15.0,
) -> CurriculumAlignmentReport:
    """Compute curriculum coverage across required job role skills without conflating enrollment with mastery."""
    edges_by_subject: Dict[str, List[CourseSkillEdge]] = {}
    for edge in edges:
        edges_by_subject.setdefault(edge.academic_subject_id, []).append(edge)

    role_skill_map: Dict[str, RoleSkillTarget] = {rs.skill_id: rs for rs in role_skills}
    covering_map: Dict[str, List[Tuple[str, float]]] = {}
    course_matches: List[CourseMatchDetail] = []

    for course in courses:
        matched = match_student_course_to_catalog(course, catalog)
        career_mapped: List[dict] = []
        other_mapped: List[dict] = []

        if matched:
            for edge in edges_by_subject.get(matched.academic_subject_id, []):
                payload = {
                    "skill_id": edge.skill_id,
                    "skill_name": edge.skill_name,
                    "relevance_strength": edge.relevance_strength,
                    "coverage_depth": edge.coverage_depth,
                    "rationale": edge.rationale,
                }
                if edge.skill_id in role_skill_map:
                    career_mapped.append(payload)
                    covering_map.setdefault(edge.skill_id, []).append(
                        (course.subject_name, edge.relevance_strength)
                    )
                else:
                    other_mapped.append(payload)

        course_matches.append(
            CourseMatchDetail(
                course_id=course.course_id,
                student_subject_name=course.subject_name,
                matched_catalog_subject=matched.name if matched else None,
                semester=course.semester,
                mapped_career_skills=sorted(career_mapped, key=lambda x: -x["relevance_strength"]),
                other_mapped_skills=sorted(other_mapped, key=lambda x: -x["relevance_strength"]),
            )
        )

    covered_items: List[SkillCoverageItem] = []
    uncovered_items: List[SkillCoverageItem] = []
    weighted_coverage_sum = 0.0
    total_weight = 0.0
    mastered_count = 0

    for target in role_skills:
        covers = covering_map.get(target.skill_id, [])
        is_covered = len(covers) > 0
        max_strength = max((c[1] for c in covers), default=0.0)
        course_names = sorted({c[0] for c in covers})

        # Mastery depends strictly on verified assessment score vs industry benchmark, NOT course enrollment
        gap = max(0.0, target.industry_benchmark - target.student_score)
        is_mastered = target.student_score > 0 and gap <= mastery_gap_threshold
        if is_mastered:
            mastered_count += 1

        if is_covered and is_mastered:
            status_label = "Covered & Mastered"
        elif is_covered:
            status_label = "Covered in Curriculum (Needs Skill Mastery)"
        elif is_mastered:
            status_label = "Self-Mastered Outside Curriculum"
        else:
            status_label = "Curriculum Gap (Not Covered)"

        item = SkillCoverageItem(
            skill_id=target.skill_id,
            skill_name=target.skill_name,
            skill_category=target.skill_category,
            industry_benchmark=target.industry_benchmark,
            student_score=target.student_score,
            covered_by_curriculum=is_covered,
            mastered_by_student=is_mastered,
            covering_courses=course_names,
            max_relevance_strength=round(max_strength, 2),
            status_label=status_label,
        )

        weight = max(0.1, target.importance_weight)
        total_weight += weight
        if is_covered:
            # Strength-weighted coverage credit (minimum 0.5 credit if mapped)
            weighted_coverage_sum += max(0.5, min(1.0, max_strength)) * weight
            covered_items.append(item)
        else:
            uncovered_items.append(item)

    coverage_score = round((weighted_coverage_sum / total_weight) * 100.0, 2) if total_weight > 0 else 0.0

    return CurriculumAlignmentReport(
        curriculum_coverage_score=coverage_score,
        total_required_skills=len(role_skills),
        covered_skills_count=len(covered_items),
        uncovered_skills_count=len(uncovered_items),
        mastered_skills_count=mastered_count,
        course_matches=course_matches,
        covered_skills=covered_items,
        uncovered_skills=uncovered_items,
    )
