import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileCode2, FolderGit2, GitBranch, Search, Sparkles, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client';
import { SimpleMetricTooltip } from '../components/InteractiveCharts';
import { ErrorBanner, LoadingState, SuccessBanner } from '../components/StatusStates';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { formatShortDate } from '../utils/formatters';

export function ProjectReviewPage() {
  const { profile } = useAuth();
  const [githubUrl, setGithubUrl] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [roles, setRoles] = useState([]);
  const [projects, setProjects] = useState([]);
  const [activeProject, setActiveProject] = useState(null);

  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [extMetric, setExtMetric] = useState('count'); // count | share
  const [selectedExt, setSelectedExt] = useState(null);
  const [hoveredExt, setHoveredExt] = useState(null);

  useEffect(() => {
    if (profile?.job_role_id) {
      setSelectedRoleId((prev) => prev || profile.job_role_id);
    }
  }, [profile?.job_role_id]);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projList, allRoles] = await Promise.all([api.listEvaluatedProjects(), api.jobRoles()]);
      setProjects(projList);
      setRoles(allRoles);
      if (projList.length > 0) {
        setActiveProject(projList[0]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const handleEvaluate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!githubUrl.trim()) {
      setError('Enter a public GitHub repository URL (e.g., https://github.com/owner/repo).');
      return;
    }
    setEvaluating(true);
    try {
      const evaluated = await api.evaluateGithubProject({
        github_url: githubUrl.trim(),
        job_role_id: selectedRoleId || null,
      });
      setProjects((prev) => [evaluated, ...prev]);
      setActiveProject(evaluated);
      setGithubUrl('');
      setSuccess(`Evaluated ${evaluated.repo_owner}/${evaluated.repo_name} (${evaluated.total_files_scanned} files scanned).`);
    } catch (err) {
      setError(err.message);
    } finally {
      setEvaluating(false);
    }
  };

  const handleDelete = async (evaluationId) => {
    setError('');
    try {
      await api.deleteEvaluatedProject(evaluationId);
      const remaining = projects.filter((p) => p.id !== evaluationId);
      setProjects(remaining);
      if (activeProject?.id === evaluationId) {
        setActiveProject(remaining[0] || null);
      }
      setSuccess('Project evaluation removed.');
    } catch (err) {
      setError(err.message);
    }
  };

  const extensionChartData = useMemo(() => {
    if (!activeProject) return [];
    const entries = Object.entries(activeProject.extension_breakdown || {}).slice(0, 12);
    const total = Math.max(1, activeProject.total_files_scanned || entries.reduce((acc, [, c]) => acc + c, 0));
    return entries.map(([ext, count]) => ({
      ext,
      count,
      share: Math.round((count / total) * 1000) / 10,
    }));
  }, [activeProject]);

  return (
    <DashboardLayout
      title="GitHub Project Judge"
      subtitle="Submit a GitHub repository link to analyze README documentation, file extensions, and target career alignment"
    >
      {loading ? (
        <LoadingState message="Loading your evaluated GitHub projects..." />
      ) : (
        <div className="space-y-6">
          <ErrorBanner message={error} />
          <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

          {/* Submit GitHub Repo Form */}
          <form onSubmit={handleEvaluate} className="sp-card p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <FolderGit2 className="w-5 h-5 text-[#2563EB]" />
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">Inspect &amp; Judge a GitHub Repository</h2>
                <p className="text-xs text-[#475569]">
                  Reads your repository README.md and scans all file extensions (.py, .jsx, .sql, .java, etc.) to
                  evaluate what you built.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-6">
                <input
                  type="url"
                  required
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/username/project-repo"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
                />
              </div>
              <div className="lg:col-span-3">
                <select
                  value={selectedRoleId}
                  onChange={(e) => setSelectedRoleId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="">General Engineering</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-3">
                <button
                  type="submit"
                  disabled={evaluating}
                  className="w-full py-2.5 px-4 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Search className="w-4 h-4" />
                  <span>{evaluating ? 'Inspecting Repo...' : 'Judge Project'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Active Project Inspection Report */}
          {activeProject && (
            <div className="space-y-6">
              <div className="sp-card p-6 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold">
                        {activeProject.judgment_tier}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569]">
                        <GitBranch className="w-3.5 h-3.5" /> {activeProject.default_branch}
                      </span>
                      <span className="text-xs text-[#64748B]">
                        {activeProject.total_files_scanned} files scanned ·{' '}
                        {activeProject.readme_found ? 'README Found' : 'No README Found'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <h2 className="text-xl font-bold text-[#0F172A]">
                        {activeProject.repo_owner}/{activeProject.repo_name}
                      </h2>
                      <a
                        href={activeProject.github_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#2563EB] hover:text-[#1D4ED8]"
                        aria-label="Open on GitHub"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                    {activeProject.repo_description && (
                      <p className="text-xs sm:text-sm text-[#475569] mt-1">{activeProject.repo_description}</p>
                    )}
                  </div>

                  <div className="text-left md:text-right">
                    <p className="text-3xl font-extrabold text-[#1D4ED8]">{activeProject.project_score.toFixed(1)}%</p>
                    <p className="text-xs text-[#64748B]">
                      {activeProject.job_role_title || 'General Role'} Alignment
                    </p>
                  </div>
                </div>

                {/* 3 Deterministic Subscores */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-xs font-semibold text-[#64748B]">README &amp; Documentation</p>
                    <p className="text-xl font-extrabold text-[#0F172A] mt-1">
                      {activeProject.documentation_score.toFixed(1)}%
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-xs font-semibold text-[#64748B]">Architecture &amp; Code Footprint</p>
                    <p className="text-xl font-extrabold text-[#0F172A] mt-1">
                      {activeProject.architecture_score.toFixed(1)}%
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE]">
                    <p className="text-xs font-semibold text-[#1D4ED8]">Target Role Skill Match</p>
                    <p className="text-xl font-extrabold text-[#0F172A] mt-1">
                      {activeProject.role_alignment_score.toFixed(1)}%
                    </p>
                  </div>
                </div>

                {/* AI Summary */}
                <div className="p-4 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-start gap-3">
                  <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
                      Project Judgment ({activeProject.evaluation_source})
                    </p>
                    <p className="text-sm text-[#0F172A] mt-1 leading-relaxed">{activeProject.ai_summary}</p>
                  </div>
                </div>

                {/* Strengths & Recommendations */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                    <p className="font-bold text-[#0F172A] uppercase tracking-wider">Observed Strengths</p>
                    {activeProject.strengths.map((s, idx) => (
                      <p key={idx} className="text-[#334155]">
                        • {s}
                      </p>
                    ))}
                  </div>
                  <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                    <p className="font-bold text-[#1D4ED8] uppercase tracking-wider">Next Improvements</p>
                    {activeProject.recommendations.map((rec, idx) => (
                      <p key={idx} className="text-[#334155]">
                        • {rec}
                      </p>
                    ))}
                  </div>
                </div>
              </div>

              {/* File Extensions Chart + Stack + README Excerpt */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 sp-card p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#0F172A]">File Extension Breakdown</h3>
                      <p className="text-xs text-[#475569]">Click an extension bar to inspect count and repo share</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="inline-flex rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-0.5">
                        <button
                          type="button"
                          onClick={() => setExtMetric('count')}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                            extMetric === 'count' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#475569]'
                          }`}
                        >
                          Count
                        </button>
                        <button
                          type="button"
                          onClick={() => setExtMetric('share')}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                            extMetric === 'share' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#475569]'
                          }`}
                        >
                          Share %
                        </button>
                      </div>
                      <FileCode2 className="w-5 h-5 text-[#2563EB]" />
                    </div>
                  </div>
                  {extensionChartData.length === 0 ? (
                    <p className="text-xs text-[#64748B]">No file extensions detected in repository.</p>
                  ) : (
                    <>
                      <div className="h-64 select-none">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={extensionChartData}
                            margin={{ top: 8, right: 12, left: -12, bottom: 16 }}
                            onClick={(state) => {
                              const clicked = state?.activePayload?.[0]?.payload;
                              if (clicked?.ext) {
                                setSelectedExt((prev) => (prev?.ext === clicked.ext ? null : clicked));
                              }
                            }}
                            onMouseMove={(state) =>
                              setHoveredExt(state?.activePayload?.[0]?.payload?.ext || null)
                            }
                            onMouseLeave={() => setHoveredExt(null)}
                            style={{ cursor: 'pointer' }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                            <XAxis dataKey="ext" tick={{ fill: '#475569', fontSize: 11 }} />
                            <YAxis
                              allowDecimals={extMetric === 'share'}
                              domain={extMetric === 'share' ? [0, 100] : [0, 'auto']}
                              tick={{ fill: '#64748B', fontSize: 11 }}
                            />
                            <Tooltip
                              content={
                                <SimpleMetricTooltip
                                  unit={extMetric === 'share' ? '%' : ' files'}
                                  hint="Click bar to inspect extension"
                                />
                              }
                              cursor={{ fill: '#EFF6FF', opacity: 0.65 }}
                            />
                            <Bar
                              dataKey={extMetric}
                              name={extMetric === 'share' ? 'Codebase Share' : 'Files'}
                              fill="#2563EB"
                              radius={[6, 6, 0, 0]}
                            >
                              {extensionChartData.map((entry) => {
                                const isSelected = selectedExt?.ext === entry.ext;
                                const isFocused =
                                  (!hoveredExt && !selectedExt) || hoveredExt === entry.ext || isSelected;
                                return (
                                  <Cell
                                    key={entry.ext}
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
                      {selectedExt && (
                        <div className="p-3 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-between gap-2 text-xs">
                          <span>
                            <strong className="text-[#0F172A]">{selectedExt.ext}</strong> ·{' '}
                            <strong className="text-[#1D4ED8]">{selectedExt.count}</strong> file(s) (
                            {selectedExt.share}% of scanned files)
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedExt(null)}
                            className="text-[11px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                      Detected Stack &amp; Matched Role Skills
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {activeProject.detected_tech_stack.map((tech) => (
                        <span
                          key={tech}
                          className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-semibold text-[#1D4ED8]"
                        >
                          {tech}
                        </span>
                      ))}
                      {activeProject.matched_role_skills.map((skill) => (
                        <span
                          key={skill}
                          className="px-2.5 py-1 rounded-lg bg-[#DBEAFE] text-xs font-bold text-[#0F172A]"
                        >
                          Skill: {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6 sp-card p-6 space-y-3">
                  <h3 className="text-base font-bold text-[#0F172A]">README Content Analyzed</h3>
                  {activeProject.readme_excerpt ? (
                    <pre className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#334155] whitespace-pre-wrap max-h-80 overflow-y-auto font-sans leading-relaxed">
                      {activeProject.readme_excerpt}
                    </pre>
                  ) : (
                    <div className="p-5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569]">
                      This repository does not contain a README.md file yet. Adding documentation significantly improves
                      project clarity for technical reviewers.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Evaluated Repositories History */}
          {projects.length > 0 && (
            <div className="sp-card p-6 space-y-4">
              <h2 className="text-base font-bold text-[#0F172A]">Evaluated GitHub Projects ({projects.length})</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {projects.map((proj) => (
                  <div
                    key={proj.id}
                    className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                      activeProject?.id === proj.id
                        ? 'bg-[#EFF6FF] border-[#2563EB]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveProject(proj)}
                          className="text-sm font-bold text-[#0F172A] hover:text-[#1D4ED8] text-left truncate cursor-pointer"
                        >
                          {proj.repo_owner}/{proj.repo_name}
                        </button>
                        <span className="px-2 py-0.5 rounded-md bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold shrink-0">
                          {proj.project_score.toFixed(0)}%
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-1">
                        {formatShortDate(proj.created_at)} · {proj.total_files_scanned} files
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0]">
                      <button
                        type="button"
                        onClick={() => setActiveProject(proj)}
                        className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        Inspect Report
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(proj.id)}
                        className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                        aria-label={`Delete ${proj.repo_name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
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
