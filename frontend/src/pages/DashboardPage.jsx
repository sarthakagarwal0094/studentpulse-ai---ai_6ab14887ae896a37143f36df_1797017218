import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Award,
  BookOpenCheck,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  FolderGit2,
  Layers,
  Mic,
  Target,
  UserCog,
} from 'lucide-react';
import { api } from '../api/client';
import { InteractiveSkillGraph } from '../components/InteractiveCharts';
import { EmptyState, ErrorBanner, LoadingState } from '../components/StatusStates';
import { DashboardLayout } from '../layouts/DashboardLayout';

export function DashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [selectedSkill, setSelectedSkill] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.dashboardAnalytics();
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <DashboardLayout
      title="Career Readiness Overview"
      subtitle="Live skill benchmarking, curriculum alignment, and personalized learning milestones"
    >
      {loading ? (
        <LoadingState message="Calculating your career readiness and curriculum alignment..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadDashboard} />
      ) : !data?.job_role_id ? (
        <EmptyState
          icon={Briefcase}
          title="Select a target career goal to unlock your dashboard"
          description="Complete your academic onboarding or choose a career role to view benchmarks, skill gaps, and curriculum coverage."
          actionLabel="Complete Onboarding"
          onAction={() => navigate('/onboarding')}
        />
      ) : (
        <div className="space-y-6">
          {/* 1. Welcome Banner + Quick Actions */}
          <div className="sp-card p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-semibold text-[#1D4ED8]">
                <span>{data.program_name || 'Academic Profile'}</span>
                {data.current_semester && <span>· Semester {data.current_semester}</span>}
              </div>
              <h2 className="text-2xl font-bold text-[#0F172A]">Welcome back, {data.student_name}</h2>
              <p className="text-sm text-[#475569]">
                Target Role: <span className="font-semibold text-[#0F172A]">{data.job_role_title}</span> · Benchmarked
                against {data.total_competencies_catalog} competencies across {data.core_domains_count} core domains.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Link
                to="/assessment"
                className="px-4 py-2.5 rounded-xl sp-btn-primary text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>{data.assessments_completed > 0 ? 'Retake Assessment' : 'Take Assessment'}</span>
              </Link>
              <Link
                to="/curriculum"
                className="px-4 py-2.5 rounded-xl sp-btn-secondary text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <BookOpenCheck className="w-4 h-4" />
                <span>Career Alignment</span>
              </Link>
              <Link
                to="/mock-interview"
                className="px-4 py-2.5 rounded-xl sp-btn-secondary text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <Mic className="w-4 h-4" />
                <span>Mock Interview</span>
              </Link>
              <Link
                to="/exam-marks"
                className="px-4 py-2.5 rounded-xl sp-btn-secondary text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <Award className="w-4 h-4" />
                <span>Exam Marks</span>
              </Link>
              <Link
                to="/projects"
                className="px-4 py-2.5 rounded-xl sp-btn-secondary text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <FolderGit2 className="w-4 h-4" />
                <span>Project Judge</span>
              </Link>
              <Link
                to="/profile"
                className="px-3.5 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] text-xs sm:text-sm font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors inline-flex items-center gap-1.5"
              >
                <UserCog className="w-4 h-4" />
                <span>Academic Profile</span>
              </Link>
            </div>
          </div>

          {/* Prompt to take first diagnostic assessment if none completed yet */}
          {data.assessments_completed === 0 && (
            <div className="sp-card-tint p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-[#0F172A]">
                  Complete your first diagnostic skill assessment to measure verified proficiency
                </p>
                <p className="text-xs text-[#475569] mt-0.5">
                  Curriculum alignment is active now ({data.curriculum_coverage_score.toFixed(1)}% covered by your
                  courses). Take an assessment to calculate your real skill scores and gaps.
                </p>
              </div>
              <Link
                to="/assessment"
                className="px-4 py-2 rounded-xl sp-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <span>Start Diagnostic</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* 2. Top KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sp-card p-5 flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-[#EFF6FF] border-4 border-[#DBEAFE] flex items-center justify-center shrink-0">
                <span className="text-base font-extrabold text-[#1D4ED8]">
                  {Math.round(data.career_readiness_score)}%
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Career Readiness</p>
                <p className="text-lg font-bold text-[#0F172A] mt-0.5">
                  {data.career_readiness_score.toFixed(1)}%
                </p>
                <p className="text-xs text-[#475569]">Weighted benchmark attainment</p>
              </div>
            </div>

            <div className="sp-card p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Curriculum Alignment</p>
                <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB]">
                  <BookOpenCheck className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-2">
                {data.curriculum_coverage_score.toFixed(1)}%
              </p>
              <p className="text-xs text-[#475569] mt-1">Career skills covered by courses</p>
            </div>

            <div className="sp-card p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Skills to Improve</p>
                <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB]">
                  <Layers className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-2">{data.skills_to_improve}</p>
              <p className="text-xs text-[#475569] mt-1">
                {data.strong_skills_count} skills currently at Strong level
              </p>
            </div>

            <div className="sp-card p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Roadmap Progress</p>
                <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB]">
                  <Compass className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-[#0F172A] mt-2">
                {data.roadmap_completion_percentage.toFixed(0)}%
              </p>
              <p className="text-xs text-[#475569] mt-1">{data.assessments_completed} diagnostic(s) completed</p>
            </div>
          </div>

          {/* 3. Industry Benchmark Chart + Skill Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 sp-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">Industry Benchmark Comparison</h3>
                  <p className="text-xs text-[#475569]">
                    Your verified scores compared against {data.job_role_title} industry expectations
                  </p>
                </div>
                <Link
                  to="/skill-analysis"
                  className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1"
                >
                  <span>Full Analysis</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <InteractiveSkillGraph
                items={data.skill_comparison}
                defaultMode="comparison"
                defaultLimit={8}
                heightClass="h-72"
                selectedSkill={selectedSkill}
                onSelectSkill={setSelectedSkill}
                showSearch
              />
            </div>

            {/* Strongest & Weakest Skills */}
            <div className="lg:col-span-4 space-y-4">
              <div className="sp-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F172A]">Strongest Skills</h3>
                  <Target className="w-4 h-4 text-[#2563EB]" />
                </div>
                {data.strongest_skills.length === 0 ? (
                  <p className="text-xs text-[#64748B]">
                    Take a diagnostic assessment to identify your strongest skills.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.strongest_skills.map((s) => {
                      const isSelected = selectedSkill === s.skill_name;
                      return (
                        <button
                          key={s.skill_name}
                          type="button"
                          onClick={() =>
                            setSelectedSkill((prev) => (prev === s.skill_name ? null : s.skill_name))
                          }
                          className={`w-full text-left space-y-1 p-2 -mx-2 rounded-lg transition-colors cursor-pointer ${
                            isSelected ? 'bg-[#EFF6FF] ring-1 ring-[#93C5FD]' : 'hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex justify-between text-xs font-medium">
                            <span className="text-[#0F172A]">{s.skill_name}</span>
                            <span className="font-bold text-[#1D4ED8]">{Math.round(s.score)}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-[#EFF6FF] overflow-hidden">
                            <div className="h-full bg-[#2563EB] rounded-full" style={{ width: `${s.score}%` }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="sp-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F172A]">Priority Skill Gaps</h3>
                  <Activity className="w-4 h-4 text-[#1D4ED8]" />
                </div>
                {data.weakest_skills.length === 0 ? (
                  <p className="text-xs text-[#64748B]">All target role skills currently meet benchmarks.</p>
                ) : (
                  <div className="space-y-2">
                    {data.weakest_skills.map((s) => {
                      const isSelected = selectedSkill === s.skill_name;
                      return (
                        <button
                          key={s.skill_name}
                          type="button"
                          onClick={() =>
                            setSelectedSkill((prev) => (prev === s.skill_name ? null : s.skill_name))
                          }
                          className={`w-full text-left flex items-center justify-between px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#EFF6FF] border-[#2563EB]'
                              : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#93C5FD]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0F172A] truncate">{s.skill_name}</p>
                            <p className="text-[11px] text-[#64748B]">
                              Score {Math.round(s.score)}% vs {Math.round(s.benchmark)}%
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] text-[11px] font-bold text-[#1D4ED8]">
                            -{Math.round(s.gap)} pts
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4. Immediate Learning Roadmap + Recent Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 sp-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">Immediate Learning Priorities</h3>
                  <p className="text-xs text-[#475569]">Top roadmap milestones sequenced by gap impact</p>
                </div>
                <Link
                  to="/roadmap"
                  className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1"
                >
                  <span>Open Roadmap</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {data.immediate_roadmap_tasks.length === 0 ? (
                <p className="text-sm text-[#475569]">No immediate roadmap actions pending.</p>
              ) : (
                <div className="space-y-3">
                  {data.immediate_roadmap_tasks.map((task) => (
                    <div
                      key={task.id}
                      className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-[#DBEAFE] text-[#1D4ED8] text-[11px] font-bold uppercase">
                            {task.priority}
                          </span>
                          <span className="text-xs font-semibold text-[#475569]">{task.skill_name}</span>
                        </div>
                        <p className="text-sm font-semibold text-[#0F172A]">{task.title}</p>
                        <p className="text-xs text-[#475569]">{task.estimated_hours} hrs estimated</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-white border border-[#DBEAFE] text-xs font-semibold text-[#0F172A] capitalize shrink-0">
                        {task.status.replace('_', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 sp-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#0F172A]">Recent Activity</h3>
                <Link to="/analytics" className="text-xs font-semibold text-[#2563EB] hover:underline">
                  View Analytics
                </Link>
              </div>

              {data.recent_activity.length === 0 ? (
                <div className="p-5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] text-xs text-[#475569] space-y-2">
                  <p className="font-semibold text-[#0F172A]">No assessment or milestone logs yet</p>
                  <p>Take your first skill assessment or mark a roadmap task complete to track activity here.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.recent_activity.map((act, idx) => (
                    <div key={idx} className="flex items-start gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                      <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0F172A]">{act.title}</p>
                        <p className="text-xs text-[#475569] mt-0.5">{act.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
