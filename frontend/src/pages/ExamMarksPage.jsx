import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Plus, Save, Settings2, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client';
import { SimpleMetricTooltip } from '../components/InteractiveCharts';
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from '../components/StatusStates';
import { DashboardLayout } from '../layouts/DashboardLayout';

const EXAM_COMPONENT_COLORS = ['#2563EB', '#60A5FA', '#1E3A8A', '#93C5FD'];

export function ExamMarksPage() {
  const [summary, setSummary] = useState(null);
  const [formats, setFormats] = useState([]);
  const [draftMarks, setDraftMarks] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingCourseId, setSavingCourseId] = useState('');
  const [showBuilder, setShowBuilder] = useState(false);

  const [newFormatName, setNewFormatName] = useState('');
  const [newComponents, setNewComponents] = useState([
    { code: 'MSE1', name: 'Mid-Semester Exam 1', max_marks: 30, weight_percentage: 20 },
    { code: 'MSE2', name: 'Mid-Semester Exam 2', max_marks: 30, weight_percentage: 20 },
    { code: 'ESE', name: 'End-Semester Exam', max_marks: 100, weight_percentage: 60 },
  ]);
  const [savingFormat, setSavingFormat] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [chartView, setChartView] = useState('weighted'); // weighted | components
  const [selectedSubjectId, setSelectedSubjectId] = useState(null);
  const [hoveredSubjectId, setHoveredSubjectId] = useState(null);

  const subjectChartData = useMemo(() => {
    const subjects = summary?.subjects || [];
    return subjects.map((subj) => {
      const row = { ...subj };
      for (const comp of subj.components || []) {
        row[comp.component_code] = Math.round((comp.percentage || 0) * 10) / 10;
      }
      return row;
    });
  }, [summary?.subjects]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumData, fmtList] = await Promise.all([api.academicMarksSummary(), api.getExamFormats()]);
      setSummary(sumData);
      setFormats(fmtList);

      const initialDrafts = {};
      const activeComps = sumData.active_format?.components || [];
      for (const subj of sumData.subjects || []) {
        const compMap = {};
        const recordedByCode = {};
        for (const rm of subj.components || []) {
          recordedByCode[rm.component_code] = rm;
        }
        for (const fc of activeComps) {
          const existing = recordedByCode[fc.code];
          compMap[fc.code] = {
            component_code: fc.code,
            component_name: fc.name,
            max_marks: existing ? existing.max_marks : fc.max_marks,
            weight_percentage: existing ? existing.weight_percentage : fc.weight_percentage,
            marks_obtained: existing ? String(existing.marks_obtained) : '',
          };
        }
        initialDrafts[subj.course_id] = compMap;
      }
      setDraftMarks(initialDrafts);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleMarkChange = (courseId, compCode, value) => {
    setDraftMarks((prev) => ({
      ...prev,
      [courseId]: {
        ...(prev[courseId] || {}),
        [compCode]: {
          ...(prev[courseId]?.[compCode] || {}),
          marks_obtained: value,
        },
      },
    }));
  };

  const handleSaveCourseMarks = async (courseId) => {
    setError('');
    setSuccess('');
    const courseDraft = draftMarks[courseId] || {};
    const entries = Object.values(courseDraft)
      .filter((item) => item.marks_obtained !== '' && item.marks_obtained !== null && item.marks_obtained !== undefined)
      .map((item) => ({
        component_code: item.component_code,
        component_name: item.component_name,
        marks_obtained: Number(item.marks_obtained),
        max_marks: Number(item.max_marks),
        weight_percentage: Number(item.weight_percentage),
      }));

    if (entries.length === 0) {
      setError('Enter marks for at least one exam component (MSE1, MSE2, or ESE) before saving.');
      return;
    }

    for (const entry of entries) {
      if (Number.isNaN(entry.marks_obtained) || entry.marks_obtained < 0 || entry.marks_obtained > entry.max_marks) {
        setError(`Invalid marks for ${entry.component_code}: enter a value between 0 and ${entry.max_marks}.`);
        return;
      }
    }

    setSavingCourseId(courseId);
    try {
      await api.upsertCourseMarks(courseId, {
        exam_format_id: summary?.active_format?.id || null,
        marks: entries,
      });
      await loadData();
      setSuccess('Subject exam marks saved and academic knowledge judgment updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingCourseId('');
    }
  };

  const handleCreateFormat = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const totalWeight = newComponents.reduce((acc, c) => acc + Number(c.weight_percentage || 0), 0);
    if (Math.abs(totalWeight - 100) > 0.5) {
      setError(`Component weights must add up to 100% (currently ${totalWeight.toFixed(1)}%).`);
      return;
    }
    setSavingFormat(true);
    try {
      await api.createExamFormat({
        name: newFormatName.trim(),
        components: newComponents.map((c) => ({
          code: c.code.trim().toUpperCase(),
          name: c.name.trim(),
          max_marks: Number(c.max_marks),
          weight_percentage: Number(c.weight_percentage),
        })),
        set_active: true,
      });
      setNewFormatName('');
      setShowBuilder(false);
      await loadData();
      setSuccess('Custom college exam format created and activated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingFormat(false);
    }
  };

  const handleActivateFormat = async (formatId) => {
    setError('');
    try {
      await api.activateExamFormat(formatId);
      await loadData();
      setSuccess('Active college exam format updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteFormat = async (formatId) => {
    setError('');
    try {
      await api.deleteExamFormat(formatId);
      await loadData();
      setSuccess('Exam format removed.');
    } catch (err) {
      setError(err.message);
    }
  };

  const totalBuilderWeight = newComponents.reduce((acc, c) => acc + Number(c.weight_percentage || 0), 0);

  return (
    <DashboardLayout
      title="College Exam Format & Subject Marks"
      subtitle="Define your university exam structure (MSE 1, MSE 2, ESE, Labs) and enter subject marks to judge mastery"
    >
      {loading ? (
        <LoadingState message="Evaluating your college exam formats and subject marks..." />
      ) : (
        <div className="space-y-6">
          <ErrorBanner message={error} />
          <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sp-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Overall Academic Score</p>
              <p className="text-2xl font-extrabold text-[#1D4ED8] mt-1">
                {summary.overall_academic_score.toFixed(1)}%
              </p>
              <p className="text-xs text-[#475569] mt-1">Weighted across graded subjects</p>
            </div>
            <div className="sp-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Graded Subjects</p>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-1">
                {summary.graded_subjects_count} / {summary.total_subjects_count}
              </p>
              <p className="text-xs text-[#475569] mt-1">Enrolled courses with marks</p>
            </div>
            <div className="sp-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Strong Grasp (&ge;70%)</p>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-1">{summary.strong_subjects_count}</p>
              <p className="text-xs text-[#475569] mt-1">Subjects performing well</p>
            </div>
            <div className="sp-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Needs Revision (&lt;55%)</p>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-1">{summary.at_risk_subjects_count}</p>
              <p className="text-xs text-[#475569] mt-1">Subjects needing extra focus</p>
            </div>
          </div>

          {/* College Exam Format Selector & Builder */}
          <div className="sp-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Settings2 className="w-5 h-5 text-[#2563EB]" />
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">College Exam Structure</h2>
                  <p className="text-xs text-[#475569]">
                    Active Format: <span className="font-semibold text-[#1D4ED8]">{summary.active_format.name}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBuilder((prev) => !prev)}
                className="px-4 py-2 rounded-xl sp-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showBuilder ? 'Hide Builder' : 'Define Custom Exam Format'}</span>
              </button>
            </div>

            {/* Active Format Components Badges */}
            <div className="flex flex-wrap gap-2">
              {formats.map((fmt) => (
                <div
                  key={fmt.id}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs ${
                    fmt.is_active
                      ? 'bg-[#EFF6FF] border-[#2563EB] text-[#0F172A]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => !fmt.is_active && handleActivateFormat(fmt.id)}
                    className="font-semibold cursor-pointer"
                  >
                    {fmt.is_active && <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB] inline mr-1" />}
                    {fmt.name} ({fmt.components.map((c) => `${c.code}:${c.weight_percentage}%`).join(' · ')})
                  </button>
                  {formats.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteFormat(fmt.id)}
                      className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      aria-label={`Delete ${fmt.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {showBuilder && (
              <form onSubmit={handleCreateFormat} className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">Exam Format Name</label>
                    <input
                      type="text"
                      required
                      value={newFormatName}
                      onChange={(e) => setNewFormatName(e.target.value)}
                      placeholder="e.g., Semester Pattern (MSE1 + MSE2 + Quiz + ESE)"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] text-sm"
                    />
                  </div>
                  <div className="flex items-end justify-between">
                    <span className="text-xs font-semibold text-[#1D4ED8]">
                      Total Weight: {totalBuilderWeight.toFixed(1)}% (must equal 100%)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewComponents((prev) => [
                          ...prev,
                          { code: `EX${prev.length + 1}`, name: 'Lab / Internal', max_marks: 25, weight_percentage: 0 },
                        ])
                      }
                      className="px-3 py-2 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold cursor-pointer"
                    >
                      + Add Component
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {newComponents.map((comp, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        required
                        value={comp.code}
                        onChange={(e) =>
                          setNewComponents((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, code: e.target.value } : c))
                          )
                        }
                        placeholder="Code"
                        className="col-span-3 sm:col-span-2 px-2.5 py-2 rounded-lg bg-white border border-[#CBD5E1] text-xs font-bold uppercase"
                      />
                      <input
                        type="text"
                        required
                        value={comp.name}
                        onChange={(e) =>
                          setNewComponents((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c))
                          )
                        }
                        placeholder="Exam Name"
                        className="col-span-5 sm:col-span-4 px-2.5 py-2 rounded-lg bg-white border border-[#CBD5E1] text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        step="0.5"
                        required
                        value={comp.max_marks}
                        onChange={(e) =>
                          setNewComponents((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, max_marks: Number(e.target.value) } : c))
                          )
                        }
                        placeholder="Max"
                        className="col-span-2 px-2.5 py-2 rounded-lg bg-white border border-[#CBD5E1] text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        max={100}
                        step="0.5"
                        required
                        value={comp.weight_percentage}
                        onChange={(e) =>
                          setNewComponents((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, weight_percentage: Number(e.target.value) } : c))
                          )
                        }
                        placeholder="Wt %"
                        className="col-span-2 px-2.5 py-2 rounded-lg bg-white border border-[#CBD5E1] text-xs"
                      />
                      {newComponents.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setNewComponents((prev) => prev.filter((_, i) => i !== idx))}
                          className="col-span-12 sm:col-span-2 text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={savingFormat}
                  className="px-5 py-2 rounded-xl sp-btn-primary text-xs font-semibold cursor-pointer"
                >
                  {savingFormat ? 'Saving Format...' : 'Save & Activate Format'}
                </button>
              </form>
            )}
          </div>

          {/* Recharts Subject Marks Comparison */}
          {summary.graded_subjects_count > 0 && (
            <div className="sp-card p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">Subject Knowledge Comparison</h2>
                  <p className="text-xs text-[#475569]">
                    Click a subject bar to highlight its mark card below or toggle component breakdown
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-0.5">
                    <button
                      type="button"
                      onClick={() => setChartView('weighted')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        chartView === 'weighted' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#475569]'
                      }`}
                    >
                      Weighted Score
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartView('components')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        chartView === 'components' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#475569]'
                      }`}
                    >
                      Components (%)
                    </button>
                  </div>
                  <Award className="w-5 h-5 text-[#2563EB]" />
                </div>
              </div>
              <div className="h-64 select-none">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={subjectChartData}
                    margin={{ top: 8, right: 16, left: -12, bottom: 20 }}
                    onClick={(state) => {
                      const clicked = state?.activePayload?.[0]?.payload;
                      if (clicked?.course_id) {
                        setSelectedSubjectId((prev) => (prev === clicked.course_id ? null : clicked.course_id));
                      }
                    }}
                    onMouseMove={(state) =>
                      setHoveredSubjectId(state?.activePayload?.[0]?.payload?.course_id || null)
                    }
                    onMouseLeave={() => setHoveredSubjectId(null)}
                    style={{ cursor: 'pointer' }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="subject_name"
                      tick={{ fill: '#475569', fontSize: 11 }}
                      interval={0}
                      angle={-10}
                      textAnchor="end"
                      height={50}
                    />
                    <YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} />
                    <Tooltip
                      content={<SimpleMetricTooltip unit="%" hint="Click bar to highlight subject below" />}
                      cursor={{ fill: '#EFF6FF', opacity: 0.65 }}
                    />
                    {chartView === 'components' ? (
                      <>
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        {(summary.active_format?.components || []).map((comp, idx) => (
                          <Bar
                            key={comp.code}
                            dataKey={comp.code}
                            name={`${comp.code} (%)`}
                            fill={EXAM_COMPONENT_COLORS[idx % EXAM_COMPONENT_COLORS.length]}
                            radius={[6, 6, 0, 0]}
                          />
                        ))}
                      </>
                    ) : (
                      <Bar dataKey="weighted_score" name="Subject Score" fill="#2563EB" radius={[6, 6, 0, 0]}>
                        {subjectChartData.map((entry) => {
                          const isSelected = selectedSubjectId === entry.course_id;
                          const isFocused =
                            (!hoveredSubjectId && !selectedSubjectId) ||
                            hoveredSubjectId === entry.course_id ||
                            isSelected;
                          return (
                            <Cell
                              key={entry.course_id}
                              fill={isSelected ? '#1D4ED8' : '#2563EB'}
                              fillOpacity={isFocused ? 1 : 0.4}
                              stroke={isSelected ? '#0F172A' : 'none'}
                              strokeWidth={isSelected ? 1.5 : 0}
                            />
                          );
                        })}
                      </Bar>
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Subject Marks Entry & Judgment Cards */}
          {summary.subjects.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No enrolled academic subjects found"
              description="Add your current semester courses in Curriculum Alignment first, then return here to enter MSE1, MSE2, and ESE marks."
              actionLabel="Add Courses in Curriculum"
              onAction={() => (window.location.href = '/curriculum')}
            />
          ) : (
            <div className="space-y-4">
              {summary.subjects.map((subj) => {
                const courseDraft = draftMarks[subj.course_id] || {};
                return (
                  <div
                    key={subj.course_id}
                    className={`sp-card p-6 space-y-4 transition-all ${
                      selectedSubjectId === subj.course_id ? 'ring-2 ring-[#2563EB] border-[#93C5FD]' : ''
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[#0F172A]">{subj.subject_name}</h3>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold">
                            {subj.judgment_tier}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-semibold text-[#0F172A]">
                            Trend: {subj.trend}
                          </span>
                        </div>
                        <p className="text-xs text-[#475569] mt-1">
                          {subj.subject_code ? `${subj.subject_code} · ` : ''}Semester {subj.semester}
                          {subj.mapped_skills.length > 0
                            ? ` · Builds Skills: ${subj.mapped_skills.join(', ')}`
                            : ''}
                        </p>
                      </div>

                      <div className="text-left lg:text-right">
                        <p className="text-2xl font-extrabold text-[#1D4ED8]">{subj.weighted_score.toFixed(1)}%</p>
                        <p className="text-[11px] text-[#64748B]">
                          {subj.evaluation_completeness_pct.toFixed(0)}% exam weight recorded
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-[#334155] p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                      {subj.advisory_note}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 items-end">
                      {summary.active_format.components.map((comp) => {
                        const field = courseDraft[comp.code] || {};
                        return (
                          <div key={comp.code} className="p-3 rounded-xl bg-[#EFF6FF]/60 border border-[#DBEAFE]">
                            <label className="block text-xs font-bold text-[#0F172A]">
                              {comp.code} ({comp.weight_percentage}%)
                            </label>
                            <p className="text-[11px] text-[#64748B] mb-1.5 truncate">
                              {comp.name} · Max {comp.max_marks}
                            </p>
                            <input
                              type="number"
                              min={0}
                              max={comp.max_marks}
                              step="0.5"
                              value={field.marks_obtained ?? ''}
                              onChange={(e) => handleMarkChange(subj.course_id, comp.code, e.target.value)}
                              placeholder={`0 – ${comp.max_marks}`}
                              className="w-full px-3 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                        );
                      })}

                      <button
                        type="button"
                        disabled={savingCourseId === subj.course_id}
                        onClick={() => handleSaveCourseMarks(subj.course_id)}
                        className="py-2.5 px-4 rounded-xl sp-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 h-fit"
                      >
                        <Save className="w-4 h-4" />
                        <span>{savingCourseId === subj.course_id ? 'Saving...' : 'Save & Judge Marks'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              <div className="text-right">
                <Link to="/curriculum" className="text-xs font-semibold text-[#2563EB] hover:underline">
                  Manage enrolled subjects in Curriculum Alignment &rarr;
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
