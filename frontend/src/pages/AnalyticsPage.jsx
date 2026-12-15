import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import {
  SimpleMetricTooltip,
  SkillComparisonTooltip,
  SkillInspectorPanel,
} from '../components/InteractiveCharts';
import { ErrorBanner, LoadingState } from '../components/StatusStates';
import { DashboardLayout } from '../layouts/DashboardLayout';
import {
  buildSkillTrajectoryData,
  filterAndSortSkills,
  normalizeSkillComparisonItems,
  simulateReadinessChange,
  truncateLabel,
} from '../utils/chartHelpers';
import { formatShortDate } from '../utils/formatters';

const TIER_COLORS = {
  Strong: '#3B82F6',
  Developing: '#2563EB',
  'Needs Improvement': '#1E3A8A',
};

const TRAJECTORY_COLORS = ['#2563EB', '#1E3A8A', '#0284C7', '#0F172A', '#60A5FA', '#4F46E5'];

function AssessmentTrendTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-xl bg-white border border-[#DBEAFE] shadow-lg px-3.5 py-2.5 text-xs space-y-1.5 min-w-[190px]">
      <div className="flex items-center justify-between gap-3">
        <span className="font-bold text-[#0F172A]">{item.attempt}</span>
        {item.date && <span className="text-[11px] text-[#64748B]">{item.date}</span>}
      </div>
      {item.job_role_title && <p className="text-[11px] text-[#475569]">{item.job_role_title}</p>}
      <div className="flex items-center justify-between gap-3 pt-1 border-t border-[#F1F5F9]">
        <span className="text-[#475569]">Score</span>
        <span className="font-extrabold text-[#2563EB]">{Math.round(item.score * 10) / 10}%</span>
      </div>
      {item.total_questions > 0 && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[#475569]">Accuracy</span>
          <span className="font-semibold text-[#0F172A]">
            {item.correct_answers}/{item.total_questions} correct
          </span>
        </div>
      )}
      <p className="text-[10px] font-medium text-[#2563EB] pt-0.5 border-t border-[#F1F5F9]">
        Click point to pin attempt details
      </p>
    </div>
  );
}

function TrajectoryTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload || {};

  return (
    <div className="rounded-xl bg-white border border-[#DBEAFE] shadow-lg px-3.5 py-2.5 text-xs space-y-1.5 min-w-[210px]">
      <p className="font-bold text-[#0F172A]">{label}</p>
      <div className="space-y-1 pt-1 border-t border-[#F1F5F9]">
        {payload.map((entry) => {
          const meta = row[`${entry.dataKey}__meta`];
          return (
            <div key={entry.dataKey} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-[#475569] truncate max-w-[130px]">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || '#2563EB' }}
                />
                <span className="truncate">{entry.dataKey}</span>
              </span>
              <span className="font-bold text-[#0F172A] shrink-0">
                {Math.round(entry.value)}%
                {meta?.recorded_at ? ` · ${formatShortDate(meta.recorded_at)}` : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AnalyticsPage() {
  const [dashboard, setDashboard] = useState(null);
  const [curriculum, setCurriculum] = useState(null);
  const [skillProgress, setSkillProgress] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Interactive skill state synchronized across Radar, Gap Magnitude, and Comparison charts
  const [selectedSkill, setSelectedSkill] = useState(null);
  const [hoveredSkill, setHoveredSkill] = useState(null);
  const [simulatedScores, setSimulatedScores] = useState({});

  // Radar controls
  const [radarScope, setRadarScope] = useState('top8'); // top8 | all
  const [radarShowStudent, setRadarShowStudent] = useState(true);
  const [radarShowBenchmark, setRadarShowBenchmark] = useState(true);

  // Gap Magnitude controls
  const [gapSort, setGapSort] = useState('gap_desc'); // gap_desc | gap_asc | alpha
  const [gapOnlyGaps, setGapOnlyGaps] = useState(false);

  // Comparison chart controls
  const [comparisonFilter, setComparisonFilter] = useState('all'); // all | covered | uncovered | gaps
  const [compShowStudent, setCompShowStudent] = useState(true);
  const [compShowBenchmark, setCompShowBenchmark] = useState(true);

  // Domain & Trend & Curriculum interactivity
  const [selectedDomain, setSelectedDomain] = useState(null);
  const [hoveredDomain, setHoveredDomain] = useState(null);
  const [trendMode, setTrendMode] = useState('area'); // area | line
  const [trendTarget, setTrendTarget] = useState(75);
  const [selectedAttempt, setSelectedAttempt] = useState(null);
  const [selectedCurriculumBucket, setSelectedCurriculumBucket] = useState(null);
  const [hoveredCurriculumBucket, setHoveredCurriculumBucket] = useState(null);

  // Multi-skill trajectory controls
  const [selectedTrajectoryIds, setSelectedTrajectoryIds] = useState([]);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dash, progress] = await Promise.all([api.dashboardAnalytics(), api.skillProgress()]);
      setDashboard(dash);
      setSkillProgress(progress || []);
      setSelectedTrajectoryIds((progress || []).slice(0, 4).map((s) => String(s.skill_id)));
      if (dash.job_role_id) {
        const curr = await api.curriculumMapping();
        setCurriculum(curr);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const normalizedSkills = useMemo(
    () => normalizeSkillComparisonItems(dashboard?.skill_comparison || []),
    [dashboard?.skill_comparison]
  );

  const simulationResult = useMemo(
    () => simulateReadinessChange(normalizedSkills, simulatedScores),
    [normalizedSkills, simulatedScores]
  );

  const radarData = useMemo(
    () => (radarScope === 'top8' ? simulationResult.items.slice(0, 8) : simulationResult.items),
    [simulationResult.items, radarScope]
  );

  const gapData = useMemo(
    () =>
      filterAndSortSkills(simulationResult.items, {
        filter: gapOnlyGaps ? 'gaps' : 'all',
        sortBy: gapSort,
      }),
    [simulationResult.items, gapOnlyGaps, gapSort]
  );

  const comparisonData = useMemo(
    () =>
      filterAndSortSkills(simulationResult.items, {
        filter: comparisonFilter,
      }),
    [simulationResult.items, comparisonFilter]
  );

  const selectedSkillItem = useMemo(
    () => simulationResult.items.find((i) => i.skill === selectedSkill) || null,
    [simulationResult.items, selectedSkill]
  );

  const avgBenchmark = useMemo(() => {
    if (comparisonData.length === 0) return null;
    const sum = comparisonData.reduce((acc, i) => acc + i.industryBenchmark, 0);
    return Math.round(sum / comparisonData.length);
  }, [comparisonData]);

  const curriculumChartData = useMemo(() => {
    if (!curriculum) return [];
    return [
      { category: 'Covered by Curriculum', count: curriculum.covered_skills_count },
      { category: 'Verified Mastery', count: curriculum.mastered_skills_count },
      { category: 'Outside Curriculum', count: curriculum.uncovered_skills_count },
    ];
  }, [curriculum]);

  const curriculumBucketSkills = useMemo(() => {
    if (!curriculum || !selectedCurriculumBucket) return [];
    if (selectedCurriculumBucket === 'Covered by Curriculum') return curriculum.covered_skills || [];
    if (selectedCurriculumBucket === 'Verified Mastery') {
      return (curriculum.covered_skills || []).filter((s) => s.mastered_by_student);
    }
    if (selectedCurriculumBucket === 'Outside Curriculum') return curriculum.uncovered_skills || [];
    return [];
  }, [curriculum, selectedCurriculumBucket]);

  const activeTrajectorySeries = useMemo(() => {
    const idSet = new Set(selectedTrajectoryIds);
    return skillProgress.filter((s) => idSet.has(String(s.skill_id)));
  }, [skillProgress, selectedTrajectoryIds]);

  const trajectoryChartData = useMemo(
    () => buildSkillTrajectoryData(skillProgress, selectedTrajectoryIds),
    [skillProgress, selectedTrajectoryIds]
  );

  const toggleSkillSelection = (skillName) => {
    if (!skillName) return;
    setSelectedSkill((prev) => (prev === skillName ? null : skillName));
  };

  const toggleTrajectorySkill = (skillId) => {
    const key = String(skillId);
    setSelectedTrajectoryIds((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((id) => id !== key) : prev;
      }
      return [...prev.slice(-5), key];
    });
  };

  return (
    <DashboardLayout
      title="Performance & Readiness Analytics"
      subtitle="Interactive multi-chart exploration across skills, domains, assessments, and curriculum alignment"
    >
      {loading ? (
        <LoadingState message="Building analytics visualizations..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadAnalytics} />
      ) : !dashboard?.job_role_id ? (
        <div className="sp-card p-8 text-center text-sm text-[#475569]">
          Select a career goal in onboarding or My Career to generate skill analytics.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Row 1: Radar Proficiency + Skill Gap Bar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 sp-card p-6 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">Skill Proficiency Radar</h2>
                  <p className="text-xs text-[#475569]">
                    Click any vertex or label to sync across all charts
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {simulationResult.items.length > 8 && (
                    <button
                      type="button"
                      onClick={() => setRadarScope((s) => (s === 'top8' ? 'all' : 'top8'))}
                      className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[11px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF] cursor-pointer"
                    >
                      {radarScope === 'top8' ? `All (${simulationResult.items.length})` : 'Top 8'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setRadarShowStudent((v) => !v || !radarShowBenchmark)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      radarShowStudent
                        ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] line-through'
                    }`}
                  >
                    You
                  </button>
                  <button
                    type="button"
                    onClick={() => setRadarShowBenchmark((v) => !v || !radarShowStudent)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      radarShowBenchmark
                        ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] line-through'
                    }`}
                  >
                    Target
                  </button>
                </div>
              </div>

              {radarData.length === 0 ? (
                <div className="h-80 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-xs text-[#64748B]">
                  No skill benchmark data available yet.
                </div>
              ) : (
                <div className="h-80 select-none">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart
                      data={radarData}
                      onClick={(state) => toggleSkillSelection(state?.activePayload?.[0]?.payload?.skill)}
                      style={{ cursor: 'pointer' }}
                    >
                      <PolarGrid stroke="#DBEAFE" />
                      <PolarAngleAxis
                        dataKey="skill"
                        tick={({ x, y, payload, textAnchor }) => {
                          const isSelected = payload.value === selectedSkill;
                          return (
                            <text
                              x={x}
                              y={y}
                              textAnchor={textAnchor}
                              fill={isSelected ? '#1D4ED8' : '#334155'}
                              fontSize={11}
                              fontWeight={isSelected ? 700 : 500}
                              style={{ cursor: 'pointer' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSkillSelection(payload.value);
                              }}
                            >
                              {truncateLabel(payload.value, 14)}
                            </text>
                          );
                        }}
                      />
                      <PolarRadiusAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 10 }} />
                      {radarShowBenchmark && (
                        <Radar
                          name="Industry Benchmark"
                          dataKey="industryBenchmark"
                          stroke="#93C5FD"
                          fill="#DBEAFE"
                          fillOpacity={0.3}
                        />
                      )}
                      {radarShowStudent && (
                        <Radar
                          name="Your Score"
                          dataKey="simulatedScore"
                          stroke="#2563EB"
                          fill="#2563EB"
                          fillOpacity={0.38}
                          dot={{ r: 3.5, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                          activeDot={{ r: 6, fill: '#1D4ED8' }}
                        />
                      )}
                      <Tooltip content={<SkillComparisonTooltip />} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 sp-card p-6 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">Skill Gap Magnitude</h2>
                  <p className="text-xs text-[#475569]">
                    Click a bar to inspect &amp; run What-If readiness simulation
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setGapOnlyGaps((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      gapOnlyGaps
                        ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                        : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#475569]'
                    }`}
                  >
                    Gaps Only
                  </button>
                  <select
                    value={gapSort}
                    onChange={(e) => setGapSort(e.target.value)}
                    aria-label="Sort skill gap magnitude"
                    className="px-2 py-1 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[11px] font-semibold text-[#0F172A] cursor-pointer"
                  >
                    <option value="gap_desc">Largest Gap</option>
                    <option value="gap_asc">Smallest Gap</option>
                    <option value="alpha">A – Z</option>
                  </select>
                </div>
              </div>

              {gapData.length === 0 ? (
                <div className="h-80 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col items-center justify-center gap-2 text-xs text-[#64748B]">
                  <p>All role skills currently meet target benchmarks.</p>
                  {gapOnlyGaps && (
                    <button
                      type="button"
                      onClick={() => setGapOnlyGaps(false)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#DBEAFE] text-[#1D4ED8] font-semibold cursor-pointer"
                    >
                      Show All Skills
                    </button>
                  )}
                </div>
              ) : (
                <div className="h-80 select-none">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={gapData}
                      layout="vertical"
                      margin={{ left: 10, right: 20 }}
                      onClick={(state) => toggleSkillSelection(state?.activePayload?.[0]?.payload?.skill)}
                      onMouseMove={(state) => setHoveredSkill(state?.activePayload?.[0]?.payload?.skill || null)}
                      onMouseLeave={() => setHoveredSkill(null)}
                      style={{ cursor: 'pointer' }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="shortSkill"
                        width={130}
                        tick={{ fill: '#0F172A', fontSize: 11 }}
                      />
                      <Tooltip content={<SkillComparisonTooltip />} cursor={{ fill: '#EFF6FF', opacity: 0.65 }} />
                      <ReferenceLine x={15} stroke="#93C5FD" strokeDasharray="3 3" />
                      <Bar dataKey="simulatedGap" name="Skill Gap (pts)" radius={[0, 6, 6, 0]}>
                        {gapData.map((entry) => {
                          const isSelected = selectedSkill === entry.skill;
                          const isFocused = (!hoveredSkill && !selectedSkill) || hoveredSkill === entry.skill || isSelected;
                          return (
                            <Cell
                              key={entry.skill}
                              fill={isSelected ? '#1D4ED8' : TIER_COLORS[entry.simulatedClassification] || '#1D4ED8'}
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
              )}
            </div>
          </div>

          {/* Synchronized Skill Inspector & What-If Simulator */}
          <SkillInspectorPanel
            selectedItem={selectedSkillItem}
            simulationResult={simulationResult}
            onSimulateSkill={(skillName, score) =>
              setSimulatedScores((prev) => ({ ...prev, [skillName]: score }))
            }
            onResetSkill={(skillName) =>
              setSimulatedScores((prev) => {
                const next = { ...prev };
                delete next[skillName];
                return next;
              })
            }
            onResetAll={() => setSimulatedScores({})}
            onClearSelection={() => setSelectedSkill(null)}
            quickSuggestions={gapData}
            onSelectSkillName={toggleSkillSelection}
          />

          {/* Row 2: Student vs Industry Grouped Comparison */}
          <div className="sp-card p-6 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">Student vs Industry Benchmark Comparison</h2>
                <p className="text-xs text-[#475569]">
                  Side-by-side proficiency comparison across all skills required for {dashboard.job_role_title}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'all', label: 'All Skills' },
                  { id: 'gaps', label: 'Priority Gaps' },
                  { id: 'covered', label: 'In Curriculum' },
                  { id: 'uncovered', label: 'Outside Curriculum' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setComparisonFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      comparisonFilter === tab.id
                        ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCompShowStudent((v) => !v || !compShowBenchmark)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer ${
                    compShowStudent
                      ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] line-through'
                  }`}
                >
                  Student Score
                </button>
                <button
                  type="button"
                  onClick={() => setCompShowBenchmark((v) => !v || !compShowStudent)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer ${
                    compShowBenchmark
                      ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] line-through'
                  }`}
                >
                  Benchmark
                </button>
              </div>
            </div>

            {comparisonData.length === 0 ? (
              <div className="h-72 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col items-center justify-center gap-2 text-xs text-[#64748B]">
                <p>No skills match the selected category filter.</p>
                <button
                  type="button"
                  onClick={() => setComparisonFilter('all')}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#DBEAFE] text-[#1D4ED8] font-semibold cursor-pointer"
                >
                  Show All Skills
                </button>
              </div>
            ) : (
              <div className="h-72 select-none">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={comparisonData}
                    margin={{ top: 8, right: 16, left: -12, bottom: 28 }}
                    onClick={(state) => toggleSkillSelection(state?.activePayload?.[0]?.payload?.skill)}
                    onMouseMove={(state) => setHoveredSkill(state?.activePayload?.[0]?.payload?.skill || null)}
                    onMouseLeave={() => setHoveredSkill(null)}
                    style={{ cursor: 'pointer' }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="shortSkill"
                      tick={{ fill: '#475569', fontSize: 11 }}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                      height={55}
                    />
                    <YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} />
                    <Tooltip content={<SkillComparisonTooltip />} cursor={{ fill: '#EFF6FF', opacity: 0.65 }} />
                    {avgBenchmark !== null && compShowBenchmark && (
                      <ReferenceLine
                        y={avgBenchmark}
                        stroke="#64748B"
                        strokeDasharray="4 4"
                        label={{
                          value: `Avg Benchmark ${avgBenchmark}%`,
                          position: 'insideTopRight',
                          fill: '#64748B',
                          fontSize: 10,
                        }}
                      />
                    )}
                    {compShowStudent && (
                      <Bar dataKey="simulatedScore" name="Student Score" fill="#2563EB" radius={[6, 6, 0, 0]}>
                        {comparisonData.map((entry) => {
                          const isSelected = selectedSkill === entry.skill;
                          const isFocused =
                            (!hoveredSkill && !selectedSkill) || hoveredSkill === entry.skill || isSelected;
                          return (
                            <Cell
                              key={entry.skill}
                              fill={entry.isSimulated ? '#1D4ED8' : '#2563EB'}
                              fillOpacity={isFocused ? 1 : 0.4}
                              stroke={isSelected ? '#0F172A' : 'none'}
                              strokeWidth={isSelected ? 1.5 : 0}
                            />
                          );
                        })}
                      </Bar>
                    )}
                    {compShowBenchmark && (
                      <Bar dataKey="industryBenchmark" name="Industry Benchmark" fill="#93C5FD" radius={[6, 6, 0, 0]}>
                        {comparisonData.map((entry) => {
                          const isFocused =
                            (!hoveredSkill && !selectedSkill) ||
                            hoveredSkill === entry.skill ||
                            selectedSkill === entry.skill;
                          return (
                            <Cell
                              key={entry.skill}
                              fill="#93C5FD"
                              fillOpacity={isFocused ? 0.95 : 0.35}
                            />
                          );
                        })}
                      </Bar>
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Row 3: Domain Competency Distribution + Assessment Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 sp-card p-6 space-y-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">Domain-Wise Competency Distribution</h2>
                <p className="text-xs text-[#475569]">
                  Click a domain bar to inspect proficiency against the 75% benchmark
                </p>
              </div>
              <div className="h-72 select-none">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dashboard.domain_performance}
                    margin={{ bottom: 28 }}
                    onClick={(state) => {
                      const clicked = state?.activePayload?.[0]?.payload;
                      if (clicked?.domain) {
                        setSelectedDomain((prev) => (prev?.domain === clicked.domain ? null : clicked));
                      }
                    }}
                    onMouseMove={(state) => setHoveredDomain(state?.activePayload?.[0]?.payload?.domain || null)}
                    onMouseLeave={() => setHoveredDomain(null)}
                    style={{ cursor: 'pointer' }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="domain"
                      tick={{ fill: '#475569', fontSize: 10 }}
                      interval={0}
                      angle={-10}
                      textAnchor="end"
                      height={54}
                    />
                    <YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} />
                    <Tooltip
                      content={<SimpleMetricTooltip unit="%" hint="Click bar to inspect domain" />}
                      cursor={{ fill: '#EFF6FF', opacity: 0.65 }}
                    />
                    <ReferenceLine y={75} stroke="#93C5FD" strokeDasharray="4 4" />
                    <Bar dataKey="score" name="Domain Score" fill="#2563EB" radius={[6, 6, 0, 0]}>
                      {dashboard.domain_performance.map((entry) => {
                        const isSelected = selectedDomain?.domain === entry.domain;
                        const isFocused =
                          (!hoveredDomain && !selectedDomain) || hoveredDomain === entry.domain || isSelected;
                        return (
                          <Cell
                            key={entry.domain}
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
              {selectedDomain && (
                <div className="p-3 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-[#0F172A]">{selectedDomain.domain}</p>
                    <p className="text-[#475569]">
                      Current score: <strong className="text-[#1D4ED8]">{Math.round(selectedDomain.score)}%</strong>{' '}
                      ({selectedDomain.score >= 75 ? 'Exceeds 75% benchmark' : `${Math.round(75 - selectedDomain.score)} pts below 75% target`})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDomain(null)}
                    className="px-2 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[11px] font-semibold text-[#64748B] cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 sp-card p-6 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">Assessment Performance Over Time</h2>
                  <p className="text-xs text-[#475569]">
                    Hover or click any attempt to inspect score, date, and accuracy
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={trendTarget}
                    onChange={(e) => setTrendTarget(Number(e.target.value))}
                    aria-label="Target benchmark line"
                    className="px-2 py-1 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[11px] font-semibold text-[#0F172A] cursor-pointer"
                  >
                    <option value={70}>Target: 70%</option>
                    <option value={75}>Target: 75%</option>
                    <option value={80}>Target: 80%</option>
                    <option value={90}>Target: 90%</option>
                  </select>
                  <div className="inline-flex rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-0.5">
                    <button
                      type="button"
                      onClick={() => setTrendMode('area')}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                        trendMode === 'area' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#475569]'
                      }`}
                    >
                      Area
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrendMode('line')}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                        trendMode === 'line' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#475569]'
                      }`}
                    >
                      Line
                    </button>
                  </div>
                </div>
              </div>
              {dashboard.assessment_trend.length === 0 ? (
                <div className="h-72 flex items-center justify-center rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B]">
                  Complete at least one diagnostic assessment to visualize your progress trend.
                </div>
              ) : (
                <>
                  <div className="h-72 select-none">
                    <ResponsiveContainer width="100%" height="100%">
                      {trendMode === 'line' ? (
                        <LineChart
                          data={dashboard.assessment_trend}
                          onClick={(state) => {
                            const clicked = state?.activePayload?.[0]?.payload;
                            if (clicked) setSelectedAttempt(clicked);
                          }}
                          style={{ cursor: 'pointer' }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="attempt" tick={{ fill: '#475569', fontSize: 11 }} />
                          <YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} />
                          <Tooltip content={<AssessmentTrendTooltip />} />
                          <ReferenceLine
                            y={trendTarget}
                            stroke="#64748B"
                            strokeDasharray="4 4"
                            label={{ value: `${trendTarget}% Goal`, position: 'insideTopRight', fill: '#64748B', fontSize: 10 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="score"
                            name="Assessment Score"
                            stroke="#2563EB"
                            strokeWidth={2.5}
                            dot={{ r: 4, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                            activeDot={{ r: 6, fill: '#1D4ED8' }}
                          />
                          {dashboard.assessment_trend.length > 3 && (
                            <Brush dataKey="attempt" height={20} stroke="#93C5FD" fill="#EFF6FF" />
                          )}
                        </LineChart>
                      ) : (
                        <AreaChart
                          data={dashboard.assessment_trend}
                          onClick={(state) => {
                            const clicked = state?.activePayload?.[0]?.payload;
                            if (clicked) setSelectedAttempt(clicked);
                          }}
                          style={{ cursor: 'pointer' }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="attempt" tick={{ fill: '#475569', fontSize: 11 }} />
                          <YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} />
                          <Tooltip content={<AssessmentTrendTooltip />} />
                          <ReferenceLine
                            y={trendTarget}
                            stroke="#64748B"
                            strokeDasharray="4 4"
                            label={{ value: `${trendTarget}% Goal`, position: 'insideTopRight', fill: '#64748B', fontSize: 10 }}
                          />
                          <Area
                            type="monotone"
                            dataKey="score"
                            name="Assessment Score (%)"
                            stroke="#2563EB"
                            fill="#DBEAFE"
                            strokeWidth={2.5}
                            dot={{ r: 4, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                            activeDot={{ r: 6, fill: '#1D4ED8' }}
                          />
                          {dashboard.assessment_trend.length > 3 && (
                            <Brush dataKey="attempt" height={20} stroke="#93C5FD" fill="#EFF6FF" />
                          )}
                        </AreaChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                  {selectedAttempt && (
                    <div className="p-3 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-[#0F172A]">
                          {selectedAttempt.attempt} {selectedAttempt.date ? `(${selectedAttempt.date})` : ''} ·{' '}
                          <span className="text-[#1D4ED8]">{Math.round(selectedAttempt.score * 10) / 10}%</span>
                        </p>
                        <p className="text-[#475569]">
                          {selectedAttempt.job_role_title}
                          {selectedAttempt.total_questions > 0
                            ? ` · ${selectedAttempt.correct_answers}/${selectedAttempt.total_questions} correct`
                            : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedAttempt(null)}
                        className="px-2 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[11px] font-semibold text-[#64748B] cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Row 4: Curriculum Alignment & Learning Goal Completion */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 sp-card p-6 space-y-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">Curriculum Coverage vs Mastery</h2>
                <p className="text-xs text-[#475569]">
                  Click a bar to drill down into the matching role skills
                </p>
              </div>
              <div className="h-64 select-none">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={curriculumChartData}
                    onClick={(state) => {
                      const cat = state?.activePayload?.[0]?.payload?.category;
                      if (cat) {
                        setSelectedCurriculumBucket((prev) => (prev === cat ? null : cat));
                      }
                    }}
                    onMouseMove={(state) =>
                      setHoveredCurriculumBucket(state?.activePayload?.[0]?.payload?.category || null)
                    }
                    onMouseLeave={() => setHoveredCurriculumBucket(null)}
                    style={{ cursor: 'pointer' }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="category" tick={{ fill: '#475569', fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 11 }} />
                    <Tooltip
                      content={<SimpleMetricTooltip unit=" skills" hint="Click bar to view skills" />}
                      cursor={{ fill: '#EFF6FF', opacity: 0.65 }}
                    />
                    <Bar dataKey="count" name="Skill Count" fill="#3B82F6" radius={[6, 6, 0, 0]}>
                      {curriculumChartData.map((entry) => {
                        const isSelected = selectedCurriculumBucket === entry.category;
                        const isFocused =
                          (!hoveredCurriculumBucket && !selectedCurriculumBucket) ||
                          hoveredCurriculumBucket === entry.category ||
                          isSelected;
                        return (
                          <Cell
                            key={entry.category}
                            fill={isSelected ? '#1D4ED8' : '#3B82F6'}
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

              {selectedCurriculumBucket && (
                <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0F172A]">
                      {selectedCurriculumBucket} ({curriculumBucketSkills.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedCurriculumBucket(null)}
                      className="text-[11px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      Hide
                    </button>
                  </div>
                  {curriculumBucketSkills.length === 0 ? (
                    <p className="text-xs text-[#475569]">No skills in this category yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {curriculumBucketSkills.map((sk) => (
                        <button
                          key={sk.skill_id}
                          type="button"
                          onClick={() => toggleSkillSelection(sk.skill_name)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#DBEAFE] text-[11px] font-semibold text-[#0F172A] hover:border-[#2563EB] cursor-pointer"
                        >
                          {sk.skill_name} ({Math.round(sk.student_score)}%)
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 sp-card p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">Learning Goal Progress</h2>
                <p className="text-xs text-[#475569]">Overall completion across personalized roadmap milestones</p>
              </div>
              <div className="p-4 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] space-y-2">
                <div className="flex justify-between text-sm font-bold text-[#0F172A]">
                  <span>Roadmap Completion</span>
                  <span className="text-[#1D4ED8]">{dashboard.roadmap_completion_percentage.toFixed(1)}%</span>
                </div>
                <div className="h-3 rounded-full bg-white border border-[#DBEAFE] overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB]"
                    style={{ width: `${dashboard.roadmap_completion_percentage}%` }}
                  />
                </div>
              </div>
              <div className="space-y-2.5">
                {dashboard.immediate_roadmap_tasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => toggleSkillSelection(task.skill_name)}
                    className="w-full text-left space-y-1 p-2 -mx-2 rounded-lg hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                  >
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-[#0F172A] truncate pr-2">{task.skill_name}</span>
                      <span className="text-[#1D4ED8] font-bold">{task.progress_percentage}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EFF6FF] overflow-hidden">
                      <div className="h-full bg-[#3B82F6]" style={{ width: `${task.progress_percentage}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Row 5: Skill Development Trajectory (Interactive Multi-Line Graph + Toggle Cards) */}
          {skillProgress.length > 0 && (
            <div className="sp-card p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">Skill Development Trajectory</h2>
                  <p className="text-xs text-[#475569]">
                    Click skill cards below to toggle their progression lines on the graph
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedTrajectoryIds(skillProgress.slice(0, 4).map((s) => String(s.skill_id)))
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[11px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF] cursor-pointer"
                  >
                    Top 4
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const sorted = [...skillProgress]
                        .sort((a, b) => b.delta_from_first - a.delta_from_first)
                        .slice(0, 4);
                      setSelectedTrajectoryIds(sorted.map((s) => String(s.skill_id)));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[11px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF] cursor-pointer"
                  >
                    Most Improved
                  </button>
                </div>
              </div>

              {trajectoryChartData.length > 0 && (
                <div className="h-64 w-full select-none">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trajectoryChartData} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="step" tick={{ fill: '#475569', fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} />
                      <Tooltip content={<TrajectoryTooltip />} />
                      <ReferenceLine y={75} stroke="#93C5FD" strokeDasharray="4 4" />
                      {activeTrajectorySeries.map((series, idx) => (
                        <Line
                          key={series.skill_id}
                          type="monotone"
                          dataKey={series.skill_name}
                          stroke={TRAJECTORY_COLORS[idx % TRAJECTORY_COLORS.length]}
                          strokeWidth={2.5}
                          dot={{ r: 4.5, stroke: '#FFFFFF', strokeWidth: 1.5 }}
                          activeDot={{ r: 6.5 }}
                          connectNulls
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {skillProgress.map((sp) => {
                  const idKey = String(sp.skill_id);
                  const activeIndex = activeTrajectorySeries.findIndex((s) => String(s.skill_id) === idKey);
                  const isPlotted = activeIndex !== -1;
                  const lineColor = isPlotted
                    ? TRAJECTORY_COLORS[activeIndex % TRAJECTORY_COLORS.length]
                    : '#CBD5E1';
                  return (
                    <button
                      key={sp.skill_id}
                      type="button"
                      onClick={() => toggleTrajectorySkill(sp.skill_id)}
                      className={`text-left p-4 rounded-xl border space-y-1.5 transition-all cursor-pointer ${
                        isPlotted
                          ? 'bg-[#EFF6FF] border-[#93C5FD] shadow-xs'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#93C5FD]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: lineColor }}
                          />
                          <span className="truncate">{sp.skill_name}</span>
                        </span>
                        <span className="text-xs font-extrabold text-[#1D4ED8]">{Math.round(sp.latest_score)}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white overflow-hidden">
                        <div
                          className="h-full"
                          style={{
                            width: `${sp.latest_score}%`,
                            backgroundColor: isPlotted ? lineColor : '#94A3B8',
                          }}
                        />
                      </div>
                      <p className="text-[11px] text-[#64748B]">
                        {sp.points.length} check-in(s) ·{' '}
                        {sp.delta_from_first >= 0
                          ? `+${sp.delta_from_first.toFixed(1)}% change`
                          : `${sp.delta_from_first.toFixed(1)}% change`}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
