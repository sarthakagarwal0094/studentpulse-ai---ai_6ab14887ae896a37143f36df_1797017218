# StudentPulse AI

**Tagline:** *Bridge the Gap Between Your Curriculum and Your Career.*

StudentPulse AI is an AI-powered student success, industry skill benchmarking, and career-readiness platform built with **React + Vite + Tailwind CSS + Recharts**, **Python FastAPI**, **Supabase (PostgreSQL, Auth, RLS)**, and **Google Gemini 2.5 Flash**.

---

## Architecture Overview

```text
StudentPusleAI/
├── frontend/                   # React 18, Vite, Tailwind CSS v4, Recharts, Lucide React
│   └── src/
│       ├── api/                # Typed fetch wrapper attaching Supabase Bearer JWT
│       ├── components/         # BrandLogo, ProtectedRoute, loading/empty/error states
│       ├── contexts/           # AuthContext (session, profile, signOut)
│       ├── hooks/              # Reusable DB-backed data hooks (useAcademicOptions)
│       ├── layouts/            # Responsive DashboardLayout with 9-module sidebar
│       ├── pages/              # Landing, Auth, Onboarding, Dashboard, Career, Assessment,
│       │                       # Skill Analysis, Curriculum, Roadmap, Analytics, Profile, Settings
│       ├── services/           # Supabase JS client
│       ├── styles/             # Strict 4-color design tokens (#DBEAFE, #F8FAFC, #EFF6FF, #FFFFFF)
│       └── utils/              # Shared validation and formatting helpers
├── backend/                    # Python FastAPI REST API
│   ├── app/
│   │   ├── algorithms/         # Deterministic Python engines (scoring, gap analysis,
│   │   │                       # curriculum matching, roadmap planner)
│   │   ├── api/                # Modular FastAPI routers (/api/auth, /profile, /courses,
│   │   │                       # /careers, /job-roles, /skills, /competencies,
│   │   │                       # /assessments, /skill-analysis, /curriculum-mapping,
│   │   │                       # /roadmap, /analytics)
│   │   ├── core/               # Settings, SQLAlchemy DB session, Supabase JWT verification
│   │   ├── integrations/       # Selective Gemini 2.5 Flash service with DB caching
│   │   ├── models/             # Normalized SQLAlchemy 2.0 ORM entities
│   │   ├── schemas/            # Pydantic v2 validation schemas
│   │   ├── seeds/              # 464 competencies across 4 domains, 15 job roles, 31 skills,
│   │   │                       # 13 canonical subjects, 93 validated diagnostic questions
│   │   └── services/           # Shared domain orchestration
│   ├── tests/                  # Pytest unit & integration tests
│   └── main.py                 # FastAPI entrypoint
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql
│       └── 002_rls_policies.sql
└── .env.example
```

---

## Prerequisites

- **Node.js** 20+ & npm
- **Python** 3.11+
- **Supabase project** (PostgreSQL + Authentication)
- **Groq API key (`openai/gpt-oss-120b`)** and **Google Gemini API key (`gemini-2.5-flash`)** (Groq runs as primary AI for assessment generation & roadmap preparation with Gemini fallback; deterministic Python fallbacks activate automatically when keys are unavailable)

---

## Setup Instructions

### 1. Configure Supabase Database & Authentication

1. Create a new project in [Supabase](https://supabase.com/).
2. Open the **SQL Editor** in your Supabase dashboard and run the migrations in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
3. In **Authentication -> Providers**, enable **Email** (and optionally **Google OAuth** with redirect URL `http://localhost:5173/auth/callback`).
4. Copy your project credentials from **Project Settings -> API** and **Database**:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_JWT_SECRET`
   - `DATABASE_URL` (PostgreSQL connection string, e.g. `postgresql+psycopg://postgres:<PASSWORD>@db.<REF>.supabase.co:5432/postgres`)

### 2. Configure Environment Variables

Create `backend/.env`:

```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
SUPABASE_JWT_SECRET=your-supabase-jwt-secret
DATABASE_URL=postgresql+psycopg://postgres:your-password@db.your-project-ref.supabase.co:5432/postgres
GROQ_API_KEY=your-groq-api-key
GROQ_MODEL=openai/gpt-oss-120b
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.5-flash
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Create `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:8000/api
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### 3. Install Dependencies & Seed Reference Data

#### Backend

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
python -m app.seeds.seed_data
```

#### Frontend

```bash
cd frontend
npm install
```

### 4. Run Locally

Start the FastAPI backend:

```bash
cd backend
.venv\Scripts\uvicorn main:app --reload --port 8000
```

Start the React Vite frontend:

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173`. Interactive API docs are available at `http://localhost:8000/api/docs`.

---

## Automated Tests

Run the backend algorithm and API integration tests:

```bash
cd backend
.venv\Scripts\python -m pytest tests -v
```

Run the frontend unit tests and build the production bundle:

```bash
cd frontend
npm test
npm run build
```


## Career Practice & Academic Evaluation Extensions

### Database Migration (`003_interview_marks_projects.sql`)
- `mock_interviews` & `mock_interview_turns`: spoken interview sessions, Whisper transcripts, audio metadata, and turn/overall rubric scores.
- `college_exam_formats` & `student_subject_marks`: student-defined college exam structures (default `MSE1` + `MSE2` + `ESE`, or custom components summing to 100%) and per-course component marks.
- `student_project_evaluations`: inspected public GitHub repository metadata, README excerpts, file extension distributions, detected stack, and role alignment scores.

### Extended Backend Routers
- `/api/interviews` (`backend/app/api/interviews.py`): Groq Whisper STT (`whisper-large-v3-turbo` with `whisper-large-v3` fallback), `openai/gpt-oss-120b` evaluation (Gemini + deterministic fallbacks), and deterministic session score aggregation.
- `/api/academic-marks` (`backend/app/api/academic_marks.py`, `backend/app/algorithms/academic_marks.py`): configurable college exam formats and deterministic subject weighted scoring, completeness, and exam trajectory (`Improving`, `Consistent`, `Declining`).
- `/api/projects` (`backend/app/api/projects.py`, `backend/app/integrations/github_service.py`, `backend/app/algorithms/project_evaluator.py`): safe `github.com` repository inspection reading `README` and recursive file extensions, deterministic scoring, and Groq/Gemini technical review.

### Extended Frontend Routes
- `/mock-interview` (`MockInterviewPage.jsx`)
- `/exam-marks` (`ExamMarksPage.jsx`)
- `/projects` (`ProjectReviewPage.jsx`)
