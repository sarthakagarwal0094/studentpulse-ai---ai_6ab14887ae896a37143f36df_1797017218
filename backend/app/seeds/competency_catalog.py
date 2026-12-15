"""Deterministic catalog of 460+ industry benchmark competencies across 4 core domains."""

from typing import Dict, List, TypedDict


class CompetencyEntry(TypedDict):
    code: str
    domain_slug: str
    name: str
    description: str
    category: str
    subcategory: str
    required_proficiency_level: str
    benchmark_score: int
    industry_relevance: float
    skill_slugs: List[str]


CORE_DOMAINS = [
    {
        "slug": "data-analytics",
        "name": "Data & Analytics",
        "description": "Data querying, statistical inference, analytics engineering, visualization, and quantitative decision support.",
        "display_order": 1,
    },
    {
        "slug": "ai-ml",
        "name": "AI & Machine Learning",
        "description": "Predictive modeling, neural architectures, feature engineering, model evaluation, and applied ML production systems.",
        "display_order": 2,
    },
    {
        "slug": "software-engineering",
        "name": "Software Development",
        "description": "Algorithms, OOP architecture, full-stack web engineering, relational systems, and scalable backend services.",
        "display_order": 3,
    },
    {
        "slug": "cloud-security-professional",
        "name": "Cloud, Security & Professional Skills",
        "description": "Cloud architecture, CI/CD reliability, cybersecurity defense, product design thinking, and agile delivery.",
        "display_order": 4,
    },
]


# Structured taxonomy blocks per domain. Each (topic_label, detail, prof_level, score, relevance, skills)
# expands cleanly with standardized competency facets so every single record has a distinct real-world
# engineering/analytics definition and deterministic benchmark score (zero randomness).
_DOMAIN_BLOCKS: Dict[str, List[dict]] = {
    "data-analytics": [
        {
            "category": "SQL & Data Querying",
            "subcategory": "Relational Extraction & Aggregation",
            "skill_slugs": ["sql", "database-design"],
            "topics": [
                ("Multi-Table Relational Joins", "Combine normalized tables accurately with inner, left, and semi-joins without row multiplication.", "Advanced", 88, 0.96),
                ("Window Functions & Ranking", "Compute rolling metrics, cohort retention, and top-N partitions using OVER clauses.", "Advanced", 86, 0.94),
                ("Common Table Expressions (CTEs)", "Structure multi-step analytical queries with readable modular CTE pipelines.", "Intermediate", 84, 0.92),
                ("Query Execution Plan Profiling", "Diagnose sequential scans and missing composite indexes using EXPLAIN ANALYZE.", "Advanced", 80, 0.88),
                ("Temporal & Cohort Grouping", "Aggregate time-series events across fiscal calendars, sessions, and user cohorts.", "Intermediate", 82, 0.90),
                ("Data Integrity & Constraint Auditing", "Detect orphaned foreign keys, duplicate keys, and null anomalies via SQL assertions.", "Intermediate", 80, 0.87),
            ],
        },
        {
            "category": "Data Wrangling & Python Analytics",
            "subcategory": "Tabular Transformation & Cleaning",
            "skill_slugs": ["python", "data-analysis"],
            "topics": [
                ("Vectorized DataFrame Processing", "Transform large tabular datasets using Pandas/Polars vectorized operations.", "Advanced", 88, 0.96),
                ("Missing Data & Outlier Diagnostics", "Evaluate MCAR/MAR missingness mechanisms and apply domain-safe imputation.", "Intermediate", 82, 0.91),
                ("Schema Normalization & Reshaping", "Pivot, melt, and normalize nested JSON or semi-structured event payloads.", "Intermediate", 80, 0.89),
                ("Automated Data Quality Validation", "Enforce schema contracts, range bounds, and freshness checks in pipelines.", "Advanced", 83, 0.90),
                ("Reproducible Exploratory Notebooks", "Structure deterministic EDA scripts separating raw ingestion from summary outputs.", "Intermediate", 79, 0.86),
                ("Memory-Efficient Chunked Processing", "Stream multi-gigabyte CSV/Parquet files using typed dtypes and lazy evaluation.", "Advanced", 81, 0.85),
            ],
        },
        {
            "category": "Statistics & Experimentation",
            "subcategory": "Hypothesis Testing & Inference",
            "skill_slugs": ["statistics", "probability", "mathematics"],
            "topics": [
                ("Parametric & Non-Parametric Hypothesis Tests", "Select t-tests, Mann-Whitney U, or chi-square tests based on distributional assumptions.", "Advanced", 87, 0.95),
                ("A/B Test Power & Sample Sizing", "Calculate minimum detectable effect, statistical power, and experiment runtime.", "Advanced", 86, 0.93),
                ("Confidence Interval Estimation", "Quantify estimator uncertainty via analytical and bootstrap confidence intervals.", "Intermediate", 83, 0.90),
                ("Multiple Testing Correction", "Control false discovery rate using Benjamini-Hochberg and Bonferroni adjustments.", "Advanced", 80, 0.86),
                ("Bayes Theorem & Posterior Updating", "Update prior beliefs with observed conversion or diagnostic likelihoods.", "Intermediate", 82, 0.89),
                ("Regression Diagnostics & Collinearity", "Inspect residual homoscedasticity, VIF, and leverage points in linear models.", "Advanced", 85, 0.91),
            ],
        },
        {
            "category": "Data Visualization & BI Storytelling",
            "subcategory": "Executive Dashboards & Metric Design",
            "skill_slugs": ["data-visualization", "business-intelligence"],
            "topics": [
                ("KPI Hierarchy & North-Star Modeling", "Decompose business outcomes into leading operational indicators and guardrail metrics.", "Intermediate", 82, 0.92),
                ("Perceptual Chart Selection", "Choose bar, slope, scatter, or distribution encodings aligned to analytical tasks.", "Intermediate", 80, 0.89),
                ("Interactive BI Drill-Down Design", "Architect parameterized executive dashboards with clean cross-filtering.", "Intermediate", 81, 0.88),
                ("Visual Narrative & Actionable Framing", "Translate quantitative findings into concise decision recommendations for stakeholders.", "Intermediate", 83, 0.91),
                ("Accessible Color & Typography Contrast", "Design readable charts with clear axis scaling, labels, and zero misleading truncation.", "Foundational", 78, 0.84),
            ],
        },
        {
            "category": "Data Engineering & Warehousing",
            "subcategory": "ETL Pipelines & Dimensional Modeling",
            "skill_slugs": ["data-engineering", "sql", "python"],
            "topics": [
                ("Star & Snowflake Dimensional Modeling", "Design fact and slowly changing dimension (SCD Type 2) warehouse tables.", "Advanced", 85, 0.92),
                ("Idempotent ETL/ELT Orchestration", "Build backfill-safe batch DAGs with deterministic retry semantics.", "Advanced", 84, 0.91),
                ("Columnar Storage & Partitioning", "Optimize Parquet partitioning and clustering keys for analytical scan efficiency.", "Advanced", 82, 0.88),
                ("Incremental CDC Ingestion", "Capture database row mutations cleanly using watermark and log-based patterns.", "Advanced", 81, 0.87),
                ("Data Lineage & Catalog Governance", "Document upstream dependencies, PII classification, and metric ownership.", "Intermediate", 77, 0.83),
                ("Streaming Event Schema Evolution", "Handle backward-compatible schema changes in event-driven ingestion flows.", "Advanced", 80, 0.84),
            ],
        },
    ],
    "ai-ml": [
        {
            "category": "Supervised & Unsupervised Machine Learning",
            "subcategory": "Classical Modeling & Feature Engineering",
            "skill_slugs": ["machine-learning", "python", "statistics"],
            "topics": [
                ("Leakage-Free Cross-Validation", "Prevent target leakage using grouped, stratified, and time-aware CV splits.", "Advanced", 90, 0.97),
                ("Tree Ensembles & Gradient Boosting", "Tune XGBoost/LightGBM depth, learning rate, and regularization for tabular data.", "Advanced", 88, 0.95),
                ("Domain Feature Engineering", "Construct interaction ratios, target encodings, and temporal lag features.", "Advanced", 86, 0.94),
                ("Regularized Linear & Logistic Models", "Apply L1/L2 penalties and interpret standardized feature coefficients.", "Intermediate", 84, 0.91),
                ("Clustering & Dimensionality Reduction", "Apply k-means, HDBSCAN, PCA, and UMAP for customer segmentation and diagnostics.", "Intermediate", 81, 0.88),
                ("Class Imbalance & Calibration", "Optimize precision-recall trade-offs, threshold tuning, and probability calibration.", "Advanced", 85, 0.92),
            ],
        },
        {
            "category": "Deep Learning & Neural Architectures",
            "subcategory": "Representation Learning & Optimization",
            "skill_slugs": ["deep-learning", "python", "mathematics"],
            "topics": [
                ("Backpropagation & Gradient Stability", "Diagnose vanishing/exploding gradients using normalization and residual connections.", "Advanced", 84, 0.91),
                ("Convolutional & Spatial Representations", "Design CNN transfer-learning pipelines for image classification and detection.", "Advanced", 80, 0.86),
                ("Transformer Attention & Sequence Modeling", "Explain self-attention scaling, positional encoding, and causal masking.", "Advanced", 86, 0.93),
                ("Loss Function & Optimizer Selection", "Select AdamW, cosine annealing, and task-specific objectives (focal, contrastive).", "Advanced", 83, 0.89),
                ("Mixed-Precision & GPU Training Efficiency", "Profile dataloader bottlenecks and memory footprints during model training.", "Intermediate", 78, 0.84),
            ],
        },
        {
            "category": "NLP & Generative AI Engineering",
            "subcategory": "Embeddings, RAG & Evaluation",
            "skill_slugs": ["nlp-genai", "machine-learning", "python"],
            "topics": [
                ("Dense Embeddings & Semantic Retrieval", "Build vector indexing and hybrid lexical-semantic search pipelines.", "Advanced", 85, 0.94),
                ("Retrieval-Augmented Generation (RAG)", "Ground LLM outputs in verified database context with citation attribution.", "Advanced", 86, 0.95),
                ("Structured Output & Schema Validation", "Enforce deterministic JSON schemas and retry guards on generative responses.", "Intermediate", 84, 0.92),
                ("Hallucination & Faithfulness Evaluation", "Benchmark RAG pipelines for context recall, groundedness, and latency.", "Advanced", 83, 0.90),
                ("Token Budgeting & Caching Strategy", "Minimize inference cost via semantic/exact caching and deterministic pre-filtering.", "Intermediate", 82, 0.89),
                ("Prompt Injection & Safety Guardrails", "Sanitize untrusted inputs and isolate system instructions from user payloads.", "Advanced", 84, 0.91),
            ],
        },
        {
            "category": "MLOps & Model Evaluation",
            "subcategory": "Deployment, Monitoring & Governance",
            "skill_slugs": ["mlops", "machine-learning", "docker-containers"],
            "topics": [
                ("Experiment & Artifact Versioning", "Track datasets, hyperparameters, and model weights reproducibly across runs.", "Intermediate", 82, 0.90),
                ("Low-Latency Inference API Serving", "Serve serialized models with batched preprocessing and strict input validation.", "Advanced", 84, 0.91),
                ("Data & Concept Drift Monitoring", "Detect feature distribution shift (PSI/KS tests) and performance decay in production.", "Advanced", 83, 0.90),
                ("Shadow & Canary Model Rollouts", "Validate candidate models against live traffic before full promotion.", "Advanced", 80, 0.86),
                ("Fairness, Explainability & SHAP", "Compute global and local feature attributions to audit subgroup disparities.", "Intermediate", 81, 0.88),
                ("Automated Retraining Pipelines", "Trigger scheduled or drift-based retraining with automated regression gates.", "Advanced", 79, 0.85),
            ],
        },
        {
            "category": "Mathematical Foundations for AI",
            "subcategory": "Linear Algebra, Calculus & Optimization",
            "skill_slugs": ["mathematics", "probability", "statistics"],
            "topics": [
                ("Matrix Decompositions & Eigen-Analysis", "Apply SVD and eigendecomposition to covariance analysis and embeddings.", "Intermediate", 82, 0.89),
                ("Multivariate Gradients & Jacobians", "Compute partial derivatives and chain-rule updates across vector functions.", "Intermediate", 81, 0.87),
                ("Convexity & Constrained Optimization", "Understand gradient descent convergence, learning-rate schedules, and duality.", "Intermediate", 79, 0.85),
                ("Probability Distributions & Likelihood", "Model Bernoulli, Gaussian, Poisson, and Dirichlet processes with MLE/MAP.", "Advanced", 84, 0.92),
                ("Information Theory & Entropy Metrics", "Apply KL divergence, cross-entropy, and mutual information to feature selection.", "Intermediate", 80, 0.86),
                ("Monte Carlo & Simulation Methods", "Estimate intractable expectations and risk distributions using stochastic sampling.", "Intermediate", 78, 0.83),
            ],
        },
    ],
    "software-engineering": [
        {
            "category": "Data Structures & Algorithms",
            "subcategory": "Problem Solving & Complexity Analysis",
            "skill_slugs": ["data-structures", "python", "oop-java"],
            "topics": [
                ("Asymptotic Time & Space Complexity", "Analyze worst-case and amortized Big-O bounds for recursive and iterative code.", "Advanced", 88, 0.96),
                ("Hash Tables, Trees & Heaps", "Select balanced trees, tries, or priority queues for low-latency lookups.", "Advanced", 86, 0.94),
                ("Graph Traversal & Shortest Paths", "Implement BFS, DFS, topological sort, and Dijkstra for dependency graphs.", "Advanced", 84, 0.91),
                ("Dynamic Programming & Memoization", "Decompose overlapping subproblems into state transitions and bottom-up tables.", "Intermediate", 80, 0.87),
                ("Sliding Window & Two-Pointer Patterns", "Optimize sequence processing from quadratic to linear time complexity.", "Intermediate", 83, 0.90),
                ("Concurrency-Safe Data Access", "Prevent race conditions and deadlocks using immutable structures and locks.", "Intermediate", 79, 0.85),
            ],
        },
        {
            "category": "Object-Oriented & Backend Architecture",
            "subcategory": "APIs, Services & Maintainable Design",
            "skill_slugs": ["oop-java", "rest-apis", "python"],
            "topics": [
                ("SOLID Principles & Clean Abstractions", "Separate domain logic, persistence, and transport layers cleanly.", "Advanced", 86, 0.94),
                ("RESTful Resource & Status Semantics", "Design idempotent HTTP endpoints with accurate status codes and error envelopes.", "Advanced", 88, 0.95),
                ("Schema Validation & Serialization", "Enforce strict request/response type contracts using Pydantic or OpenAPI schemas.", "Advanced", 86, 0.93),
                ("Authentication & Token Middleware", "Validate JWT signatures, session claims, and role-based route permissions.", "Advanced", 85, 0.92),
                ("Automated Unit & Integration Testing", "Write deterministic pytest/JUnit suites with isolated database fixtures.", "Advanced", 84, 0.92),
                ("Asynchronous I/O & Background Tasks", "Offload slow external calls and batch processing safely off request threads.", "Intermediate", 81, 0.88),
            ],
        },
        {
            "category": "Frontend & Interactive Web Engineering",
            "subcategory": "React Architecture & State Management",
            "skill_slugs": ["web-frontend", "rest-apis"],
            "topics": [
                ("Component Composition & Custom Hooks", "Build reusable React components and encapsulate data-fetching logic in hooks.", "Advanced", 87, 0.94),
                ("Client Routing & Protected Views", "Enforce auth guards, deep linking, and clean fallback routes in SPAs.", "Intermediate", 84, 0.91),
                ("Form Validation & Optimistic UX", "Provide accessible inline validation, loading skeletons, and error recovery.", "Intermediate", 83, 0.90),
                ("Responsive Layout & Design Tokens", "Implement mobile-first grids and consistent Tailwind utility systems.", "Intermediate", 82, 0.89),
                ("Web Performance & Bundle Optimization", "Minimize unnecessary re-renders, code-split routes, and optimize assets.", "Intermediate", 79, 0.85),
                ("Accessible Semantic HTML & ARIA", "Ensure keyboard navigation, contrast compliance, and screen-reader labels.", "Intermediate", 81, 0.88),
            ],
        },
        {
            "category": "Database Systems & Storage Internals",
            "subcategory": "Relational Modeling & Transactions",
            "skill_slugs": ["database-design", "sql"],
            "topics": [
                ("Third Normal Form & Schema Evolution", "Model normalized entity relationships with zero-downtime migration scripts.", "Advanced", 86, 0.94),
                ("ACID Transactions & Isolation Levels", "Prevent dirty reads, lost updates, and write skew with appropriate locking.", "Advanced", 83, 0.90),
                ("B-Tree, GIN & Composite Indexing", "Design selective indexes aligned with filter predicates and sort orders.", "Advanced", 84, 0.91),
                ("Row-Level Security & Least Privilege", "Enforce tenant/user isolation directly inside PostgreSQL access policies.", "Advanced", 82, 0.89),
                ("Connection Pooling & N+1 Prevention", "Eliminate chatty ORM query loops using eager loading and pooled sessions.", "Intermediate", 81, 0.88),
            ],
        },
        {
            "category": "Operating Systems, Networks & System Design",
            "subcategory": "Distributed Reliability & Fundamentals",
            "skill_slugs": ["operating-systems", "computer-networks", "system-design"],
            "topics": [
                ("Process Scheduling, Threads & Memory", "Understand virtual memory paging, context switching, and thread synchronization.", "Intermediate", 80, 0.87),
                ("HTTP, TLS, DNS & TCP/IP Handshakes", "Trace request lifecycles across DNS resolution, TLS negotiation, and proxies.", "Intermediate", 82, 0.90),
                ("Caching Strategies & Eviction Policies", "Design read-through/write-behind caches with TTL and invalidation safety.", "Advanced", 83, 0.90),
                ("Rate Limiting & Circuit Breakers", "Protect downstream APIs from cascading failures under traffic spikes.", "Advanced", 81, 0.88),
                ("Horizontal Scaling & Load Balancing", "Partition stateless services and replicate read workloads across regions.", "Advanced", 82, 0.89),
                ("Structured Logging & Observability", "Emit correlation IDs, latency histograms, and actionable error traces.", "Intermediate", 80, 0.87),
            ],
        },
    ],
    "cloud-security-professional": [
        {
            "category": "Cloud Infrastructure & DevOps",
            "subcategory": "Containers, CI/CD & IaC",
            "skill_slugs": ["cloud-platforms", "docker-containers", "cicd-devops"],
            "topics": [
                ("Multi-Stage Containerization", "Author minimal, non-root Docker images with deterministic dependency pinning.", "Advanced", 85, 0.93),
                ("Automated CI/CD Quality Gates", "Run linting, unit tests, and build verification automatically on every commit.", "Advanced", 86, 0.94),
                ("Infrastructure as Code (IaC)", "Provision reproducible VPC, compute, and managed database resources declaratively.", "Advanced", 82, 0.89),
                ("Cloud IAM & Secret Management", "Configure least-privilege service roles and vault-backed environment secrets.", "Advanced", 86, 0.94),
                ("Serverless & Managed Platform Deployment", "Deploy autoscaling APIs and static frontends with zero-downtime rollbacks.", "Intermediate", 81, 0.88),
                ("Cost Optimization & Resource Tagging", "Right-size compute instances, storage tiers, and idle test environments.", "Intermediate", 77, 0.83),
            ],
        },
        {
            "category": "Cybersecurity & Application Defense",
            "subcategory": "Threat Modeling, Crypto & Hardening",
            "skill_slugs": ["cybersecurity", "network-security", "cryptography"],
            "topics": [
                ("OWASP Top 10 Mitigation", "Prevent SQL injection, XSS, CSRF, and broken object-level authorization.", "Advanced", 89, 0.96),
                ("STRIDE Threat Modeling", "Identify spoofing, tampering, and elevation-of-privilege vectors during design.", "Advanced", 84, 0.91),
                ("Applied Symmetric & Asymmetric Crypto", "Use TLS, AES-GCM, Ed25519/RSA, and Argon2/bcrypt password hashing correctly.", "Advanced", 85, 0.92),
                ("Network Segmentation & Zero Trust", "Enforce firewall rules, private subnets, and mutual service authentication.", "Advanced", 83, 0.90),
                ("Vulnerability Scanning & Dependency Audits", "Detect CVEs in container images and open-source packages before release.", "Intermediate", 82, 0.89),
                ("Incident Triage & Forensic Logging", "Preserve tamper-evident audit trails and execute containment playbooks.", "Intermediate", 80, 0.87),
            ],
        },
        {
            "category": "UI/UX Design & Human-Centered Product",
            "subcategory": "Prototyping, Research & Design Systems",
            "skill_slugs": ["ui-ux-design", "user-research"],
            "topics": [
                ("Reusable Design Token Systems", "Maintain consistent color, spacing, radius, and typography hierarchies.", "Advanced", 85, 0.92),
                ("Task-Flow Wireframing & Prototyping", "Map end-to-end user journeys reducing cognitive friction and click depth.", "Intermediate", 83, 0.90),
                ("Usability Testing & Synthesis", "Conduct structured task interviews and convert observations into UI fixes.", "Intermediate", 82, 0.89),
                ("Information Architecture & Navigation", "Organize complex multi-module SaaS workflows into intuitive navigation tiers.", "Advanced", 84, 0.91),
                ("Empty, Loading & Error State Craft", "Design helpful fallback states that guide users toward their next action.", "Intermediate", 80, 0.87),
            ],
        },
        {
            "category": "Product Strategy & Business Analysis",
            "subcategory": "Prioritization, Metrics & Stakeholder Alignment",
            "skill_slugs": ["product-strategy", "business-intelligence", "agile-collaboration"],
            "topics": [
                ("Outcome-Driven Roadmapping", "Prioritize engineering initiatives using RICE/impact-effort scoring.", "Intermediate", 82, 0.90),
                ("User Story & Acceptance Criteria Writing", "Translate ambiguous business problems into testable engineering specs.", "Intermediate", 83, 0.91),
                ("Funnel & Retention Cohort Analysis", "Diagnose onboarding drop-offs and feature adoption with product telemetry.", "Intermediate", 81, 0.89),
                ("Cross-Functional Trade-Off Communication", "Balance technical debt, delivery speed, and user value with stakeholders.", "Intermediate", 82, 0.90),
                ("Agile Sprint & Retrospective Execution", "Run iterative delivery cadences with clear definitions of done.", "Foundational", 79, 0.86),
                ("Technical Documentation & Architecture RFCs", "Author concise decision records explaining system trade-offs and risks.", "Intermediate", 81, 0.88),
            ],
        },
        {
            "category": "Professional Engineering Excellence",
            "subcategory": "Code Review, Ethics & Continuous Learning",
            "skill_slugs": ["agile-collaboration", "system-design"],
            "topics": [
                ("Constructive Code Review & Mentoring", "Evaluate diffs for correctness, edge cases, maintainability, and test coverage.", "Intermediate", 82, 0.90),
                ("Git Branching & Release Hygiene", "Maintain atomic commits, clean PR descriptions, and conflict-free rebases.", "Foundational", 80, 0.88),
                ("Data Privacy & Responsible AI Ethics", "Minimize PII collection and communicate algorithmic limitations transparently.", "Intermediate", 83, 0.91),
                ("Root-Cause Postmortem Analysis", "Conduct blameless incident reviews producing preventive engineering actions.", "Intermediate", 80, 0.87),
                ("Technical Presentation & Storytelling", "Present system architecture and benchmark progress clearly to technical and non-technical peers.", "Foundational", 79, 0.85),
                ("Self-Directed Skill Gap Planning", "Translate diagnostic feedback into measurable weekly practice milestones.", "Foundational", 78, 0.84),
            ],
        },
    ],
}

# 4 standardized facets per topic across 117 base topics -> 468 deterministic industry benchmark competencies!
_FACETS = [
    ("Foundations & Concepts", "Explain core principles, constraints, and failure modes for {topic}.", -4, -0.02, "Foundational"),
    ("Hands-On Implementation", "Apply {topic} in production-quality workflows: {detail}", 0, 0.00, "Intermediate"),
    ("Diagnostics & Optimization", "Debug edge cases, bottlenecks, and quality issues when implementing {topic}.", 3, 0.01, "Advanced"),
    ("Architecture & Trade-Offs", "Evaluate tool choices, scalability limits, and maintainability trade-offs in {topic}.", 5, 0.02, "Advanced"),
]


def build_competency_catalog() -> List[CompetencyEntry]:
    """Build 468 deterministic industry competencies across the 4 core domains."""
    catalog: List[CompetencyEntry] = []
    domain_prefixes = {
        "data-analytics": "DA",
        "ai-ml": "AI",
        "software-engineering": "SE",
        "cloud-security-professional": "CP",
    }

    for domain_slug, blocks in _DOMAIN_BLOCKS.items():
        prefix = domain_prefixes[domain_slug]
        counter = 1
        for block in blocks:
            for topic_name, detail, base_level, base_score, base_rel, in block["topics"]:
                for facet_name, desc_tpl, score_delta, rel_delta, facet_level in _FACETS:
                    code = f"{prefix}-{counter:03d}"
                    counter += 1
                    score = max(55, min(98, base_score + score_delta))
                    relevance = round(max(0.65, min(0.99, base_rel + rel_delta)), 2)
                    level = facet_level if base_level != "Foundational" or facet_level == "Foundational" else "Intermediate"
                    catalog.append(
                        {
                            "code": code,
                            "domain_slug": domain_slug,
                            "name": f"{topic_name}: {facet_name}",
                            "description": desc_tpl.format(topic=topic_name, detail=detail),
                            "category": block["category"],
                            "subcategory": block["subcategory"],
                            "required_proficiency_level": level,
                            "benchmark_score": score,
                            "industry_relevance": relevance,
                            "skill_slugs": list(block["skill_slugs"]),
                        }
                    )
    return catalog
