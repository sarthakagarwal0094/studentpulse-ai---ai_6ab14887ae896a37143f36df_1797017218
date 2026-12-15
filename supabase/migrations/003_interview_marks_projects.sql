-- StudentPulse AI — Phase 2 Migration:
-- Voice Mock Interviews (Whisper + AI Evaluator), College Exam Formats & Marks, and GitHub Project Evaluations

-- ---------------------------------------------------------------------------
-- 1. Voice Mock Interviews (Groq Whisper STT + LLM Evaluation)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.mock_interviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    job_role_id UUID NOT NULL REFERENCES public.job_roles(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'in_progress',
    total_questions INT NOT NULL DEFAULT 5,
    overall_score NUMERIC(5, 2),
    technical_score NUMERIC(5, 2),
    communication_score NUMERIC(5, 2),
    ai_summary TEXT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.mock_interview_turns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    interview_id UUID NOT NULL REFERENCES public.mock_interviews(id) ON DELETE CASCADE,
    turn_number INT NOT NULL,
    skill_id UUID REFERENCES public.skills(id) ON DELETE SET NULL,
    skill_name TEXT NOT NULL,
    difficulty TEXT NOT NULL DEFAULT 'intermediate',
    question_text TEXT NOT NULL,
    transcript_text TEXT,
    audio_duration_seconds NUMERIC(6, 2),
    transcription_model TEXT,
    technical_accuracy NUMERIC(5, 2),
    clarity_score NUMERIC(5, 2),
    completeness_score NUMERIC(5, 2),
    turn_score NUMERIC(5, 2),
    strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
    improvements JSONB NOT NULL DEFAULT '[]'::jsonb,
    ai_feedback TEXT,
    evaluation_source TEXT,
    answered_at TIMESTAMPTZ,
    UNIQUE (interview_id, turn_number)
);

-- ---------------------------------------------------------------------------
-- 2. College Exam Formats & Subject Marks Judging
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.college_exam_formats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    components JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, name)
);

CREATE TABLE IF NOT EXISTS public.student_subject_marks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    student_course_id UUID NOT NULL REFERENCES public.student_courses(id) ON DELETE CASCADE,
    exam_format_id UUID REFERENCES public.college_exam_formats(id) ON DELETE SET NULL,
    component_code TEXT NOT NULL,
    component_name TEXT NOT NULL,
    marks_obtained NUMERIC(6, 2) NOT NULL CHECK (marks_obtained >= 0),
    max_marks NUMERIC(6, 2) NOT NULL CHECK (max_marks > 0),
    weight_percentage NUMERIC(5, 2) NOT NULL CHECK (weight_percentage > 0 AND weight_percentage <= 100),
    remarks TEXT,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_course_id, component_code)
);

-- ---------------------------------------------------------------------------
-- 3. Student GitHub Project Evaluations
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.student_project_evaluations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    job_role_id UUID REFERENCES public.job_roles(id) ON DELETE SET NULL,
    github_url TEXT NOT NULL,
    repo_owner TEXT NOT NULL,
    repo_name TEXT NOT NULL,
    default_branch TEXT,
    repo_description TEXT,
    readme_excerpt TEXT,
    readme_found BOOLEAN NOT NULL DEFAULT FALSE,
    total_files_scanned INT NOT NULL DEFAULT 0,
    extension_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
    detected_tech_stack JSONB NOT NULL DEFAULT '[]'::jsonb,
    matched_role_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
    project_score NUMERIC(5, 2) NOT NULL,
    documentation_score NUMERIC(5, 2) NOT NULL,
    architecture_score NUMERIC(5, 2) NOT NULL,
    role_alignment_score NUMERIC(5, 2) NOT NULL,
    judgment_tier TEXT NOT NULL,
    ai_summary TEXT,
    strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
    recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
    evaluation_source TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 4. Indexes & Row Level Security
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_mock_interviews_student ON public.mock_interviews(student_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_mock_interview_turns_interview ON public.mock_interview_turns(interview_id, turn_number);
CREATE INDEX IF NOT EXISTS idx_college_exam_formats_student ON public.college_exam_formats(student_id);
CREATE INDEX IF NOT EXISTS idx_student_subject_marks_student ON public.student_subject_marks(student_id, student_course_id);
CREATE INDEX IF NOT EXISTS idx_student_project_evals_student ON public.student_project_evaluations(student_id, created_at DESC);

ALTER TABLE public.mock_interviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_interview_turns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.college_exam_formats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_subject_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_project_evaluations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students manage own mock interviews" ON public.mock_interviews;
CREATE POLICY "Students manage own mock interviews" ON public.mock_interviews
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

DROP POLICY IF EXISTS "Students manage own mock interview turns" ON public.mock_interview_turns;
CREATE POLICY "Students manage own mock interview turns" ON public.mock_interview_turns
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.mock_interviews mi
            WHERE mi.id = interview_id AND mi.student_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.mock_interviews mi
            WHERE mi.id = interview_id AND mi.student_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Students manage own exam formats" ON public.college_exam_formats;
CREATE POLICY "Students manage own exam formats" ON public.college_exam_formats
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

DROP POLICY IF EXISTS "Students manage own subject marks" ON public.student_subject_marks;
CREATE POLICY "Students manage own subject marks" ON public.student_subject_marks
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

DROP POLICY IF EXISTS "Students manage own project evaluations" ON public.student_project_evaluations;
CREATE POLICY "Students manage own project evaluations" ON public.student_project_evaluations
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);
