-- StudentPulse AI — Initial PostgreSQL / Supabase Schema Migration
-- Enables UUID extension and builds normalized tables for all 8 application modules.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Reference Academic & Career Entities
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.institutions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    domain TEXT,
    country TEXT DEFAULT 'Global',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academic_programs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    degree_level TEXT NOT NULL DEFAULT 'Undergraduate',
    department TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.semesters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    number INT NOT NULL UNIQUE CHECK (number BETWEEN 1 AND 12),
    label TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.career_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    icon_name TEXT NOT NULL DEFAULT 'Briefcase',
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.job_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES public.career_categories(id) ON DELETE CASCADE,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    experience_level TEXT NOT NULL DEFAULT 'Entry-Level / Graduate',
    demand_outlook TEXT NOT NULL DEFAULT 'High Demand',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (category_id, title)
);

CREATE TABLE IF NOT EXISTS public.skills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    skill_category TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.job_role_skills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_role_id UUID NOT NULL REFERENCES public.job_roles(id) ON DELETE CASCADE,
    skill_id UUID NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
    required_proficiency INT NOT NULL CHECK (required_proficiency BETWEEN 1 AND 100),
    industry_benchmark_score INT NOT NULL CHECK (industry_benchmark_score BETWEEN 1 AND 100),
    importance_weight NUMERIC(4, 2) NOT NULL DEFAULT 1.00 CHECK (importance_weight > 0),
    is_core BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (job_role_id, skill_id)
);

-- ---------------------------------------------------------------------------
-- 2. Industry Benchmarking (4 Core Domains, 450+ Competencies)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.competency_domains (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    display_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.competencies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain_id UUID NOT NULL REFERENCES public.competency_domains(id) ON DELETE CASCADE,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    subcategory TEXT NOT NULL,
    required_proficiency_level TEXT NOT NULL,
    benchmark_score INT NOT NULL CHECK (benchmark_score BETWEEN 1 AND 100),
    industry_relevance NUMERIC(3, 2) NOT NULL DEFAULT 0.85 CHECK (industry_relevance BETWEEN 0 AND 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.competency_skills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    competency_id UUID NOT NULL REFERENCES public.competencies(id) ON DELETE CASCADE,
    skill_id UUID NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
    relevance_weight NUMERIC(3, 2) NOT NULL DEFAULT 1.00,
    UNIQUE (competency_id, skill_id)
);

CREATE TABLE IF NOT EXISTS public.industry_benchmarks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_role_id UUID NOT NULL REFERENCES public.job_roles(id) ON DELETE CASCADE,
    competency_id UUID NOT NULL REFERENCES public.competencies(id) ON DELETE CASCADE,
    skill_id UUID REFERENCES public.skills(id) ON DELETE SET NULL,
    expected_score INT NOT NULL CHECK (expected_score BETWEEN 1 AND 100),
    priority_tier TEXT NOT NULL DEFAULT 'core',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (job_role_id, competency_id)
);

-- ---------------------------------------------------------------------------
-- 3. Academic Curriculum & Course-to-Skill Mapping
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.academic_subjects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    typical_code TEXT,
    department TEXT NOT NULL DEFAULT 'Computer Science & Engineering',
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.course_topics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_subject_id UUID NOT NULL REFERENCES public.academic_subjects(id) ON DELETE CASCADE,
    topic_name TEXT NOT NULL,
    description TEXT,
    week_number INT,
    UNIQUE (academic_subject_id, topic_name)
);

CREATE TABLE IF NOT EXISTS public.course_skill_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_subject_id UUID NOT NULL REFERENCES public.academic_subjects(id) ON DELETE CASCADE,
    skill_id UUID NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
    relevance_strength NUMERIC(3, 2) NOT NULL DEFAULT 0.80 CHECK (relevance_strength BETWEEN 0.05 AND 1.00),
    coverage_depth TEXT NOT NULL DEFAULT 'moderate',
    rationale TEXT,
    UNIQUE (academic_subject_id, skill_id)
);

-- ---------------------------------------------------------------------------
-- 4. Student Profiles & Enrolled Courses
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    institution_id UUID REFERENCES public.institutions(id) ON DELETE SET NULL,
    institution_name TEXT,
    academic_program_id UUID REFERENCES public.academic_programs(id) ON DELETE SET NULL,
    program_name TEXT,
    specialization TEXT,
    current_semester INT CHECK (current_semester BETWEEN 1 AND 12),
    academic_year TEXT,
    career_category_id UUID REFERENCES public.career_categories(id) ON DELETE SET NULL,
    job_role_id UUID REFERENCES public.job_roles(id) ON DELETE SET NULL,
    onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.student_courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    academic_subject_id UUID REFERENCES public.academic_subjects(id) ON DELETE SET NULL,
    subject_name TEXT NOT NULL,
    subject_code TEXT,
    semester INT NOT NULL CHECK (semester BETWEEN 1 AND 12),
    credits NUMERIC(4, 1),
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, subject_name, semester)
);

-- ---------------------------------------------------------------------------
-- 5. Diagnostic Skill Assessments
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.assessment_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_role_id UUID NOT NULL REFERENCES public.job_roles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    duration_minutes INT NOT NULL DEFAULT 25,
    total_questions INT NOT NULL DEFAULT 15,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.assessment_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id UUID NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
    competency_id UUID REFERENCES public.competencies(id) ON DELETE SET NULL,
    domain_id UUID REFERENCES public.competency_domains(id) ON DELETE SET NULL,
    question_type TEXT NOT NULL DEFAULT 'mcq',
    difficulty TEXT NOT NULL DEFAULT 'intermediate',
    prompt TEXT NOT NULL,
    explanation TEXT NOT NULL,
    is_ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
    is_validated BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.assessment_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES public.assessment_questions(id) ON DELETE CASCADE,
    option_label TEXT NOT NULL,
    option_text TEXT NOT NULL,
    is_correct BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.student_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    job_role_id UUID NOT NULL REFERENCES public.job_roles(id) ON DELETE CASCADE,
    template_id UUID REFERENCES public.assessment_templates(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'in_progress',
    overall_score NUMERIC(5, 2),
    total_questions INT NOT NULL DEFAULT 0,
    correct_answers INT NOT NULL DEFAULT 0,
    question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    domain_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.assessment_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_id UUID NOT NULL REFERENCES public.student_assessments(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES public.assessment_questions(id) ON DELETE CASCADE,
    selected_option_id UUID REFERENCES public.assessment_options(id) ON DELETE SET NULL,
    is_correct BOOLEAN NOT NULL DEFAULT FALSE,
    time_spent_seconds INT NOT NULL DEFAULT 0,
    answered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (assessment_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.student_skill_scores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    skill_id UUID NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
    assessment_id UUID REFERENCES public.student_assessments(id) ON DELETE SET NULL,
    score NUMERIC(5, 2) NOT NULL CHECK (score BETWEEN 0 AND 100),
    proficiency_level TEXT NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 6. Skill Gap Analyses & Personalized Learning Roadmaps
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.skill_gap_analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    job_role_id UUID NOT NULL REFERENCES public.job_roles(id) ON DELETE CASCADE,
    assessment_id UUID REFERENCES public.student_assessments(id) ON DELETE SET NULL,
    career_readiness_score NUMERIC(5, 2) NOT NULL,
    curriculum_coverage_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
    strong_count INT NOT NULL DEFAULT 0,
    developing_count INT NOT NULL DEFAULT 0,
    needs_improvement_count INT NOT NULL DEFAULT 0,
    gap_details JSONB NOT NULL DEFAULT '[]'::jsonb,
    ai_summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.learning_resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id UUID NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    provider TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    url TEXT NOT NULL,
    difficulty TEXT NOT NULL DEFAULT 'beginner',
    estimated_hours INT NOT NULL DEFAULT 6,
    is_free BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.learning_roadmaps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    job_role_id UUID NOT NULL REFERENCES public.job_roles(id) ON DELETE CASCADE,
    gap_analysis_id UUID REFERENCES public.skill_gap_analyses(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    ai_overview TEXT,
    completion_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.roadmap_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    roadmap_id UUID NOT NULL REFERENCES public.learning_roadmaps(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    skill_id UUID NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
    horizon TEXT NOT NULL,
    priority TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    current_proficiency NUMERIC(5, 2) NOT NULL DEFAULT 0,
    target_proficiency NUMERIC(5, 2) NOT NULL DEFAULT 80,
    estimated_hours INT NOT NULL DEFAULT 10,
    activities JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'pending',
    progress_percentage INT NOT NULL DEFAULT 0 CHECK (progress_percentage BETWEEN 0 AND 100),
    covered_by_curriculum BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INT NOT NULL DEFAULT 0,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ai_explanation_cache (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cache_key TEXT NOT NULL UNIQUE,
    context_type TEXT NOT NULL,
    response_text TEXT NOT NULL,
    model_name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 7. Performance Indexes
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_job_roles_category ON public.job_roles(category_id);
CREATE INDEX IF NOT EXISTS idx_job_role_skills_role ON public.job_role_skills(job_role_id);
CREATE INDEX IF NOT EXISTS idx_competencies_domain ON public.competencies(domain_id);
CREATE INDEX IF NOT EXISTS idx_competency_skills_skill ON public.competency_skills(skill_id);
CREATE INDEX IF NOT EXISTS idx_industry_benchmarks_role ON public.industry_benchmarks(job_role_id);
CREATE INDEX IF NOT EXISTS idx_course_skill_mappings_subject ON public.course_skill_mappings(academic_subject_id);
CREATE INDEX IF NOT EXISTS idx_student_courses_student ON public.student_courses(student_id);
CREATE INDEX IF NOT EXISTS idx_assessment_questions_skill ON public.assessment_questions(skill_id);
CREATE INDEX IF NOT EXISTS idx_student_assessments_student ON public.student_assessments(student_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_student_skill_scores_student ON public.student_skill_scores(student_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_skill_gap_analyses_student ON public.skill_gap_analyses(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_roadmap_tasks_roadmap ON public.roadmap_tasks(roadmap_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_roadmap_tasks_student ON public.roadmap_tasks(student_id);
