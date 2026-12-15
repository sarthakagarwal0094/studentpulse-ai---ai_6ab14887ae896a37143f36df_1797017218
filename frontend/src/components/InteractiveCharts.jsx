import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  Filter,
  Radar as RadarIcon,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import {
  filterAndSortSkills,
  normalizeSkillComparisonItems,
  simulateReadinessChange,
  truncateLabel,
} from '../utils/chartHelpers';

const TIER_COLORS = {
  Strong: '#3B82F6',
  Developing: '#2563EB',
  'Needs Improvement': '#1E3A8A',
};

const TIER_BADGE_CLASSES = {
  Strong: 'bg-[#DBEAFE] text-[#1D4ED8]',
  Developing: 'bg-[#EFF6FF] border border-[#93C5FD] text-[#2563EB]',
  'Needs Improvement': 'bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A]',
};

export function ClassificationPill({ classification }) {
  const cls = TIER_BADGE_CLASSES[classification] || TIER_BADGE_CLASSES['Needs Improvement'];
  return (
    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${cls}`}>
      {classification}
    </span>
  );
}

/**
 * Custom styled Recharts tooltip for simple bar/area/line metrics across the app.
 */
export function SimpleMetricTooltip({ active, payload, label, unit = '', hint = '' }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  const title = label || row?.name || row?.skill || row?.domain || row?.subject_name || row?.ext || '';

  return (
    <div className="rounded-xl bg-white border border-[#DBEAFE] shadow-lg px-3.5 py-2.5 text-xs max-w-xs space-y-1.5">
      {title && <p className="font-bold text-[#0F172A] leading-snug">{title}</p>}
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey || entry.name} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[#475569]">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: entry.color || '#2563EB' }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-bold text-[#0F172A]">
              {typeof entry.value === 'number' ? Math.round(entry.value * 10) / 10 : entry.value}
              {unit}
            </span>
          </div>
        ))}
      </div>
      {hint && <p className="text-[10px] font-medium text-[#2563EB] pt-0.5 border-t border-[#F1F5F9]">{hint}</p>}
    </div>
  );
}

/**
 * Rich custom tooltip for skill benchmark/gap/radar charts.
 */
export function SkillComparisonTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  const activeScore = item.isSimulated ? item.simulatedScore : item.studentScore;
  const activeGap = item.isSimulated ? item.simulatedGap : item.gap;
  const activeClass = item.isSimulated ? item.simulatedClassification : item.classification;

  return (
    <div className="rounded-xl bg-white border border-[#DBEAFE] shadow-lg px-3.5 py-3 text-xs min-w-[215px] space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-bold text-[#0F172A] leading-snug">{item.skill}</p>
          {item.category && <p className="text-[10px] text-[#64748B]">{item.category}</p>}
        </div>
        <ClassificationPill classification={activeClass} />
      </div>

      <div className="space-y-1 pt-1 border-t border-[#F1F5F9]">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[#475569]">
            {item.isSimulated ? 'Simulated Score' : 'Your Score'}
          </span>
          <span className="font-extrabold text-[#2563EB]">{Math.round(activeScore)}%</span>
        </div>
        {item.isSimulated && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-[#64748B]">Actual Score</span>
            <span className="font-semibold text-[#475569]">{Math.round(item.studentScore)}%</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[#475569]">Industry Benchmark</span>
          <span className="font-bold text-[#0F172A]">{Math.round(item.industryBenchmark)}%</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[#475569]">Skill Gap</span>
          <span className="font-bold text-[#1D4ED8]">
            {activeGap > 0 ? `-${Math.round(activeGap)} pts` : 'Benchmark Met'}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#F1F5F9] text-[10px]">
        <span className="text-[#64748B]">
          {item.coveredByCurriculum ? 'In Curriculum' : 'Outside Curriculum'}
        </span>
        <span className="font-semibold text-[#2563EB]">Click to inspect &amp; simulate</span>
      </div>
    </div>
  );
}

/**
 * Shared Selected Skill Inspector + What-If Readiness Simulator panel.
 */
export function SkillInspectorPanel({
  selectedItem,
  simulationResult,
  onSimulateSkill,
  onResetSkill,
  onResetAll,
  onClearSelection,
  quickSuggestions = [],
  onSelectSkillName,
}) {
  if (!selectedItem) {
    return (
      <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-xs text-[#475569]">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
          <span>
            Click any bar or chart point to inspect skill details and test <strong className="text-[#0F172A]">What-If</strong> readiness projections.
          </span>
        </div>
        {quickSuggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#64748B]">Quick inspect:</span>
            {quickSuggestions.slice(0, 3).map((sk) => (
              <button
                key={sk.skill}
                type="button"
                onClick={() => onSelectSkillName?.(sk.skill)}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#DBEAFE] text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
              >
                {truncateLabel(sk.skill, 18)}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const sliderValue = selectedItem.simulatedScore ?? selectedItem.studentScore;
  const activeGap = selectedItem.isSimulated ? selectedItem.simulatedGap : selectedItem.gap;
  const activeClassification = selectedItem.isSimulated
    ? selectedItem.simulatedClassification
    : selectedItem.classification;

  return (
    <div className="rounded-xl bg-[#EFF6FF]/70 border border-[#DBEAFE] p-4 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-bold text-[#0F172A]">{selectedItem.skill}</h4>
          <ClassificationPill classification={activeClassification} />
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#DBEAFE] text-[11px] font-semibold text-[#475569]">
            <BookOpenCheck className="w-3 h-3 text-[#2563EB]" />
            <span>{selectedItem.coveredByCurriculum ? 'Covered by Curriculum' : 'Outside Curriculum'}</span>
          </span>
          {selectedItem.isSimulated && (
            <span className="px-2 py-0.5 rounded-md bg-[#DBEAFE] text-[11px] font-bold text-[#1D4ED8]">
              Simulated
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {simulationResult?.overriddenCount > 0 && (
            <button
              type="button"
              onClick={onResetAll}
              className="px-2.5 py-1 rounded-lg bg-white border border-[#CBD5E1] text-[11px] font-semibold text-[#475569] hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset All ({simulationResult.overriddenCount})</span>
            </button>
          )}
          {onClearSelection && (
            <button
              type="button"
              onClick={onClearSelection}
              className="px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Metrics + What-If Slider */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-5 grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
              {selectedItem.isSimulated ? 'Simulated' : 'Your Score'}
            </p>
            <p className="text-base font-extrabold text-[#2563EB] mt-0.5">{Math.round(sliderValue)}%</p>
            {selectedItem.isSimulated && (
              <p className="text-[10px] text-[#64748B]">Actual: {Math.round(selectedItem.studentScore)}%</p>
            )}
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Benchmark</p>
            <p className="text-base font-extrabold text-[#0F172A] mt-0.5">
              {Math.round(selectedItem.industryBenchmark)}%
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Gap</p>
            <p className="text-base font-extrabold text-[#1D4ED8] mt-0.5">
              {activeGap > 0 ? `-${Math.round(activeGap)}` : '0'} pts
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-xl border border-[#DBEAFE] p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#0F172A] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>What-If Score Simulator</span>
            </span>
            <div className="flex items-center gap-2">
              {simulationResult && simulationResult.overriddenCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#DBEAFE] text-[11px] font-bold text-[#1D4ED8]">
                  Projected Readiness: {simulationResult.simulatedReadiness.toFixed(1)}% (
                  {simulationResult.delta >= 0 ? `+${simulationResult.delta.toFixed(1)}` : simulationResult.delta.toFixed(1)}%)
                </span>
              )}
              <button
                type="button"
                onClick={() => onSimulateSkill?.(selectedItem.skill, selectedItem.industryBenchmark)}
                className="px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
              >
                Match Benchmark
              </button>
              {selectedItem.isSimulated && (
                <button
                  type="button"
                  onClick={() => onResetSkill?.(selectedItem.skill)}
                  className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-semibold text-[#475569] cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(sliderValue)}
              onChange={(e) => onSimulateSkill?.(selectedItem.skill, Number(e.target.value))}
              aria-label={`Simulate score for ${selectedItem.skill}`}
              className="flex-1 accent-[#2563EB] cursor-pointer"
            />
            <span className="w-11 text-right text-xs font-extrabold text-[#1D4ED8]">
              {Math.round(sliderValue)}%
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
            <span className="text-[#64748B]">
              Drag the slider to preview how improving <strong className="text-[#0F172A]">{selectedItem.skill}</strong> impacts your readiness.
            </span>
            <div className="flex items-center gap-3">
              <Link
                to="/assessment"
                className="font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1"
              >
                <span>Practice Skill</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
              <Link
                to="/roadmap"
                className="font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
              >
                <span>Open Roadmap</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive multi-mode skill chart supporting Comparison Bar, Gap Magnitude Bar,
 * and Radar views, live filtering/sorting, series toggling, hover focus, click inspection,
 * and What-If readiness simulation.
 */
export function InteractiveSkillGraph({
  items = [],
  defaultMode = 'comparison',
  defaultLimit = null,
  heightClass = 'h-80',
  selectedSkill: controlledSelectedSkill,
  onSelectSkill,
  activeFilter: controlledFilter,
  onFilterChange,
  showInspector = true,
  allowModeSwitch = true,
  allowTopToggle = true,
  showSearch = false,
}) {
  const [chartMode, setChartMode] = useState(defaultMode); // comparison | gap | radar
  const [internalFilter, setInternalFilter] = useState('all');
  const [sortBy, setSortBy] = useState('default');
  const [showAllItems, setShowAllItems] = useState(defaultLimit === null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showStudentSeries, setShowStudentSeries] = useState(true);
  const [showBenchmarkSeries, setShowBenchmarkSeries] = useState(true);
  const [hoveredSkill, setHoveredSkill] = useState(null);
  const [internalSelectedSkill, setInternalSelectedSkill] = useState(null);
  const [simulatedScores, setSimulatedScores] = useState({});

  const activeFilter = controlledFilter !== undefined ? controlledFilter : internalFilter;
  const setActiveFilter = (next) => {
    if (onFilterChange) onFilterChange(next);
    if (controlledFilter === undefined) setInternalFilter(next);
  };

  const selectedSkillName =
    controlledSelectedSkill !== undefined ? controlledSelectedSkill : internalSelectedSkill;

  const handleSelectSkill = (skillName) => {
    const next = selectedSkillName === skillName ? null : skillName;
    if (onSelectSkill) onSelectSkill(next);
    if (controlledSelectedSkill === undefined) setInternalSelectedSkill(next);
  };

  const normalizedItems = useMemo(() => normalizeSkillComparisonItems(items), [items]);
  const simulationResult = useMemo(
    () => simulateReadinessChange(normalizedItems, simulatedScores),
    [normalizedItems, simulatedScores]
  );

  const visibleItems = useMemo(() => {
    const limit = allowTopToggle && !showAllItems && defaultLimit ? defaultLimit : null;
    return filterAndSortSkills(simulationResult.items, {
      filter: activeFilter,
      sortBy,
      limit,
      search: searchTerm,
    });
  }, [simulationResult.items, activeFilter, sortBy, showAllItems, defaultLimit, allowTopToggle, searchTerm]);

  const selectedItem = useMemo(
    () => simulationResult.items.find((item) => item.skill === selectedSkillName) || null,
    [simulationResult.items, selectedSkillName]
  );

  const filterCounts = useMemo(() => {
    const counts = {
      all: simulationResult.items.length,
      gaps: 0,
      Strong: 0,
      Developing: 0,
      'Needs Improvement': 0,
    };
    for (const item of simulationResult.items) {
      if (item.gap > 0) counts.gaps += 1;
      if (counts[item.classification] !== undefined) counts[item.classification] += 1;
    }
    return counts;
  }, [simulationResult.items]);

  const handleChartClick = (chartState) => {
    const clickedRow = chartState?.activePayload?.[0]?.payload;
    if (clickedRow?.skill) {
      handleSelectSkill(clickedRow.skill);
    }
  };

  const handleSimulateSkill = (skillName, score) => {
    setSimulatedScores((prev) => ({ ...prev, [skillName]: score }));
  };

  const handleResetSkill = (skillName) => {
    setSimulatedScores((prev) => {
      const next = { ...prev };
      delete next[skillName];
      return next;
    });
  };

  const handleResetAll = () => setSimulatedScores({});

  const avgBenchmark = useMemo(() => {
    if (visibleItems.length === 0) return null;
    const sum = visibleItems.reduce((acc, i) => acc + i.industryBenchmark, 0);
    return Math.round(sum / visibleItems.length);
  }, [visibleItems]);

  const activeDataKeyScore = 'simulatedScore';
  const activeDataKeyGap = 'simulatedGap';

  return (
    <div className="space-y-4">
      {/* Interactive Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `All (${filterCounts.all})` },
            { id: 'gaps', label: `Priority Gaps (${filterCounts.gaps})` },
            { id: 'Strong', label: `Strong (${filterCounts.Strong})` },
            { id: 'Developing', label: `Developing (${filterCounts.Developing})` },
            { id: 'Needs Improvement', label: `Needs Focus (${filterCounts['Needs Improvement']})` },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setActiveFilter(pill.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                activeFilter === pill.id
                  ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:bg-[#EFF6FF]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {/* Mode, Sort, Scope & Series Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {showSearch && (
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter skills..."
              aria-label="Filter skills in graph"
              className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-xs text-[#0F172A] w-32 focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
          )}

          <div className="inline-flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-[#64748B]" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort skills"
              className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[11px] font-semibold text-[#0F172A] focus:outline-none focus:border-[#2563EB] cursor-pointer"
            >
              <option value="default">Sort: Priority</option>
              <option value="gap_desc">Largest Gap</option>
              <option value="score_desc">Highest Score</option>
              <option value="score_asc">Lowest Score</option>
              <option value="benchmark_desc">Highest Target</option>
              <option value="alpha">A – Z</option>
            </select>
          </div>

          {allowTopToggle && defaultLimit && normalizedItems.length > defaultLimit && (
            <button
              type="button"
              onClick={() => setShowAllItems((v) => !v)}
              className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[11px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF] cursor-pointer"
            >
              {showAllItems ? `Show Top ${defaultLimit}` : `Show All (${normalizedItems.length})`}
            </button>
          )}

          {allowModeSwitch && (
            <div className="inline-flex rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-0.5">
              <button
                type="button"
                onClick={() => setChartMode('comparison')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  chartMode === 'comparison' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#475569]'
                }`}
              >
                <BarChart3 className="w-3 h-3" />
                <span>Compare</span>
              </button>
              <button
                type="button"
                onClick={() => setChartMode('gap')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  chartMode === 'gap' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#475569]'
                }`}
              >
                <TrendingUp className="w-3 h-3" />
                <span>Gaps</span>
              </button>
              <button
                type="button"
                onClick={() => setChartMode('radar')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  chartMode === 'radar' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#475569]'
                }`}
              >
                <RadarIcon className="w-3 h-3" />
                <span>Radar</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Series Legend + Simulation Banner */}
      {chartMode !== 'gap' && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowStudentSeries((v) => !v || !showBenchmarkSeries)}
              className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                showStudentSeries
                  ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] line-through'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB]" />
              <span>Your Score</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBenchmarkSeries((v) => !v || !showStudentSeries)}
              className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                showBenchmarkSeries
                  ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] line-through'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-sm bg-[#93C5FD]" />
              <span>Industry Benchmark</span>
            </button>
          </div>

          {simulationResult.overriddenCount > 0 && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-[11px] font-bold">
              <span>
                What-If Readiness: {simulationResult.simulatedReadiness.toFixed(1)}% (
                {simulationResult.delta >= 0 ? `+${simulationResult.delta.toFixed(1)}` : simulationResult.delta.toFixed(1)}%)
              </span>
              <button
                type="button"
                onClick={handleResetAll}
                className="underline hover:text-[#1E3A8A] cursor-pointer"
              >
                Reset
              </button>
            </div>
          )}
        </div>
      )}

      {/* Chart Canvas */}
      {visibleItems.length === 0 ? (
        <div className="h-64 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col items-center justify-center gap-2 text-xs text-[#64748B]">
          <p>
            {normalizedItems.length === 0
              ? 'No skill benchmark data available yet.'
              : 'No skills match the selected filter.'}
          </p>
          {normalizedItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveFilter('all');
                setSearchTerm('');
              }}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#DBEAFE] text-[#1D4ED8] font-semibold cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div
          className={`${chartMode === 'gap' ? '' : heightClass} w-full select-none`}
          style={
            chartMode === 'gap'
              ? { height: `${Math.min(540, Math.max(288, visibleItems.length * 34))}px` }
              : undefined
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'radar' ? (
              <RadarChart
                data={visibleItems}
                onClick={handleChartClick}
                style={{ cursor: 'pointer' }}
              >
                <PolarGrid stroke="#DBEAFE" />
                <PolarAngleAxis
                  dataKey="skill"
                  tick={(props) => {
                    const { x, y, payload, textAnchor } = props;
                    const isSelected = payload.value === selectedSkillName;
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
                          handleSelectSkill(payload.value);
                        }}
                      >
                        {truncateLabel(payload.value, 15)}
                      </text>
                    );
                  }}
                />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 10 }} />
                {showBenchmarkSeries && (
                  <Radar
                    name="Industry Benchmark"
                    dataKey="industryBenchmark"
                    stroke="#93C5FD"
                    fill="#DBEAFE"
                    fillOpacity={0.32}
                  />
                )}
                {showStudentSeries && (
                  <Radar
                    name="Your Score"
                    dataKey={activeDataKeyScore}
                    stroke="#2563EB"
                    fill="#2563EB"
                    fillOpacity={0.38}
                    dot={{ r: 3.5, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    activeDot={{ r: 6, fill: '#1D4ED8' }}
                  />
                )}
                <Tooltip content={<SkillComparisonTooltip />} />
              </RadarChart>
            ) : chartMode === 'gap' ? (
              <BarChart
                data={visibleItems}
                layout="vertical"
                margin={{ top: 6, right: 24, left: 12, bottom: 6 }}
                onClick={handleChartClick}
                onMouseMove={(state) => setHoveredSkill(state?.activePayload?.[0]?.payload?.skill || null)}
                onMouseLeave={() => setHoveredSkill(null)}
                style={{ cursor: 'pointer' }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="shortSkill"
                  width={132}
                  tick={{ fill: '#0F172A', fontSize: 11 }}
                />
                <Tooltip content={<SkillComparisonTooltip />} cursor={{ fill: '#EFF6FF', opacity: 0.65 }} />
                <ReferenceLine x={15} stroke="#93C5FD" strokeDasharray="3 3" />
                <Bar dataKey={activeDataKeyGap} name="Skill Gap (pts)" radius={[0, 6, 6, 0]} maxBarSize={24}>
                  {visibleItems.map((entry) => {
                    const isFocused =
                      (!hoveredSkill && !selectedSkillName) ||
                      hoveredSkill === entry.skill ||
                      selectedSkillName === entry.skill;
                    const tier = entry.isSimulated ? entry.simulatedClassification : entry.classification;
                    return (
                      <Cell
                        key={entry.skill}
                        fill={selectedSkillName === entry.skill ? '#1D4ED8' : TIER_COLORS[tier] || '#2563EB'}
                        fillOpacity={isFocused ? 1 : 0.4}
                        stroke={selectedSkillName === entry.skill ? '#0F172A' : 'none'}
                        strokeWidth={selectedSkillName === entry.skill ? 1.5 : 0}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            ) : (
              <BarChart
                data={visibleItems}
                margin={{ top: 8, right: 16, left: -12, bottom: 26 }}
                onClick={handleChartClick}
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
                  height={54}
                />
                <YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip content={<SkillComparisonTooltip />} cursor={{ fill: '#EFF6FF', opacity: 0.65 }} />
                {avgBenchmark !== null && showBenchmarkSeries && (
                  <ReferenceLine
                    y={avgBenchmark}
                    stroke="#64748B"
                    strokeDasharray="4 4"
                    label={{
                      value: `Avg Target ${avgBenchmark}%`,
                      position: 'insideTopRight',
                      fill: '#64748B',
                      fontSize: 10,
                    }}
                  />
                )}
                {showStudentSeries && (
                  <Bar
                    dataKey={activeDataKeyScore}
                    name="Your Score"
                    fill="#2563EB"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  >
                    {visibleItems.map((entry) => {
                      const isSelected = selectedSkillName === entry.skill;
                      const isFocused =
                        (!hoveredSkill && !selectedSkillName) ||
                        hoveredSkill === entry.skill ||
                        isSelected;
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
                {showBenchmarkSeries && (
                  <Bar
                    dataKey="industryBenchmark"
                    name="Industry Benchmark"
                    fill="#93C5FD"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  >
                    {visibleItems.map((entry) => {
                      const isFocused =
                        (!hoveredSkill && !selectedSkillName) ||
                        hoveredSkill === entry.skill ||
                        selectedSkillName === entry.skill;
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
            )}
          </ResponsiveContainer>
        </div>
      )}

      {/* Interactive Inspector & What-If Simulator */}
      {showInspector && (
        <SkillInspectorPanel
          selectedItem={selectedItem}
          simulationResult={simulationResult}
          onSimulateSkill={handleSimulateSkill}
          onResetSkill={handleResetSkill}
          onResetAll={handleResetAll}
          onClearSelection={() => handleSelectSkill(selectedSkillName)}
          quickSuggestions={visibleItems}
          onSelectSkillName={handleSelectSkill}
        />
      )}
    </div>
  );
}
