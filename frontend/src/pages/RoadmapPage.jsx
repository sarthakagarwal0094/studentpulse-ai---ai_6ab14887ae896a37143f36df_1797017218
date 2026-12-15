import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Compass, ExternalLink, RefreshCw, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { ErrorBanner, LoadingState, SuccessBanner } from '../components/StatusStates';
import { DashboardLayout } from '../layouts/DashboardLayout';

const HORIZONS = [
  { id: 'all', label: 'All Milestones' },
  { id: 'immediate', label: 'Immediate Priorities' },
  { id: 'short_term', label: 'Short-Term Goals' },
  { id: 'medium_term', label: 'Medium-Term Goals' },
  { id: 'long_term', label: 'Long-Term Maintenance' },
];

export function RoadmapPage() {
  const [roadmap, setRoadmap] = useState(null);
  const [draftProgress, setDraftProgress] = useState({});
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [activeHorizon, setActiveHorizon] = useState('all');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadRoadmap = useCallback(async (regenerate = false) => {
    if (regenerate) setRegenerating(true);
    else setLoading(true);
    setError('');
    try {
      const data = await api.getRoadmap(regenerate);
      setRoadmap(data);
      setDraftProgress({});
      if (regenerate) setSuccess('Learning roadmap refreshed using your latest skill gaps and curriculum data.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRegenerating(false);
    }
  }, []);

  useEffect(() => {
    loadRoadmap(false);
  }, [loadRoadmap]);

  const handleTaskUpdate = async (taskId, payload) => {
    setError('');
    try {
      const updatedTask = await api.updateRoadmapTask(taskId, payload);
      setDraftProgress((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
      setRoadmap((prev) => {
        if (!prev) return prev;
        const tasks = prev.tasks.map((t) => (t.id === taskId ? updatedTask : t));
        const completedCount = tasks.filter((t) => t.status === 'completed').length;
        const pct = tasks.length ? Math.round((completedCount / tasks.length) * 1000) / 10 : 0;
        return {
          ...prev,
          tasks,
          completed_tasks: completedCount,
          completion_percentage: pct,
        };
      });
    } catch (err) {
      setError(err.message);
    }
  };

  const commitSliderProgress = (task) => {
    const draft = draftProgress[task.id];
    if (draft !== undefined && draft !== task.progress_percentage) {
      handleTaskUpdate(task.id, { progress_percentage: draft });
    }
  };

  const remainingHours =
    roadmap?.tasks
      .filter((t) => t.status !== 'completed')
      .reduce((acc, t) => acc + Math.max(0, t.estimated_hours * (1 - (t.progress_percentage || 0) / 100)), 0) || 0;

  const filteredTasks =
    roadmap?.tasks.filter((t) => activeHorizon === 'all' || t.horizon === activeHorizon) || [];

  return (
    <DashboardLayout
      title="Personalized Learning Roadmap"
      subtitle="Gap-prioritized action plan connecting your coursework and independent industry mastery"
    >
      {loading ? (
        <LoadingState message="Building your personalized learning roadmap..." />
      ) : error && !roadmap ? (
        <ErrorBanner message={error} onRetry={() => loadRoadmap(false)} />
      ) : (
        <div className="space-y-6">
          <ErrorBanner message={error} />
          <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

          {/* Header Summary */}
          <div className="sp-card p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] shrink-0">
                  <Compass className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A]">{roadmap.title}</h2>
                  <p className="text-xs text-[#475569] mt-0.5">
                    {roadmap.completed_tasks} of {roadmap.total_tasks} milestones completed ({roadmap.completion_percentage}%)
                    {' · '}~{Math.round(remainingHours)} study hours remaining
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={regenerating}
                onClick={() => loadRoadmap(true)}
                className="px-4 py-2.5 rounded-xl sp-btn-secondary text-xs font-semibold inline-flex items-center gap-2 shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${regenerating ? 'animate-spin' : ''}`} />
                <span>{regenerating ? 'Refreshing...' : 'Recalculate from Latest Gaps'}</span>
              </button>
            </div>

            <div className="h-2.5 rounded-full bg-[#EFF6FF] overflow-hidden">
              <div
                className="h-full bg-[#2563EB] transition-all duration-300"
                style={{ width: `${roadmap.completion_percentage}%` }}
              />
            </div>

            {roadmap.ai_overview && (
              <div className="p-4 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-start gap-3">
                <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <p className="text-sm text-[#0F172A] leading-relaxed">{roadmap.ai_overview}</p>
              </div>
            )}
          </div>

          {/* Horizon Filter Pills */}
          <div className="flex flex-wrap gap-2">
            {HORIZONS.map((h) => {
              const count =
                h.id === 'all'
                  ? roadmap.tasks.length
                  : roadmap.tasks.filter((t) => t.horizon === h.id).length;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setActiveHorizon(h.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    activeHorizon === h.id
                      ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                      : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-[#EFF6FF]'
                  }`}
                >
                  {h.label} ({count})
                </button>
              );
            })}
          </div>

          {/* Roadmap Tasks */}
          <div className="space-y-4">
            {filteredTasks.length === 0 ? (
              <div className="sp-card p-8 text-center text-sm text-[#475569]">
                No learning milestones in this horizon category.
              </div>
            ) : (
              filteredTasks.map((task) => {
                const isDone = task.status === 'completed';
                return (
                  <div
                    key={task.id}
                    className={`sp-card p-6 space-y-4 transition-all ${
                      isDone ? 'bg-[#F8FAFC] border-[#DBEAFE]' : 'bg-white'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-[11px] font-bold uppercase">
                            {task.horizon.replace('_', ' ')}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-[#0F172A] text-[11px] font-semibold capitalize">
                            Priority: {task.priority}
                          </span>
                          <span className="text-xs font-semibold text-[#475569]">
                            {task.covered_by_curriculum ? 'Supported by Coursework' : 'Outside Current Curriculum'}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-[#0F172A]">{task.title}</h3>
                        <p className="text-xs sm:text-sm text-[#475569]">{task.description}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={task.status}
                          onChange={(e) => handleTaskUpdate(task.id, { status: e.target.value })}
                          className="px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                        >
                          <option value="pending">Pending</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            handleTaskUpdate(task.id, { status: isDone ? 'pending' : 'completed' })
                          }
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                            isDone ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'sp-btn-primary'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{isDone ? 'Completed' : 'Mark Complete'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Progress Bar & Hours */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                      <div className="sm:col-span-8 space-y-1">
                        <div className="flex justify-between text-xs text-[#475569]">
                          <span>
                            Proficiency Target: {Math.round(task.current_proficiency)}% &rarr;{' '}
                            {Math.round(task.target_proficiency)}%
                          </span>
                          <span className="font-semibold text-[#1D4ED8]">
                            {draftProgress[task.id] ?? task.progress_percentage}% task progress
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={draftProgress[task.id] ?? task.progress_percentage}
                          onChange={(e) =>
                            setDraftProgress((prev) => ({ ...prev, [task.id]: Number(e.target.value) }))
                          }
                          onPointerUp={() => commitSliderProgress(task)}
                          onKeyUp={() => commitSliderProgress(task)}
                          onBlur={() => commitSliderProgress(task)}
                          className="w-full accent-[#2563EB] cursor-pointer"
                          aria-label={`Progress for ${task.title}`}
                        />
                      </div>
                      <div className="sm:col-span-4 flex sm:justify-end items-center gap-1.5 text-xs font-semibold text-[#475569]">
                        <Clock className="w-4 h-4 text-[#2563EB]" />
                        <span>Estimated {task.estimated_hours} hours</span>
                      </div>
                    </div>

                    {/* Activities & Resources */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E2E8F0]">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">
                          Recommended Activities
                        </p>
                        <ul className="space-y-1.5 text-xs text-[#334155]">
                          {task.activities.map((act, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] mt-1.5 shrink-0" />
                              <span>{act}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">
                          Curated Learning Resources
                        </p>
                        {task.resources.length === 0 ? (
                          <p className="text-xs text-[#64748B]">Practice directly via diagnostic drills.</p>
                        ) : (
                          <div className="space-y-1.5">
                            {task.resources.map((res, rIdx) => (
                              <a
                                key={rIdx}
                                href={res.url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-between p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#93C5FD] text-xs transition-colors"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#0F172A] truncate">{res.title}</p>
                                  <p className="text-[11px] text-[#64748B]">
                                    {res.provider} · {res.estimated_hours}h · {res.is_free ? 'Free' : 'Paid'}
                                  </p>
                                </div>
                                <ExternalLink className="w-3.5 h-3.5 text-[#2563EB] shrink-0 ml-2" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
