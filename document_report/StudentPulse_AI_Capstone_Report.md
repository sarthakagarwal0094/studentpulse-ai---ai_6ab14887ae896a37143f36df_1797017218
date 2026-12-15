# STUDENTPULSE AI — KIET Vibe Coding Capstone Project Report

**KIET University | AI Fundamentals & Python Programming**  
**Team Name:** **UnGoogle** | **Team Member Names:** *(Left Empty)*  
**Tagline:** *Bridge the Gap Between Your Curriculum and Your Career.*  
**Structure:** Approved Work Breakdown Structure (WBS) | **M1 – M6 | Implementation, Testing & Code Evidence**

---

## Report Basis and Evidence Convention

This report consolidates the inspected **StudentPulse AI** workspace (`README.md`, `frontend/`, `backend/`, `supabase/migrations/`), live local execution (`http://127.0.0.1:5173` and `http://127.0.0.1:8000`), and observed automated test outputs under the exact milestone names, task names, and task IDs of the KIET Vibe Coding Capstone Project WBS.

> **Evidence discipline:** Source files, SQL migrations, and isolated test suites prove what is implemented and verified in code. Items not present in the workspace—such as primary user research logs, competitor benchmark studies, team sprint ownership/dates, `.git` commit history, public cloud deployment URLs, and a presentation deck (PPTX)—are explicitly marked as **Not supplied in workspace** rather than fabricated.

## Milestone Navigation

- **M1:** Problem Discovery, Requirements & Agile Planning
- **M2:** Solution Design, UI/UX & Technical Architecture
- **M3:** Vibe Coding & AI-Assisted Application Development
- **M4:** Application Integration & Feature Enhancement
- **M5:** Application Testing, Validation & Optimization
- **M6:** Deployment, Documentation & Final Demonstration

---

## Executive Summary

**StudentPulse AI** is an AI-powered student success, industry skill benchmarking, and career-readiness platform designed to bridge the gap between university coursework and industry job requirements. The implemented application integrates:

- **Frontend:** React 18.3.1, Vite (`^6.1.0`, v6.4.6 built), Tailwind CSS 4.0.9, React Router 7.1.5, Recharts 2.15.1, Lucide React 0.475.0, and `@supabase/supabase-js` 2.49.1 across 14 routed screens (including 12 authenticated sidebar modules).
- **Backend:** Python FastAPI (`>=0.115.0`, Python 3.15.0), Pydantic 2, SQLAlchemy 2, PyJWT, and HTTPX exposing **45 OpenAPI paths across 9 modular routers**.
- **Database & Security:** Supabase PostgreSQL (`32` ORM tables across migrations `001`–`003`), Supabase Auth JWT verification (`HS256` / `JWKS` / `/auth/v1/user`), and PostgreSQL Row Level Security (RLS) policies.
- **Deterministic Engines + Selective AI:** Six deterministic Python modules (`scoring.py`, `gap_analysis.py`, `curriculum_mapping.py`, `roadmap_engine.py`, `academic_marks.py`, `project_evaluator.py`) paired with `GeminiAdvisorService` using **Groq (`openai/gpt-oss-120b`)** primary, **Groq Whisper (`whisper-large-v3-turbo` / `whisper-large-v3`)** STT, **Google Gemini (`gemini-2.5-flash`)** fallback, **GitHub REST API** repository inspection, PostgreSQL response caching (`ai_explanation_cache`), and deterministic text fallbacks.
- **Verified Automated Execution:** Running `pytest tests -v` in `backend/` passed **23/23 tests in 7.67s** (isolated SQLite test DB + mocked external AI/GitHub network calls); `npm test` passed **3/3 frontend tests in 83.09ms**; `npm run build` compiled cleanly in **3.33s**.

---

## Project Details

| Field | Project Information (Verified from Workspace) |
| :--- | :--- |
| **Team Name** | UnGoogle |
| **Team Member Names** |  |
| **Project title** | StudentPulse AI — Bridge the Gap Between Your Curriculum and Your Career |
| **Institution / course** | KIET University \| AI Fundamentals & Python Programming |
| **Assessment context** | MSE-2 Prototype Development Stage / Vibe Coding Capstone |
| **Frontend** | React 18.3.1 + Vite (`^6.1.0`) + Tailwind CSS 4.0.9 + Recharts 2.15.1 \| local dev: `http://127.0.0.1:5173` |
| **Backend** | Python FastAPI (`>=0.115.0`) + Pydantic 2 + SQLAlchemy 2 \| local dev: `http://127.0.0.1:8000` |
| **API documentation URL** | `http://127.0.0.1:8000/api/docs` (Swagger UI, OAS 3.1; JSON schema: `/api/openapi.json`) |
| **Database** | Supabase PostgreSQL (`psycopg >=3.2.0`, 32 ORM tables, RLS policies); isolated SQLite for `pytest` |
| **AI & speech integration** | Groq (`openai/gpt-oss-120b`), Groq Whisper (`whisper-large-v3-turbo` -> `whisper-large-v3`), Gemini fallback (`gemini-2.5-flash`), DB cache & deterministic fallbacks |
| **Seeded reference scale** | 6 institutions, 7 academic programs, 8 semesters, 7 career categories, 15 job roles, 31 skills, 4 core domains, 464 competencies, 13 canonical subjects, 32 learning resources, 93 questions |
| **GitHub Repo Link** | Not supplied in workspace (no `.git` directory present; attach Public Repo URL before submission) |

## As-Built Application Overview

Both local services were verified live in this session (`http://127.0.0.1:5173` and `http://127.0.0.1:8000/api/docs`). The React frontend attaches Supabase Bearer JWTs via [client.js](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/frontend/src/api/client.js), FastAPI verifies authentication via [security.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/core/security.py), deterministic Python modules perform scoring/gap/alignment/marks/project computations, selective AI calls remain strictly server-side in [gemini_service.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/integrations/gemini_service.py), and PostgreSQL enforces student-level Row Level Security.

---

## M1 | Problem Discovery, Requirements & Agile Planning

### 1.1 Identify Real-World Problem and Define Problem Statement
College students take structured semester coursework (such as DBMS, Java, Mathematics, and Operating Systems) without clear visibility into how their subjects translate to industry job roles. Standard marksheets fail to distinguish theoretical course enrollment from verified skill mastery, highlight skills missing from the syllabus, track internal exam trends (`MSE1` -> `MSE2` -> `ESE`), or evaluate spoken interview skills and GitHub portfolios. StudentPulse AI bridges this curriculum-to-industry reality gap for university and college students.

### 1.2 Conduct User Research and Requirement Analysis
**Evidence / status:** *Not supplied in workspace.* No primary survey datasets, interview transcripts, dates, or consent logs exist in the repository. A recommended 4-question validation instrument aligned with StudentPulse AI workflows is provided for primary research completion:
1. Which semester subjects directly build skills for your target role, and which required skills are absent from your syllabus?
2. Have you passed a core subject yet felt unprepared for technical interviews or applied assessments?
3. How do you currently monitor progression or decline across `MSE1`, `MSE2`, and `ESE` exams?
4. Which career-readiness tools help most: diagnostic MCQs, voice mock interviews, or GitHub project reviews?

### 1.3 Define Functional Requirements, Features and Project Scope

| Category | Module / Router | Implemented Description & Constraints |
| :--- | :--- | :--- |
| **Auth & Onboarding** | `auth.py`, `profile.py` | Supabase Email/Google OAuth, JWT identity resolution, 4-step onboarding with courses and target job role. |
| **Career & Benchmarks** | `careers.py` | 7 career categories, 15 job roles, 31 skills, 4 core domains, 464 competencies with paginated search. |
| **Curriculum Alignment** | `courses.py`, `curriculum_mapping.py` | Course CRUD and deterministic alias/Jaccard mapping across 13 canonical subjects; separates coverage from mastery. |
| **Diagnostic Assessments** | `assessments.py`, `scoring.py` | Balanced 5–30 question quizzes from 93 seeded questions + optional AI question, difficulty-weighted scoring & retake delta. |
| **Skill Gap & Roadmaps** | `intelligence.py`, `gap_analysis.py`, `roadmap_engine.py` | Threshold classification (`Strong <= 15`, `Developing 16–35`, `Needs Improvement > 35`), 4-horizon roadmap tasks, Recharts analytics. |
| **Practice Extensions** | `interviews.py`, `academic_marks.py`, `projects.py` | Groq Whisper voice mock interviews, custom `MSE1/MSE2/ESE` marks evaluation, public GitHub repository evaluator. |
| **Security & Validation** | `security.py`, `schemas.py`, `002_rls_policies.sql` | Pydantic v2 validation, server-side key isolation, 404 ownership isolation, PostgreSQL RLS, and deterministic fallbacks. |

### 1.4 Create User Stories, Epics and Project Milestones
Seven evidence-derived epics govern the platform: (1) Account & Academic Onboarding, (2) Career & Competency Exploration, (3) Curriculum-to-Career Mapping, (4) Diagnostic Skill Assessments, (5) Skill Gap & Roadmap Tracking, (6) Voice Mock Interviews, and (7) Exam Marks & GitHub Project Evaluation.  
*Evidence / status:* Reconstructed from implemented code; no exported backlog or story-point register was supplied.

### 1.5 Prepare Sprint Plan, Task Allocation and Agile Progress Tracking
**Evidence / status:** **Team Name:** `UnGoogle` | **Team Member Names, Roll Numbers, Sprint Dates & Stand-up Logs:** Left empty / not supplied in workspace.

| Sprint Phase | Milestone & Scope | Assigned Team Member | Status in Workspace |
| :--- | :--- | :--- | :--- |
| **Sprint 1 – Discovery** | M1: Problem framing, scope, epics, and WBS. | | Scope realized in code; primary research & sprint board not supplied. |
| **Sprint 2 – Design** | M2: Architecture, UI tokens, and DB schema. | | Realized in `supabase/migrations/001`–`003` & `styles/index.css`. |
| **Sprint 3 – Core Build** | M3: React SPA, FastAPI core, and seeds. | | Realized across 14 pages, 6 algorithms, and 464-competency seeds. |
| **Sprint 4 – Integration** | M4: JWT auth, Groq/Whisper/Gemini, GitHub, marks. | | Realized across 45 OpenAPI paths and DB-cached AI service. |
| **Sprint 5 – Testing & Delivery** | M5–M6: Automated testing, docs, and demo. | | 23 pytest + 3 Node tests pass; public cloud hosting & PPTX pending. |

---

## M2 | Solution Design, UI/UX & Technical Architecture

### 2.1 Brainstorm and Finalize Proposed Application Solution
StudentPulse AI combines deterministic Python scoring and evaluation engines with selective LLM enrichment (Groq primary, Gemini fallback, Whisper STT) so numerical scores remain reproducible while feedback remains personalized.

```mermaid
flowchart LR
    U[Student / Learner] --> UI[1. React 18 SPA + Vite + Recharts]
    UI -->|Bearer JWT + REST| API[2. FastAPI REST Services - 9 Routers]
    API --> ENG[3. Deterministic Python Engines]
    API <--> DB[(6. Supabase PostgreSQL - 32 Tables + RLS)]
    ENG --> AI[4. Groq / Whisper / Gemini / GitHub API]
    ENG --> OUT[5. Readiness, Gaps, Roadmaps, Interview & Marks Scores]
    OUT --> U
```

### 2.2 Design User Journey and Application Workflow

```mermaid
flowchart TD
    A[1. Sign Up / Log In via Supabase Auth] --> B[2. 4-Step Academic Onboarding]
    B --> C[3. Curriculum-to-Career Mapping]
    C --> D[4. Diagnostic Skill Assessment]
    D --> E[5. Deterministic Scoring & Gap Engine]
    E --> F[6. Multi-Horizon Learning Roadmap]
    F --> G[7. Retake & Score Delta Tracking]
    G --> H[8. Longitudinal Readiness Analytics]
    C -.-> I[A. Voice Mock Interview - Whisper]
    D -.-> J[B. College Exam Marks - MSE1/MSE2/ESE]
    E -.-> K[C. GitHub Project Judge]
    K -.-> H
```

### 2.3 Create UI/UX Wireframes and Application Prototype
The frontend defines a 4-color light blue/slate academic theme in [index.css](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/frontend/src/styles/index.css) and a 12-module navigation shell in [DashboardLayout.jsx](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/frontend/src/layouts/DashboardLayout.jsx). Live local captures at `http://127.0.0.1:5173` verified the Landing Page (`/`, showing hero preview, Features, How It Works, and note of minor copy difference: "450+" in hero vs "460+" in CTA vs 464 seeded competencies), Registration Page (`/register`), and Login Page (`/login`). *Evidence / status:* No separate Figma wireframe file was supplied; protected dashboard screens require active Supabase authentication and are documented from component code.

### 2.4 Define Application Architecture and Technology Stack

```mermaid
flowchart TD
    B[Browser UI: React 18.3.1 + Vite 6.4.6 + Tailwind v4 - Port 5173] --> C[Typed API Client: fetch + Bearer JWT]
    C --> F[FastAPI Backend + CORS + JWT Verification - Port 8000]
    F --> R[9 API Routers - 45 OpenAPI Paths]
    R --> S[6 Deterministic Python Algorithms + Intelligence Service]
    S --> DB[(Supabase PostgreSQL + RLS + AI Cache)]
    S --> AI[Groq gpt-oss-120b / Whisper v3-turbo / Gemini 2.5 Flash]
    S --> GH[GitHub REST API Inspector]
```

### 2.5 Design Database Schema, Data Models and API Requirements
The SQLAlchemy model layer ([entities.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/models/entities.py)) defines **32 tables** matching [001_initial_schema.sql](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/supabase/migrations/001_initial_schema.sql), [002_rls_policies.sql](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/supabase/migrations/002_rls_policies.sql), and [003_interview_marks_projects.sql](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/supabase/migrations/003_interview_marks_projects.sql):
- **Reference Catalogs (15):** `institutions`, `academic_programs`, `semesters`, `career_categories`, `job_roles`, `skills`, `job_role_skills`, `competency_domains`, `competencies`, `competency_skills`, `industry_benchmarks`, `academic_subjects`, `course_topics`, `course_skill_mappings`, `learning_resources`.
- **Student Identity, Courses & Marks (4):** `profiles`, `student_courses`, `college_exam_formats`, `student_subject_marks`.
- **Assessments & Intelligence (8):** `assessment_templates`, `assessment_questions`, `assessment_options`, `student_assessments`, `assessment_responses`, `student_skill_scores`, `skill_gap_analyses`, `ai_explanation_cache`.
- **Roadmaps, Interviews & Projects (5):** `learning_roadmaps`, `roadmap_tasks`, `mock_interviews`, `mock_interview_turns`, `student_project_evaluations`.

**OpenAPI 3.1 Route Index (45 Paths Verified from `app.openapi()`):**

| HTTP Methods | Endpoint Path |
| :--- | :--- |
| `PUT` | `/api/academic-marks/courses/{course_id}` |
| `DELETE` | `/api/academic-marks/courses/{course_id}/{component_code}` |
| `GET, POST` | `/api/academic-marks/formats` |
| `DELETE` | `/api/academic-marks/formats/{format_id}` |
| `POST` | `/api/academic-marks/formats/{format_id}/activate` |
| `GET` | `/api/academic-marks/summary` |
| `GET` | `/api/analytics/dashboard` |
| `GET` | `/api/analytics/skill-progress` |
| `GET` | `/api/assessments/history` |
| `POST` | `/api/assessments/start` |
| `GET` | `/api/assessments/{assessment_id}` |
| `GET` | `/api/assessments/{assessment_id}/result` |
| `POST` | `/api/assessments/{assessment_id}/submit` |
| `GET` | `/api/auth/me` |
| `GET` | `/api/auth/status` |
| `GET` | `/api/careers/categories` |
| `GET` | `/api/competencies` |
| `GET` | `/api/competencies/benchmarks` |
| `GET` | `/api/competencies/domains` |
| `GET, POST` | `/api/courses` |
| `GET` | `/api/courses/catalog` |
| `DELETE, PATCH` | `/api/courses/{course_id}` |
| `GET` | `/api/curriculum-mapping` |
| `GET` | `/api/health` |
| `GET` | `/api/interviews/history` |
| `POST` | `/api/interviews/start` |
| `GET` | `/api/interviews/{interview_id}` |
| `POST` | `/api/interviews/{interview_id}/complete` |
| `POST` | `/api/interviews/{interview_id}/turns/{turn_id}/answer-audio` |
| `POST` | `/api/interviews/{interview_id}/turns/{turn_id}/evaluate` |
| `POST` | `/api/interviews/{interview_id}/turns/{turn_id}/transcribe` |
| `GET` | `/api/job-roles` |
| `GET` | `/api/job-roles/{role_id}` |
| `GET, PATCH` | `/api/profile` |
| `POST` | `/api/profile/onboarding` |
| `GET` | `/api/projects` |
| `POST` | `/api/projects/evaluate` |
| `DELETE, GET` | `/api/projects/{evaluation_id}` |
| `GET` | `/api/reference/academic-options` |
| `GET` | `/api/roadmap` |
| `PATCH` | `/api/roadmap/tasks/{task_id}` |
| `GET` | `/api/skill-analysis` |
| `GET` | `/api/skill-analysis/history` |
| `GET` | `/api/skills` |
| `GET` | `/api/skills/{skill_id}` |

---

## M3 | Vibe Coding & AI-Assisted Application Development

### 3.1 Set Up Development Environment and AI Coding Tools
Dependency manifests: [requirements.txt](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/requirements.txt) and [package.json](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/frontend/package.json). Environment templates are provided in [.env.example](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/.env.example) and excluded from version control via [.gitignore](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/.gitignore).

### 3.2 Generate Initial Application Structure Using AI Prompts
The repository separates frontend presentation (`frontend/src/`) from FastAPI routers, deterministic algorithms, integrations, ORM models, schemas, seeds, and tests (`backend/app/`, `backend/tests/`). See [App.jsx](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/frontend/src/App.jsx). *Evidence / status:* Original prompt transcripts were not supplied in the workspace.

### 3.3 Develop Frontend Components and User Interface
Core layout and overview screens are implemented in [DashboardLayout.jsx](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/frontend/src/layouts/DashboardLayout.jsx) and [DashboardPage.jsx](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/frontend/src/pages/DashboardPage.jsx), paired with specialized pages for Career Explorer, Assessments, Mock Interviews, Skill Analysis, Curriculum Alignment, Exam Marks, Project Review, Roadmap, Analytics, and Profile/Settings.

### 3.4 Implement Core Application Features and Functionalities
Key routers include [assessments.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/api/assessments.py), [interviews.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/api/interviews.py), [academic_marks.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/api/academic_marks.py), and [projects.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/api/projects.py).

### 3.5 Develop Backend Logic, Database Connectivity and Data Persistence
Database session lifecycle and PostgreSQL credential encoding are handled in [database.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/core/database.py), with all 32 SQLAlchemy 2.0 ORM models defined in [entities.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/models/entities.py).

---

## M4 | Application Integration & Feature Enhancement

### 4.1 Integrate Frontend, Backend and Application Components
[client.js](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/frontend/src/api/client.js) injects Supabase Bearer tokens and supports multipart audio uploads, while [security.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/core/security.py) verifies HS256, JWKS, or Supabase Auth API tokens and resolves the student's `Profile`.

### 4.2 Implement APIs and External Service Integrations
[gemini_service.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/integrations/gemini_service.py) orchestrates Groq (`openai/gpt-oss-120b`), Groq Whisper STT (`whisper-large-v3-turbo` -> `whisper-large-v3`), Gemini fallback (`gemini-2.5-flash`), SHA-256 PostgreSQL caching, and deterministic fallbacks. [github_service.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/integrations/github_service.py) inspects public GitHub repositories via REST API. Swagger UI was verified live at `http://127.0.0.1:8000/api/docs`.

### 4.3 Develop Remaining Functional Features and Application Workflows
[intelligence.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/api/intelligence.py) coordinates skill gap snapshots, curriculum alignment, auto-synced multi-horizon roadmaps, dashboard KPIs, and longitudinal skill progression series.

### 4.4 Optimize Code Structure, Reusability and Algorithm Efficiency
Six isolated algorithm modules ([scoring.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/algorithms/scoring.py), [gap_analysis.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/algorithms/gap_analysis.py), [curriculum_mapping.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/algorithms/curriculum_mapping.py), [roadmap_engine.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/algorithms/roadmap_engine.py), [academic_marks.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/algorithms/academic_marks.py), [project_evaluator.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/algorithms/project_evaluator.py)) separate deterministic logic from HTTP and LLM layers, reinforced by PostgreSQL AI caching. *Evidence / status:* No latency benchmark suite was supplied.

### 4.5 Implement Input Validation, Exception Handling and Code Refinement
[schemas.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/app/schemas/schemas.py) enforces Pydantic v2 bounds (e.g., exam format weights summing to 100%, unique question submissions), while routers enforce 401/404/409/400 guards, audio file size/extension validation (25 MB limit), and strict `github.com` SSRF filtering.

---

## M5 | Application Testing, Validation & Optimization

### 5.1 Prepare Test Plan and Test Cases
Automated tests span `backend/tests/` (23 pytest cases across 5 files using an isolated SQLite DB in [conftest.py](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/backend/tests/conftest.py)) and `frontend/tests/` (3 Node test cases in [formatters.test.mjs](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/frontend/tests/formatters.test.mjs)).

| ID | Scenario | Source Module | Observed Status |
| :--- | :--- | :--- | :--- |
| TC-01 | Difficulty-weighted assessment scoring & proficiency tiers | `test_algorithms.py` | **PASSED** |
| TC-02 | Skill gap clamping, capped attainment & thresholds | `test_algorithms.py` | **PASSED** |
| TC-03 | Curriculum coverage vs. verified mastery separation | `test_algorithms.py` | **PASSED** |
| TC-04 | Multi-horizon roadmap priority ordering | `test_algorithms.py` | **PASSED** |
| TC-05 | Auth rejection (401), catalog APIs & full student journey + isolation | `test_api_integration.py` | **PASSED** |
| TC-06 | College exam format (`MSE1/MSE2/ESE`) & marks lifecycle | `test_phase2_algorithms.py`, `test_phase2_integration.py` | **PASSED** |
| TC-07 | Voice mock interview & Whisper STT fallback pipeline (mocked) | `test_phase2_algorithms.py`, `test_phase2_integration.py` | **PASSED** |
| TC-08 | GitHub URL SSRF guard & repository evaluation lifecycle (mocked) | `test_phase2_algorithms.py`, `test_phase2_integration.py` | **PASSED** |
| TC-09 | Seed idempotency (464 competencies), DB URL encoding, JWT & AI cache | `test_seed_and_security.py` | **PASSED** |
| TC-10 | Frontend percentage, date & email validation utilities | `formatters.test.mjs` | **PASSED** |

### 5.2 Perform Functional, Integration and End-to-End Testing
Observed execution outputs run in this session:
- **Backend (`backend/.venv/Scripts/python.exe -m pytest tests -v`):** **23 passed in 7.67s** (Python 3.15.0, pytest 9.2.0; isolated SQLite DB with mocked/stubbed external AI & GitHub clients).
- **Frontend (`npm test`):** **3 passed, 0 failed** (`83.09ms`).
- **Production Bundle (`npm run build`):** **vite v6.4.6 built in 3.33s** (`dist/index.html` 0.79 kB, CSS 33.26 kB, JS 1,083.24 kB).

### 5.3 Identify, Track and Resolve Application Bugs
Negative and boundary tests enforce 401 unauthorized blocking, 404 cross-student isolation across assessments/courses/roadmaps/interviews/marks/projects, 409 duplicate submission/enrollment conflicts, and 400/422 payload validation. *Evidence / status:* No separate defect register or issue tracker export was supplied.

### 5.4 Evaluate Application Performance, Reliability and User Experience
Live local runtime check of `GET http://127.0.0.1:8000/api/health` returned HTTP 200:
```json
{"status":"ok","database_connected":true,"database_error":null,"supabase_configured":true,"groq_configured":true,"groq_model":"openai/gpt-oss-120b","whisper_model":"whisper-large-v3-turbo","gemini_configured":true,"gemini_model":"gemini-2.5-flash"}
```
Vite emitted a chunk-size advisory for the 1,083.24 kB JS bundle (`> 500 kB`), highlighting dynamic code-splitting as a clear optimization target. No load benchmarks or UX study metrics were supplied.

### 5.5 Prepare Testing Report and Maintain Version Control Evidence
[.gitignore](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/.gitignore) and all automated test modules are present; however, no `.git` repository directory, commit hashes, or CI logs exist in the workspace.

---

## M6 | Deployment, Documentation & Final Demonstration

### 6.1 Finalize Application and Organize GitHub Repository
The repository is structured cleanly across `frontend/`, `backend/`, `supabase/migrations/`, [README.md](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/README.md), [.env.example](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/.env.example), and [.gitignore](file:///c:/Users/ununs/Desktop/StudentPusleAI/StudentPusleAI/.gitignore). Keep `.env` files out of git and supply the public GitHub URL prior to submission.

### 6.2 Deploy and Host the Working Application
The application runs locally at `http://127.0.0.1:5173` and `http://127.0.0.1:8000` connected to live Supabase PostgreSQL. Public cloud hosting (e.g., Render/Railway + Vercel/Netlify) is **not evidenced in the workspace**; deploying publicly requires applying migrations `001`–`003`, seeding data (`python -m app.seeds.seed_data`), configuring server-side env secrets, setting production `CORS_ORIGINS` and Supabase Auth redirect URLs, and serving over HTTPS.

### 6.3 Prepare Final Project Report and Presentation (PPT)
This consolidated report covers M1–M6 with verified code, diagrams, screenshots, and observed test evidence. No PowerPoint deck (`.pptx`) exists in the workspace.

### 6.4 Demonstrate Working Prototype and Prepare for Technical Viva
Reproducible live demo path: `/api/health` & `/api/docs` -> Landing (`/`) & Auth (`/register`, `/login`) -> 4-step Onboarding (`/onboarding`) -> Curriculum Alignment (`/curriculum`) -> Diagnostic Assessment (`/assessment`) -> Skill Gap Analysis (`/skill-analysis`) -> Voice Mock Interview (`/mock-interview`) -> College Exam Marks (`/exam-marks`) -> GitHub Project Judge (`/projects`) -> Learning Roadmap (`/roadmap`) -> Readiness Analytics (`/analytics`).

---

## Project Outcome and Evidence Gaps

The StudentPulse AI workspace provides a verified full-stack prototype with 32 database tables, 45 OpenAPI paths, 6 deterministic Python engines, Groq/Whisper/Gemini/GitHub integrations, and 26 passing automated tests. The following items are **not supplied in the workspace** and should be attached if required for final assessment:
- Primary user research logs (participant count, dates, questionnaires, anonymized results).
- Competitor benchmarking matrix with verified feature comparisons.
- Sprint schedule, team member names/roll numbers, faculty guide details, and sprint retrospectives.
- External bug/defect log export.
- Load-testing metrics and user-experience evaluation scores.
- Public GitHub repository URL, commit history, and CI workflow outputs.
- Public production deployment URL and hosting logs.
- Separate PRD document and presentation slide deck (`.pptx`).
