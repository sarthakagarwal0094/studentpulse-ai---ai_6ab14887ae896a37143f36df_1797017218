import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpenCheck, CheckCircle2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client';
import { SimpleMetricTooltip } from '../components/InteractiveCharts';
import { ErrorBanner, LoadingState, SuccessBanner } from '../components/StatusStates';
import { useAuth } from '../contexts/AuthContext';
import { useAcademicOptions } from '../hooks/useAcademicOptions';
import { DashboardLayout } from '../layouts/DashboardLayout';

export function CurriculumPage() {
  const { profile, refreshProfile } = useAuth();
  const { semesters } = useAcademicOptions();
  const [report, setReport] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [newSubject, setNewSubject] = useState({
    subject_name: '',
    subject_code: '',
    semester: profile?.current_semester || 5,
    credits: '4',
  });
  const [savingCourse, setSavingCourse] = useState(false);
  const [selectedBucket, setSelectedBucket] = useState(null);
  const [hoveredBucket, setHoveredBucket] = useState(null);

  const chartData = useMemo(() => {
    if (!report) return [];
    return [
      { bucket: 'Required Skills', count: report.total_required_skills },
      { bucket: 'Covered in Courses', count: report.covered_skills_count },
      { bucket: 'Verified Mastery', count: report.mastered_skills_count },
      { bucket: 'Outside Curriculum', count: report.uncovered_skills_count },
    ];
  }, [report]);

  const bucketSkills = useMemo(() => {
    if (!report || !selectedBucket) return [];
    if (selectedBucket === 'Required Skills') {
      return [...(report.covered_skills || []), ...(report.uncovered_skills || [])];
    }
    if (selectedBucket === 'Covered in Courses') return report.covered_skills || [];
    if (selectedBucket === 'Verified Mastery') {
      return (report.covered_skills || []).filter((s) => s.mastered_by_student);
    }
    if (selectedBucket === 'Outside Curriculum') return report.uncovered_skills || [];
    return [];
  }, [report, selectedBucket]);

  const loadCurriculum = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [alignment, subjCatalog] = await Promise.all([api.curriculumMapping(), api.coursesCatalog()]);
      setReport(alignment);
      setCatalog(subjCatalog);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCurriculum();
  }, [loadCurriculum]);

  const handleAddCourse = async (e) => {
    e.preventDefault();
    if (!newSubject.subject_name.trim()) return;
    setSavingCourse(true);
    setError('');
    setSuccess('');
    try {
      await api.addCourse({
        subject_name: newSubject.subject_name.trim(),
        subject_code: newSubject.subject_code.trim() || null,
        semester: Number(newSubject.semester) || 5,
        credits: newSubject.credits ? Number(newSubject.credits) : null,
      });
      setNewSubject({
        subject_name: '',
        subject_code: '',
        semester: profile?.current_semester || 5,
        credits: '4',
      });
      await Promise.all([refreshProfile(), loadCurriculum()]);
      setSuccess('Subject added and curriculum-to-career alignment recalculated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingCourse(false);
    }
  };

  const handleDeleteCourse = async (courseId) => {
    setError('');
    setSuccess('');
    try {
      await api.deleteCourse(courseId);
      await Promise.all([refreshProfile(), loadCurriculum()]);
      setSuccess('Subject removed and curriculum alignment updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <DashboardLayout
      title="Curriculum-to-Career Alignment"
      subtitle="See how your academic subjects build industry skills — and what lies outside your syllabus"
    >
      {loading ? (
        <LoadingState message="Matching your academic subjects against industry skills..." />
      ) : error && !report ? (
        <ErrorBanner message={error} onRetry={loadCurriculum} />
      ) : (
        <div className="space-y-6">
          <ErrorBanner message={error} />
          <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

          {/* Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sp-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Curriculum Coverage</p>
              <p className="text-2xl font-extrabold text-[#1D4ED8] mt-1">
                {report.curriculum_coverage_score.toFixed(1)}%
              </p>
              <p className="text-xs text-[#475569] mt-1">Weighted coverage for {report.job_role_title}</p>
            </div>
            <div className="sp-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Covered by Courses</p>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-1">
                {report.covered_skills_count} / {report.total_required_skills}
              </p>
              <p className="text-xs text-[#475569] mt-1">Required career skills touched in class</p>
            </div>
            <div className="sp-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Verified Mastery</p>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-1">
                {report.mastered_skills_count} / {report.total_required_skills}
              </p>
              <p className="text-xs text-[#475569] mt-1">Confirmed via diagnostic assessment</p>
            </div>
            <div className="sp-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Uncovered Skills</p>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-1">{report.uncovered_skills_count}</p>
              <p className="text-xs text-[#475569] mt-1">Require independent study</p>
            </div>
          </div>

          {/* Advisor Insight */}
          <div className="sp-card-tint p-5 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
                Curriculum Alignment Insight
              </p>
              <p className="text-sm text-[#0F172A] mt-1 leading-relaxed">{report.ai_explanation}</p>
            </div>
          </div>

          {/* Curriculum Coverage vs Mastery Visualization */}
          <div className="sp-card p-6 space-y-3">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">Curriculum Coverage vs Verified Mastery</h2>
              <p className="text-xs text-[#475569]">
                Click any bar to inspect the matching skills across {report.total_required_skills} required skills
              </p>
            </div>
            <div className="h-56 w-full select-none">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 16, left: -12, bottom: 8 }}
                  onClick={(state) => {
                    const b = state?.activePayload?.[0]?.payload?.bucket;
                    if (b) setSelectedBucket((prev) => (prev === b ? null : b));
                  }}
                  onMouseMove={(state) => setHoveredBucket(state?.activePayload?.[0]?.payload?.bucket || null)}
                  onMouseLeave={() => setHoveredBucket(null)}
                  style={{ cursor: 'pointer' }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="bucket" tick={{ fill: '#475569', fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 11 }} />
                  <Tooltip
                    content={<SimpleMetricTooltip unit=" skills" hint="Click bar to inspect skills" />}
                    cursor={{ fill: '#EFF6FF', opacity: 0.65 }}
                  />
                  <Bar dataKey="count" name="Skill Count" fill="#2563EB" radius={[6, 6, 0, 0]}>
                    {chartData.map((entry) => {
                      const isSelected = selectedBucket === entry.bucket;
                      const isFocused =
                        (!hoveredBucket && !selectedBucket) || hoveredBucket === entry.bucket || isSelected;
                      return (
                        <Cell
                          key={entry.bucket}
                          fill={isSelected ? '#1D4ED8' : '#2563EB'}
                          fillOpacity={isFocused ? 1 : 0.4}
                          stroke={isSelected ? '#0F172A' : 'none'}
                          strokeWidth={isSelected ? 1.5 : 0}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {selectedBucket && (
              <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#0F172A]">
                    {selectedBucket} ({bucketSkills.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedBucket(null)}
                    className="font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    Clear Selection
                  </button>
                </div>
                {bucketSkills.length === 0 ? (
                  <p className="text-xs text-[#475569]">No skills currently in this group.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {bucketSkills.map((sk) => (
                      <span
                        key={sk.skill_id}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#DBEAFE] text-[11px] font-semibold text-[#0F172A]"
                      >
                        {sk.skill_name} · {Math.round(sk.student_score)}% / {Math.round(sk.industry_benchmark)}%
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Subject-to-Skill Mapping + Add Course */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 sp-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F172A]">Your Subjects Mapped to Career Skills</h2>
                <BookOpenCheck className="w-5 h-5 text-[#2563EB]" />
              </div>

              <div className="space-y-3">
                {report.course_matches.map((cm) => (
                  <div key={cm.course_id} className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#0F172A]">{cm.student_subject_name}</p>
                        <p className="text-xs text-[#64748B]">
                          Semester {cm.semester}
                          {cm.matched_catalog_subject
                            ? ` · Matched syllabus: ${cm.matched_catalog_subject}`
                            : ' · Custom course (no catalog match yet)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCourse(cm.course_id)}
                        className="p-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                        aria-label={`Remove ${cm.student_subject_name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {cm.mapped_career_skills.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {cm.mapped_career_skills.map((sk) => (
                          <span
                            key={sk.skill_id}
                            title={sk.rationale || ''}
                            className="px-2.5 py-1 rounded-lg bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold"
                          >
                            {sk.skill_name} ({Math.round(sk.relevance_strength * 100)}% relevance)
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B]">
                        Builds broader CS/academic foundations outside the direct {report.job_role_title} checklist.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Add Subject Form */}
            <div className="lg:col-span-4 sp-card p-6 space-y-4 h-fit">
              <h2 className="text-base font-bold text-[#0F172A]">Add Academic Subject</h2>
              <form onSubmit={handleAddCourse} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Subject Name</label>
                  <input
                    list="curriculum-subject-catalog"
                    required
                    value={newSubject.subject_name}
                    onChange={(e) => setNewSubject((p) => ({ ...p, subject_name: e.target.value }))}
                    placeholder="e.g., Machine Learning"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
                  />
                  <datalist id="curriculum-subject-catalog">
                    {catalog.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">Code</label>
                    <input
                      type="text"
                      value={newSubject.subject_code}
                      onChange={(e) => setNewSubject((p) => ({ ...p, subject_code: e.target.value }))}
                      placeholder="CS401"
                      className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">Semester</label>
                    <select
                      value={newSubject.semester}
                      onChange={(e) => setNewSubject((p) => ({ ...p, semester: Number(e.target.value) }))}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                    >
                      {semesters.map((s) => (
                        <option key={s.id || s.number} value={s.number}>
                          Sem {s.number}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">Credits</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0.5}
                      max={20}
                      value={newSubject.credits}
                      onChange={(e) => setNewSubject((p) => ({ ...p, credits: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingCourse}
                  className="w-full py-2.5 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{savingCourse ? 'Adding...' : 'Add & Recalculate'}</span>
                </button>
              </form>
            </div>
          </div>

          {/* Covered vs Uncovered Role Skills Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="sp-card p-6 space-y-3">
              <h3 className="text-base font-bold text-[#0F172A]">
                Skills Covered by Curriculum ({report.covered_skills.length})
              </h3>
              <p className="text-xs text-[#475569]">
                Note: Course coverage builds exposure; assessment scores verify real mastery.
              </p>
              <div className="space-y-2.5 pt-1">
                {report.covered_skills.map((sk) => (
                  <div key={sk.skill_id} className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#0F172A]">{sk.skill_name}</span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8]">
                        {sk.mastered_by_student && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {sk.status_label}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569]">
                      Courses: {sk.covering_courses.join(', ')} · Verified score: {Math.round(sk.student_score)}% /{' '}
                      {Math.round(sk.industry_benchmark)}%
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="sp-card p-6 space-y-3">
              <h3 className="text-base font-bold text-[#0F172A]">
                Skills Outside Your Curriculum ({report.uncovered_skills.length})
              </h3>
              <p className="text-xs text-[#475569]">
                Industry expectations for {report.job_role_title} not taught by your active subjects.
              </p>
              <div className="space-y-2.5 pt-1">
                {report.uncovered_skills.length === 0 ? (
                  <p className="text-xs text-[#475569]">Every required skill is represented in your courses.</p>
                ) : (
                  report.uncovered_skills.map((sk) => (
                    <div key={sk.skill_id} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#0F172A]">{sk.skill_name}</span>
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#CBD5E1] text-[11px] font-semibold text-[#334155]">
                          {sk.status_label}
                        </span>
                      </div>
                      <p className="text-xs text-[#475569]">
                        Benchmark: {Math.round(sk.industry_benchmark)}% · Verified score:{' '}
                        {Math.round(sk.student_score)}%
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
