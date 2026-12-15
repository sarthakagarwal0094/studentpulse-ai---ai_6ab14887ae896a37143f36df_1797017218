-- StudentPulse AI — Supabase Row Level Security (RLS) & Auth Trigger Policies

-- Auto-create profile row when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (
        id,
        email,
        full_name,
        institution_name,
        program_name,
        specialization,
        current_semester,
        academic_year,
        avatar_url
    )
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(
            NEW.raw_user_meta_data ->> 'full_name',
            NEW.raw_user_meta_data ->> 'name',
            split_part(NEW.email, '@', 1)
        ),
        NEW.raw_user_meta_data ->> 'institution_name',
        NEW.raw_user_meta_data ->> 'program_name',
        NEW.raw_user_meta_data ->> 'specialization',
        NULLIF(NEW.raw_user_meta_data ->> 'current_semester', '')::INT,
        NEW.raw_user_meta_data ->> 'academic_year',
        COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', NEW.raw_user_meta_data ->> 'picture')
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Enable RLS across all tables
ALTER TABLE public.institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.semesters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.career_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_role_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competency_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competency_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.industry_benchmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_skill_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_resources ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_skill_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skill_gap_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_roadmaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmap_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_explanation_cache ENABLE ROW LEVEL SECURITY;

-- Public read access for reference catalog data
CREATE POLICY "Public read institutions" ON public.institutions FOR SELECT USING (TRUE);
CREATE POLICY "Public read programs" ON public.academic_programs FOR SELECT USING (TRUE);
CREATE POLICY "Public read semesters" ON public.semesters FOR SELECT USING (TRUE);
CREATE POLICY "Public read career categories" ON public.career_categories FOR SELECT USING (TRUE);
CREATE POLICY "Public read job roles" ON public.job_roles FOR SELECT USING (TRUE);
CREATE POLICY "Public read skills" ON public.skills FOR SELECT USING (TRUE);
CREATE POLICY "Public read job role skills" ON public.job_role_skills FOR SELECT USING (TRUE);
CREATE POLICY "Public read competency domains" ON public.competency_domains FOR SELECT USING (TRUE);
CREATE POLICY "Public read competencies" ON public.competencies FOR SELECT USING (TRUE);
CREATE POLICY "Public read competency skills" ON public.competency_skills FOR SELECT USING (TRUE);
CREATE POLICY "Public read industry benchmarks" ON public.industry_benchmarks FOR SELECT USING (TRUE);
CREATE POLICY "Public read academic subjects" ON public.academic_subjects FOR SELECT USING (TRUE);
CREATE POLICY "Public read course topics" ON public.course_topics FOR SELECT USING (TRUE);
CREATE POLICY "Public read course skill mappings" ON public.course_skill_mappings FOR SELECT USING (TRUE);
CREATE POLICY "Public read assessment templates" ON public.assessment_templates FOR SELECT USING (TRUE);
CREATE POLICY "Public read learning resources" ON public.learning_resources FOR SELECT USING (TRUE);
CREATE POLICY "Authenticated read assessment questions" ON public.assessment_questions FOR SELECT TO authenticated USING (is_validated = TRUE);
CREATE POLICY "Authenticated read assessment options" ON public.assessment_options FOR SELECT TO authenticated USING (TRUE);

-- Strict student-owned policies (never trust client-supplied user IDs)
CREATE POLICY "Students manage own profile" ON public.profiles
    FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "Students manage own courses" ON public.student_courses
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

CREATE POLICY "Students manage own assessments" ON public.student_assessments
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

CREATE POLICY "Students manage own responses" ON public.assessment_responses
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.student_assessments sa
            WHERE sa.id = assessment_id AND sa.student_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.student_assessments sa
            WHERE sa.id = assessment_id AND sa.student_id = auth.uid()
        )
    );

CREATE POLICY "Students manage own skill scores" ON public.student_skill_scores
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

CREATE POLICY "Students manage own gap analyses" ON public.skill_gap_analyses
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

CREATE POLICY "Students manage own roadmaps" ON public.learning_roadmaps
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

CREATE POLICY "Students manage own roadmap tasks" ON public.roadmap_tasks
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);
