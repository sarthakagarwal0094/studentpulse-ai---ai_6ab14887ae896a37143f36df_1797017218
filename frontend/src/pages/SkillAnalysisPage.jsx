import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpenCheck, RefreshCw, Sparkles, Target } from 'lucide-react';
import { api } from '../api/client';
import { InteractiveSkillGraph } from '../components/InteractiveCharts';
import { ErrorBanner, LoadingState } from '../components/StatusStates';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { formatShortDate } from '../utils/formatters';

function ClassificationBadge({ classification }) {
  if (classification === 'Strong') {
    return (
      <span className="px-2.5 py-1 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold">
        Strong
      </span>
    );
  }
  if (classification === 'Developing') {
    return (
      <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#93C5FD] text-[#2563EB] text-xs font-semibold">
        Developing
      </span>
    );
  }
  return (
    <span className="px-2.5 py-1 rounded-full bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold">
      Needs Improvement
    </span>
  );
}

export function SkillAnalysisPage() {
  const [analysis, setAnalysis] = useState(null);
  const [history, setHistory] = useState([]);
  const [selectedSkill, setSelectedSkill] = useState(null);
  const [activeFilter, setActiveFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const filteredTableItems = useMemo(() => {
    const items = analysis?.items || [];
    if (activeFilter === 'gaps') return items.filter((item) => item.gap > 0);
    if (activeFilter === 'Strong' || activeFilter === 'Developing' || activeFilter === 'Needs Improvement') {
      return items.filter((item) => item.classification === activeFilter);
    }
    return items;
  }, [analysis?.items, activeFilter]);

  const loadAnalysis = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [data, hist] = await Promise.all([api.skillAnalysis(), api.skillAnalysisHistory()]);
      setAnalysis(data);
      setHistory(hist);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalysis();
  }, [loadAnalysis]);

  return (
    <DashboardLayout
      title="Skill Gap Analysis Engine"
      subtitle="Deterministic comparison between your verified skill proficiency and industry benchmarks"
    >
      {loading ? (
        <LoadingState message="Running skill gap calculations..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadAnalysis} />
      ) : (
        <div className="space-y-6">
          {/* Summary Strip (clickable filters) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => setActiveFilter('all')}
              className={`text-left sp-card p-5 transition-all cursor-pointer ${
                activeFilter === 'all' ? 'ring-2 ring-[#2563EB]/30 border-[#93C5FD]' : 'hover:border-[#93C5FD]'
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Career Readiness</p>
              <p className="text-2xl font-extrabold text-[#1D4ED8] mt-1">
                {analysis.career_readiness_score.toFixed(1)}%
              </p>
              <p className="text-xs text-[#475569] mt-1">{analysis.job_role_title}</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter((prev) => (prev === 'Strong' ? 'all' : 'Strong'))}
              className={`text-left sp-card p-5 transition-all cursor-pointer ${
                activeFilter === 'Strong' ? 'ring-2 ring-[#2563EB]/30 border-[#93C5FD]' : 'hover:border-[#93C5FD]'
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Strong Skills</p>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-1">{analysis.strong_count}</p>
              <p className="text-xs text-[#475569] mt-1">Gap &le; 15 points</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter((prev) => (prev === 'Developing' ? 'all' : 'Developing'))}
              className={`text-left sp-card p-5 transition-all cursor-pointer ${
                activeFilter === 'Developing'
                  ? 'ring-2 ring-[#2563EB]/30 border-[#93C5FD]'
                  : 'hover:border-[#93C5FD]'
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Developing</p>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-1">{analysis.developing_count}</p>
              <p className="text-xs text-[#475569] mt-1">Gap 16–35 points</p>
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveFilter((prev) => (prev === 'Needs Improvement' ? 'all' : 'Needs Improvement'))
              }
              className={`text-left sp-card p-5 transition-all cursor-pointer ${
                activeFilter === 'Needs Improvement'
                  ? 'ring-2 ring-[#2563EB]/30 border-[#93C5FD]'
                  : 'hover:border-[#93C5FD]'
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Needs Improvement</p>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-1">{analysis.needs_improvement_count}</p>
              <p className="text-xs text-[#475569] mt-1">Gap &gt; 35 points</p>
            </button>
          </div>

          {/* Gemini Contextual Explanation */}
          <div className="sp-card-tint p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-white border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
                  Advisor Summary (
                  {analysis.ai_source === 'groq' || analysis.ai_source === 'groq_cache'
                    ? 'Groq GPT-OSS-120B'
                    : analysis.ai_source === 'gemini' || analysis.ai_source === 'gemini_cache'
                    ? 'Gemini 2.5 Flash Fallback'
                    : 'Deterministic Engine'}
                  )
                </p>
                <p className="text-sm text-[#0F172A] mt-1 leading-relaxed">{analysis.ai_explanation}</p>
              </div>
            </div>
            <Link
              to="/roadmap"
              className="px-4 py-2.5 rounded-xl sp-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <span>Open Learning Roadmap</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Gap Bar Chart */}
          <div className="sp-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">Skill Gap Magnitude Chart</h2>
                <p className="text-xs text-[#475569]">
                  Gap = Industry Benchmark Score &minus; Student Skill Score
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadAnalysis}
                  className="px-3 py-1.5 rounded-xl sp-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Recalculate</span>
                </button>
                <Target className="w-5 h-5 text-[#2563EB]" />
              </div>
            </div>

            <InteractiveSkillGraph
              items={analysis.items}
              defaultMode="comparison"
              heightClass="h-72"
              selectedSkill={selectedSkill}
              onSelectSkill={setSelectedSkill}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
              allowTopToggle={false}
              showSearch
            />
          </div>

          {/* Detailed Gap Table */}
          <div className="sp-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0F172A]">Detailed Skill-Wise Gap Breakdown</h2>
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <span>
                  {filteredTableItems.length} of {analysis.items.length} role skills shown
                </span>
                {activeFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setActiveFilter('all')}
                    className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Show All
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-5">Skill</th>
                    <th className="py-3 px-4 text-right">Student Score</th>
                    <th className="py-3 px-4 text-right">Industry Benchmark</th>
                    <th className="py-3 px-4 text-right">Skill Gap</th>
                    <th className="py-3 px-4">Curriculum</th>
                    <th className="py-3 px-5">Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {filteredTableItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-5 text-center text-xs text-[#64748B]">
                        No role skills match the active filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTableItems.map((item) => {
                      const isSelected = selectedSkill === item.skill_name;
                      return (
                        <tr
                          key={item.skill_id}
                          onClick={() =>
                            setSelectedSkill((prev) => (prev === item.skill_name ? null : item.skill_name))
                          }
                          className={`transition-colors cursor-pointer ${
                            isSelected ? 'bg-[#EFF6FF] ring-1 ring-inset ring-[#2563EB]' : 'hover:bg-[#EFF6FF]/50'
                          }`}
                        >
                          <td className="py-3.5 px-5">
                            <p className="font-semibold text-[#0F172A]">{item.skill_name}</p>
                            <p className="text-xs text-[#64748B]">
                              {item.skill_category} · Weight {item.importance_weight}x
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold text-[#0F172A]">
                            {Math.round(item.student_score)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold text-[#475569]">
                            {Math.round(item.industry_benchmark)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-[#1D4ED8]">
                            {item.gap > 0 ? `-${Math.round(item.gap)}` : '0'}
                          </td>
                          <td className="py-3.5 px-4">
                            {item.covered_by_curriculum ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8]">
                                <BookOpenCheck className="w-3.5 h-3.5" /> Covered
                              </span>
                            ) : (
                              <span className="text-xs text-[#64748B]">Not in courses</span>
                            )}
                          </td>
                          <td className="py-3.5 px-5">
                            <ClassificationBadge classification={item.classification} />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {history.length > 1 && (
            <div className="sp-card p-6 space-y-3">
              <h2 className="text-base font-bold text-[#0F172A]">Readiness Analysis Snapshots</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {history.slice(0, 8).map((snap) => (
                  <div key={snap.analysis_id} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-xs font-bold text-[#0F172A] truncate">{snap.job_role_title}</p>
                    <p className="text-[11px] text-[#64748B]">{formatShortDate(snap.created_at)}</p>
                    <p className="text-lg font-extrabold text-[#1D4ED8] mt-1">
                      {snap.career_readiness_score.toFixed(1)}%
                    </p>
                    <p className="text-[11px] text-[#475569]">
                      {snap.strong_count} Strong · {snap.developing_count} Dev · {snap.needs_improvement_count} Gap
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
