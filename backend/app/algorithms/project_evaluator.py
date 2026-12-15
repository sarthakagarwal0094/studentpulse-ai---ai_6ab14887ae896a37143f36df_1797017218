"""Deterministic Python GitHub project evaluator based on README, file extensions, and role skills."""

from dataclasses import dataclass
from typing import Dict, List, Set, Tuple


EXTENSION_TECH_MAP: Dict[str, Tuple[str, List[str]]] = {
    ".py": ("Python", ["python", "rest-apis"]),
    ".ipynb": ("Jupyter Notebooks", ["python", "data-analysis", "machine-learning"]),
    ".sql": ("SQL", ["sql", "database-design"]),
    ".js": ("JavaScript", ["web-frontend"]),
    ".jsx": ("React JSX", ["web-frontend", "ui-ux-design"]),
    ".ts": ("TypeScript", ["web-frontend", "rest-apis"]),
    ".tsx": ("React TypeScript", ["web-frontend", "ui-ux-design"]),
    ".html": ("HTML5", ["web-frontend", "ui-ux-design"]),
    ".css": ("CSS / Tailwind", ["web-frontend", "ui-ux-design"]),
    ".scss": ("SCSS", ["web-frontend", "ui-ux-design"]),
    ".java": ("Java", ["oop-java", "data-structures"]),
    ".go": ("Go", ["rest-apis", "system-design"]),
    ".rs": ("Rust", ["operating-systems", "data-structures"]),
    ".cpp": ("C++", ["data-structures", "operating-systems"]),
    ".c": ("C", ["operating-systems", "data-structures"]),
    ".sh": ("Shell Scripting", ["operating-systems", "cicd-devops"]),
    ".yml": ("YAML / CI Config", ["cicd-devops"]),
    ".yaml": ("YAML / CI Config", ["cicd-devops"]),
    ".tf": ("Terraform IaC", ["cloud-platforms", "cicd-devops"]),
    ".dockerfile": ("Docker", ["docker-containers"]),
    ".md": ("Markdown Docs", ["agile-collaboration"]),
}

SPECIAL_FILENAME_MAP: Dict[str, Tuple[str, List[str]]] = {
    "dockerfile": ("Docker", ["docker-containers"]),
    "docker-compose.yml": ("Docker Compose", ["docker-containers", "system-design"]),
    "docker-compose.yaml": ("Docker Compose", ["docker-containers", "system-design"]),
    "requirements.txt": ("Python Dependencies", ["python"]),
    "pyproject.toml": ("Python Packaging", ["python"]),
    "package.json": ("Node / Frontend Manifest", ["web-frontend"]),
    "pom.xml": ("Maven Java Build", ["oop-java"]),
    "build.gradle": ("Gradle Java Build", ["oop-java"]),
}

README_SKILL_KEYWORDS: Dict[str, List[str]] = {
    "python": ["python", "fastapi", "flask", "django", "pandas", "numpy", "pytest"],
    "sql": ["sql", "postgresql", "postgres", "mysql", "sqlite", "cte", "window function"],
    "database-design": ["schema", "migration", "database", "normalization", "rls", "foreign key", "erd"],
    "machine-learning": ["machine learning", "scikit-learn", "xgboost", "random forest", "regression", "classification"],
    "deep-learning": ["deep learning", "pytorch", "tensorflow", "neural network", "transformer", "cnn"],
    "nlp-genai": ["nlp", "llm", "rag", "gemini", "groq", "openai", "embedding", "whisper"],
    "mlops": ["mlops", "mlflow", "model serving", "drift", "inference"],
    "data-analysis": ["eda", "data analysis", "data cleaning", "exploratory", "cohort"],
    "data-visualization": ["recharts", "matplotlib", "seaborn", "plotly", "tableau", "power bi", "dashboard"],
    "data-engineering": ["etl", "elt", "airflow", "spark", "warehouse", "pipeline", "kafka"],
    "statistics": ["statistics", "hypothesis test", "p-value", "anova", "a/b test"],
    "probability": ["probability", "bayes", "stochastic", "distribution"],
    "mathematics": ["linear algebra", "matrix", "calculus", "eigenvalue"],
    "data-structures": ["algorithm", "binary search", "graph", "dynamic programming", "leetcode", "complexity"],
    "oop-java": ["java", "spring boot", "oop", "object-oriented", "hibernate"],
    "web-frontend": ["react", "vite", "tailwind", "next.js", "frontend", "redux"],
    "rest-apis": ["rest api", "fastapi", "endpoint", "swagger", "openapi", "jwt", "authentication"],
    "system-design": ["redis", "caching", "load balanc", "microservice", "rate limit", "scalability"],
    "operating-systems": ["thread", "concurrency", "mutex", "linux", "process", "posix"],
    "computer-networks": ["tcp", "http", "https", "dns", "tls", "socket", "websocket"],
    "cloud-platforms": ["aws", "gcp", "azure", "supabase", "cloud", "iam", "s3"],
    "docker-containers": ["docker", "container", "kubernetes", "dockerfile"],
    "cicd-devops": ["ci/cd", "github actions", "terraform", "ansible", "jenkins", "deployment"],
    "cybersecurity": ["owasp", "xss", "sql injection", "csrf", "security", "vulnerability", "rbac"],
    "network-security": ["firewall", "zero trust", "vpn", "mtls", "ids"],
    "cryptography": ["encryption", "aes", "rsa", "sha", "hash", "jwt", "tls"],
    "ui-ux-design": ["figma", "wireframe", "ui/ux", "design system", "accessibility", "wcag"],
    "user-research": ["usability", "user research", "persona", "user journey"],
    "product-strategy": ["roadmap", "prd", "kpi", "metrics", "prioritization"],
    "agile-collaboration": ["git", "agile", "unit test", "integration test", "pull request"],
}


@dataclass(frozen=True)
class ProjectEvaluationMetrics:
    project_score: float
    documentation_score: float
    architecture_score: float
    role_alignment_score: float
    judgment_tier: str
    detected_tech_stack: List[str]
    detected_skill_slugs: List[str]
    matched_role_skills: List[str]


def evaluate_github_project(
    readme_text: str,
    repo_description: str,
    extension_breakdown: Dict[str, int],
    file_paths: List[str],
    role_skill_targets: List[Tuple[str, str, float]],  # (skill_slug, skill_name, weight)
) -> ProjectEvaluationMetrics:
    """Deterministically score documentation, architecture, and role alignment from repo artifacts."""
    readme_clean = (readme_text or "").strip()
    readme_lower = f"{readme_clean}\n{repo_description or ''}".lower()

    # 1. Documentation score (0-100)
    doc_score = 0.0
    if readme_clean:
        doc_score += 30.0
        if len(readme_clean) >= 300:
            doc_score += 20.0
        if len(readme_clean) >= 1000:
            doc_score += 15.0
        section_hits = sum(
            1
            for kw in ("install", "setup", "usage", "feature", "architecture", "test", "api", "tech")
            if kw in readme_lower
        )
        doc_score += min(25.0, section_hits * 5.0)
    if (repo_description or "").strip():
        doc_score += 10.0
    doc_score = round(min(100.0, doc_score), 2)

    # 2. Architecture & engineering breadth score (0-100)
    total_files = len(file_paths)
    code_extensions = {
        ".py", ".ipynb", ".sql", ".js", ".jsx", ".ts", ".tsx", ".java",
        ".go", ".rs", ".cpp", ".c", ".html", ".css", ".scss", ".sh",
    }
    code_file_count = sum(count for ext, count in extension_breakdown.items() if ext in code_extensions)
    has_tests = any(
        "test" in path.lower() or "spec" in path.lower()
        for path in file_paths
    )
    lower_basenames = {path.rsplit("/", 1)[-1].lower() for path in file_paths}
    has_manifest = any(
        name in lower_basenames
        for name in ("requirements.txt", "pyproject.toml", "package.json", "pom.xml", "build.gradle", "go.mod", "cargo.toml")
    )
    has_infra_or_migrations = any(
        name in lower_basenames or ".github/workflows/" in path.lower() or "migration" in path.lower()
        for path in file_paths
        for name in (path.rsplit("/", 1)[-1].lower(),)
    ) or ".sql" in extension_breakdown or ".yml" in extension_breakdown or ".yaml" in extension_breakdown

    arch_score = 0.0
    if total_files > 0:
        arch_score += min(25.0, code_file_count * 2.5)
        arch_score += min(15.0, len(extension_breakdown) * 3.0)
    if has_tests:
        arch_score += 25.0
    if has_manifest:
        arch_score += 20.0
    if has_infra_or_migrations:
        arch_score += 15.0
    arch_score = round(min(100.0, arch_score), 2)

    # 3. Tech stack & skill detection from extensions, special filenames, and README keywords
    tech_stack: Set[str] = set()
    detected_slugs: Set[str] = set()

    for ext in extension_breakdown:
        if ext in EXTENSION_TECH_MAP:
            label, slugs = EXTENSION_TECH_MAP[ext]
            tech_stack.add(label)
            detected_slugs.update(slugs)

    for path in file_paths:
        lower_path = path.lower()
        basename = lower_path.rsplit("/", 1)[-1]
        if basename in SPECIAL_FILENAME_MAP:
            label, slugs = SPECIAL_FILENAME_MAP[basename]
            tech_stack.add(label)
            detected_slugs.update(slugs)
        if ".github/workflows/" in lower_path:
            tech_stack.add("GitHub Actions CI/CD")
            detected_slugs.add("cicd-devops")
        if "test" in basename or "/tests/" in lower_path:
            detected_slugs.add("agile-collaboration")

    for slug, keywords in README_SKILL_KEYWORDS.items():
        if any(kw in readme_lower for kw in keywords):
            detected_slugs.add(slug)

    # 4. Target Role Alignment score (0-100)
    matched_role_skills: List[str] = []
    if role_skill_targets:
        matched_weight = 0.0
        total_weight = 0.0
        for slug, name, weight in role_skill_targets:
            w = max(0.1, float(weight))
            total_weight += w
            if slug in detected_slugs:
                matched_weight += w
                matched_role_skills.append(name)
        role_alignment = round((matched_weight / total_weight) * 100.0, 2) if total_weight > 0 else 0.0
    else:
        role_alignment = round(min(100.0, len(detected_slugs) * 12.5), 2)

    # 5. Composite Project Score
    project_score = round(
        (0.25 * doc_score) + (0.35 * arch_score) + (0.40 * role_alignment),
        2,
    )

    if project_score >= 80.0:
        tier = "Production-Ready Alignment"
    elif project_score >= 65.0:
        tier = "Strong Applied Project"
    elif project_score >= 45.0:
        tier = "Developing Prototype"
    else:
        tier = "Early Starter / Needs Documentation"

    return ProjectEvaluationMetrics(
        project_score=project_score,
        documentation_score=doc_score,
        architecture_score=arch_score,
        role_alignment_score=role_alignment,
        judgment_tier=tier,
        detected_tech_stack=sorted(tech_stack),
        detected_skill_slugs=sorted(detected_slugs),
        matched_role_skills=matched_role_skills,
    )
