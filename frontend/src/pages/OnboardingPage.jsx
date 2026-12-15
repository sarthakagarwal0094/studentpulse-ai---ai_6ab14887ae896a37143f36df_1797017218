import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  Plus,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { BrandLogo } from '../components/BrandLogo';
import { ErrorBanner, LoadingState } from '../components/StatusStates';
import { useAuth } from '../contexts/AuthContext';
import { useAcademicOptions } from '../hooks/useAcademicOptions';

const STEPS = [
  { id: 1, label: 'Academic Info', icon: GraduationCap },
  { id: 2, label: 'Career Category', icon: BookOpen },
  { id: 3, label: 'Job Role', icon: Briefcase },
  { id: 4, label: 'Confirmation', icon: CheckCircle2 },
];

export function OnboardingPage() {
  const { profile, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const { institutions, programs, semesters } = useAcademicOptions();

  const [step, setStep] = useState(1);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [categories, setCategories] = useState([]);
  const [roles, setRoles] = useState([]);
  const [selectedRoleDetail, setSelectedRoleDetail] = useState(null);
  const [subjectCatalog, setSubjectCatalog] = useState([]);
  const [loadingRoles, setLoadingRoles] = useState(false);

  const [academic, setAcademic] = useState({
    institutionName: '',
    programName: '',
    specialization: '',
    currentSemester: 5,
    academicYear: '2026-2027',
  });

  const [courses, setCourses] = useState([]);

  const [newCourse, setNewCourse] = useState({
    subject_name: '',
    subject_code: '',
    semester: 5,
    credits: '4',
    description: '',
  });

  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState('');

  useEffect(() => {
    if (profile) {
      setAcademic({
        institutionName: profile.institution_name || '',
        programName: profile.program_name || '',
        specialization: profile.specialization || '',
        currentSemester: profile.current_semester || 5,
        academicYear: profile.academic_year || '2026-2027',
      });
      if (profile.courses?.length) {
        setCourses(
          profile.courses.map((c) => ({
            subject_name: c.subject_name,
            subject_code: c.subject_code || '',
            semester: c.semester,
            credits: c.credits ? String(c.credits) : '',
            description: c.description || '',
            academic_subject_id: c.academic_subject_id || undefined,
          }))
        );
      }
      if (profile.career_category_id) setSelectedCategoryId(profile.career_category_id);
      if (profile.job_role_id) setSelectedRoleId(profile.job_role_id);
    }
  }, [profile]);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      try {
        const [cats, subjects] = await Promise.all([api.careerCategories(), api.coursesCatalog()]);
        if (!active) return;
        setCategories(cats);
        setSubjectCatalog(subjects);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoadingCatalog(false);
      }
    }
    loadInitial();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedCategoryId) {
      setRoles([]);
      return;
    }
    let active = true;
    setLoadingRoles(true);
    api
      .jobRoles(selectedCategoryId)
      .then((data) => {
        if (!active) return;
        setRoles(data);
        setSelectedRoleId((prev) => (data.some((r) => r.id === prev) ? prev : ''));
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoadingRoles(false));
    return () => {
      active = false;
    };
  }, [selectedCategoryId]);

  useEffect(() => {
    if (!selectedRoleId) {
      setSelectedRoleDetail(null);
      return;
    }
    let active = true;
    api
      .jobRoleDetail(selectedRoleId)
      .then((det) => active && setSelectedRoleDetail(det))
      .catch(() => active && setSelectedRoleDetail(null));
    return () => {
      active = false;
    };
  }, [selectedRoleId]);

  const handleQuickAddSubject = (subject) => {
    setError('');
    const alreadyExists = courses.some(
      (c) =>
        c.subject_name.trim().toLowerCase() === subject.name.trim().toLowerCase() &&
        Number(c.semester) === Number(academic.currentSemester)
    );
    if (alreadyExists) return;
    setCourses((prev) => [
      ...prev,
      {
        subject_name: subject.name,
        subject_code: subject.typical_code || '',
        semester: Number(academic.currentSemester),
        credits: '4',
        description: '',
        academic_subject_id: subject.id,
      },
    ]);
  };

  const handleAddCourse = () => {
    setError('');
    if (!newCourse.subject_name.trim()) {
      setError('Enter a subject name before adding it to your list.');
      return;
    }
    const matched = subjectCatalog.find(
      (s) => s.name.toLowerCase() === newCourse.subject_name.trim().toLowerCase()
    );
    setCourses((prev) => [
      ...prev,
      {
        subject_name: newCourse.subject_name.trim(),
        subject_code: newCourse.subject_code.trim(),
        semester: Number(newCourse.semester) || academic.currentSemester,
        credits: newCourse.credits,
        description: newCourse.description.trim(),
        academic_subject_id: matched?.id,
      },
    ]);
    setNewCourse({
      subject_name: '',
      subject_code: '',
      semester: academic.currentSemester,
      credits: '4',
      description: '',
    });
  };

  const handleRemoveCourse = (idx) => {
    setCourses((prev) => prev.filter((_, i) => i !== idx));
  };

  const validateStepAndNext = () => {
    setError('');
    if (step === 1) {
      if (!academic.institutionName.trim() || !academic.programName.trim() || !academic.academicYear.trim()) {
        setError('Please enter your institution, academic program, and academic year.');
        return;
      }
      if (courses.length === 0) {
        setError('Please add at least one current subject or course.');
        return;
      }
    }
    if (step === 2 && !selectedCategoryId) {
      setError('Select a career category to view matching industry job roles.');
      return;
    }
    if (step === 3 && !selectedRoleId) {
      setError('Select a primary target job role to continue.');
      return;
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const handleConfirmOnboarding = async () => {
    setError('');
    setSubmitting(true);
    try {
      await api.completeOnboarding({
        institution_name: academic.institutionName.trim(),
        program_name: academic.programName.trim(),
        specialization: academic.specialization.trim() || null,
        current_semester: Number(academic.currentSemester),
        academic_year: academic.academicYear.trim(),
        career_category_id: selectedCategoryId,
        job_role_id: selectedRoleId,
        courses: courses.map((c) => ({
          subject_name: c.subject_name,
          subject_code: c.subject_code || null,
          semester: Number(c.semester) || Number(academic.currentSemester),
          credits: c.credits ? Number(c.credits) : null,
          description: c.description || null,
          academic_subject_id: c.academic_subject_id || null,
        })),
      });
      await refreshProfile();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);
  const selectedRole = roles.find((r) => r.id === selectedRoleId);

  if (loadingCatalog) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <LoadingState message="Loading career categories and curriculum catalog..." />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="bg-white border-b border-[#E2E8F0] px-4 sm:px-8 h-16 flex items-center justify-between">
        <BrandLogo to="/" />
        <button
          type="button"
          onClick={signOut}
          className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer"
        >
          Sign Out
        </button>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Step Indicator */}
        <div className="sp-card p-4 sm:p-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {STEPS.map(({ id, label, icon: Icon }) => {
              const active = step === id;
              const done = step > id;
              return (
                <div
                  key={id}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                      : done
                      ? 'bg-[#EFF6FF] border-[#DBEAFE] text-[#0F172A]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {id}. {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <ErrorBanner message={error} />

        {/* Step 1: Academic Info & Subjects */}
        {step === 1 && (
          <div className="sp-card p-6 sm:p-8 space-y-6">
            <div>
              <h1 className="text-xl font-bold text-[#0F172A]">Step 1: Academic Information &amp; Current Courses</h1>
              <p className="text-sm text-[#475569] mt-1">
                Tell us about your degree and current subjects so we can map your curriculum to industry skills.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">College / University</label>
                <input
                  type="text"
                  list="onboarding-institutions-list"
                  value={academic.institutionName}
                  onChange={(e) => setAcademic((p) => ({ ...p, institutionName: e.target.value }))}
                  placeholder="Select or enter your university"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
                />
                <datalist id="onboarding-institutions-list">
                  {institutions.map((inst) => (
                    <option key={inst.id} value={inst.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Degree / Program</label>
                <input
                  type="text"
                  list="onboarding-programs-list"
                  value={academic.programName}
                  onChange={(e) => setAcademic((p) => ({ ...p, programName: e.target.value }))}
                  placeholder="Select or enter your degree program"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
                />
                <datalist id="onboarding-programs-list">
                  {programs.map((prog) => (
                    <option key={prog.id} value={prog.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Specialization (Optional)</label>
                <input
                  type="text"
                  value={academic.specialization}
                  onChange={(e) => setAcademic((p) => ({ ...p, specialization: e.target.value }))}
                  placeholder="e.g., Data Science & AI"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Current Semester</label>
                  <select
                    value={academic.currentSemester}
                    onChange={(e) => setAcademic((p) => ({ ...p, currentSemester: Number(e.target.value) }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
                  >
                    {semesters.map((s) => (
                      <option key={s.id || s.number} value={s.number}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Academic Year</label>
                  <input
                    type="text"
                    value={academic.academicYear}
                    onChange={(e) => setAcademic((p) => ({ ...p, academicYear: e.target.value }))}
                    placeholder="2026-2027"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
                  />
                </div>
              </div>
            </div>

            {/* Subjects Builder */}
            <div className="pt-4 border-t border-[#E2E8F0] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A]">Your Current Subjects ({courses.length})</h2>
                <span className="text-xs text-[#64748B]">
                  Quick-add from the database catalog or enter custom subjects below
                </span>
              </div>

              {subjectCatalog.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Quick Add from Subject Catalog
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {subjectCatalog.map((subj) => {
                      const added = courses.some(
                        (c) => c.subject_name.trim().toLowerCase() === subj.name.trim().toLowerCase()
                      );
                      return (
                        <button
                          key={subj.id}
                          type="button"
                          onClick={() => handleQuickAddSubject(subj)}
                          disabled={added}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            added
                              ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8] opacity-75'
                              : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#EFF6FF] hover:border-[#93C5FD]'
                          }`}
                        >
                          {added ? '✓ ' : '+ '}
                          {subj.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {courses.length === 0 ? (
                <div className="p-5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-center text-xs text-[#475569]">
                  Select subjects from the catalog above or add a custom course below to map your academic curriculum.
                </div>
              ) : (
                <div className="space-y-2">
                  {courses.map((c, idx) => (
                  <div
                    key={`${c.subject_name}-${idx}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">{c.subject_name}</p>
                      <p className="text-xs text-[#475569]">
                        {c.subject_code ? `${c.subject_code} · ` : ''}Semester {c.semester}
                        {c.credits ? ` · ${c.credits} credits` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveCourse(idx)}
                      className="p-1.5 rounded-lg bg-white border border-[#DBEAFE] text-[#475569] hover:text-[#0F172A] cursor-pointer"
                      aria-label={`Remove ${c.subject_name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  ))}
                </div>
              )}

              {/* Add new course row */}
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Add Another Subject</p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <input
                      list="subject-catalog-options"
                      value={newCourse.subject_name}
                      onChange={(e) => setNewCourse((p) => ({ ...p, subject_name: e.target.value }))}
                      placeholder="Subject name (e.g. Machine Learning)"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                    />
                    <datalist id="subject-catalog-options">
                      {subjectCatalog.map((s) => (
                        <option key={s.id} value={s.name} />
                      ))}
                    </datalist>
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={newCourse.subject_code}
                      onChange={(e) => setNewCourse((p) => ({ ...p, subject_code: e.target.value }))}
                      placeholder="Code"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={newCourse.semester}
                      onChange={(e) => setNewCourse((p) => ({ ...p, semester: Number(e.target.value) }))}
                      placeholder="Sem"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="button"
                      onClick={handleAddCourse}
                      className="w-full py-2 px-3 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] text-sm font-semibold hover:bg-[#BFDBFE] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Subject</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Career Category */}
        {step === 2 && (
          <div className="sp-card p-6 sm:p-8 space-y-5">
            <div>
              <h1 className="text-xl font-bold text-[#0F172A]">Step 2: Select Your Career Category</h1>
              <p className="text-sm text-[#475569] mt-1">
                Categories and job roles are dynamically loaded from the StudentPulse AI industry catalog.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {categories.map((cat) => {
                const selected = selectedCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#EFF6FF] border-[#2563EB] ring-2 ring-[#DBEAFE]'
                        : 'bg-white border-[#E2E8F0] hover:border-[#93C5FD]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-[#0F172A]">{cat.name}</h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold">
                        {cat.role_count} roles
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] mt-2 leading-relaxed">{cat.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 3: Dynamic Job Role */}
        {step === 3 && (
          <div className="sp-card p-6 sm:p-8 space-y-5">
            <div>
              <h1 className="text-xl font-bold text-[#0F172A]">
                Step 3: Choose Your Target Job Role in {selectedCategory?.name}
              </h1>
              <p className="text-sm text-[#475569] mt-1">
                Selecting a job role configures your required industry skills, diagnostic quiz, and benchmarks.
              </p>
            </div>
            {loadingRoles ? (
              <LoadingState message="Fetching job roles for selected category..." />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {roles.map((role) => {
                  const selected = selectedRoleId === role.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => setSelectedRoleId(role.id)}
                      className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#EFF6FF] border-[#2563EB] ring-2 ring-[#DBEAFE]'
                          : 'bg-white border-[#E2E8F0] hover:border-[#93C5FD]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-[#0F172A]">{role.title}</h3>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold">
                          {role.skill_count} skills
                        </span>
                      </div>
                      <p className="text-xs text-[#475569] mt-2 leading-relaxed">{role.description}</p>
                      <div className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-[#1D4ED8]">
                        <span>{role.experience_level}</span>
                        <span>·</span>
                        <span>{role.demand_outlook}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Step 4: Confirmation */}
        {step === 4 && (
          <div className="sp-card p-6 sm:p-8 space-y-6">
            <div>
              <h1 className="text-xl font-bold text-[#0F172A]">Step 4: Confirm Your Profile &amp; Career Goal</h1>
              <p className="text-sm text-[#475569] mt-1">
                Review your details before launching your personalized StudentPulse AI dashboard.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0F172A]">Academic Background</h2>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
                <p className="text-sm text-[#334155] font-medium">{academic.institutionName}</p>
                <p className="text-xs text-[#475569]">
                  {academic.programName}
                  {academic.specialization ? ` · ${academic.specialization}` : ''}
                </p>
                <p className="text-xs text-[#475569]">
                  Semester {academic.currentSemester} · {academic.academicYear}
                </p>
                <div className="pt-2 flex flex-wrap gap-1.5">
                  {courses.map((c, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#DBEAFE] text-xs font-medium text-[#0F172A]"
                    >
                      {c.subject_name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#EFF6FF] border border-[#DBEAFE] space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0F172A]">Target Career Selection</h2>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                </div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                  {selectedCategory?.name}
                </p>
                <p className="text-lg font-bold text-[#0F172A]">{selectedRole?.title}</p>
                <p className="text-xs text-[#475569] leading-relaxed">{selectedRole?.description}</p>
                {selectedRoleDetail?.skills?.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Key Industry Skills ({selectedRoleDetail.skills.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedRoleDetail.skills.slice(0, 6).map((sk) => (
                        <span
                          key={sk.skill_id}
                          className="px-2 py-0.5 rounded-md bg-white border border-[#DBEAFE] text-[11px] font-semibold text-[#0F172A]"
                        >
                          {sk.name} ({sk.industry_benchmark_score}%)
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="px-4 py-2.5 rounded-xl sp-btn-secondary text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={validateStepAndNext}
              className="px-6 py-2.5 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmOnboarding}
              className="px-6 py-2.5 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Saving Profile...' : 'Launch My Dashboard'}</span>
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
