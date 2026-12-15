import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { api } from '../api/client';
import { ErrorBanner, LoadingState, SuccessBanner } from '../components/StatusStates';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';

const PAGE_SIZE = 18;

export function CareerExplorerPage() {
  const { profile, refreshProfile } = useAuth();
  const [categories, setCategories] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [roles, setRoles] = useState([]);
  const [selectedRoleDetail, setSelectedRoleDetail] = useState(null);

  const [domains, setDomains] = useState([]);
  const [activeDomainId, setActiveDomainId] = useState('');
  const [compSearch, setCompSearch] = useState('');
  const [explorerMode, setExplorerMode] = useState('catalog'); // catalog | role_benchmarks
  const [compOffset, setCompOffset] = useState(0);
  const [competenciesData, setCompetenciesData] = useState({ total: 0, items: [] });
  const [roleBenchmarksData, setRoleBenchmarksData] = useState({ total: 0, items: [] });

  const [loading, setLoading] = useState(true);
  const [savingGoal, setSavingGoal] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [cats, doms] = await Promise.all([api.careerCategories(), api.competencyDomains()]);
        if (!active) return;
        setCategories(cats);
        setDomains(doms);
        setSelectedCategoryId((prev) => prev || profile?.career_category_id || cats[0]?.id || '');
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [profile?.career_category_id]);

  useEffect(() => {
    if (!selectedCategoryId) return;
    let active = true;
    api
      .jobRoles(selectedCategoryId)
      .then((data) => {
        if (!active) return;
        setRoles(data);
        const preferred =
          data.find((r) => r.id === profile?.job_role_id)?.id || data[0]?.id || '';
        if (preferred) {
          api.jobRoleDetail(preferred).then((det) => active && setSelectedRoleDetail(det));
        } else {
          setSelectedRoleDetail(null);
        }
      })
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [selectedCategoryId, profile?.job_role_id]);

  useEffect(() => {
    setCompOffset(0);
  }, [activeDomainId, compSearch, explorerMode, selectedRoleDetail?.id]);

  useEffect(() => {
    let active = true;
    if (explorerMode === 'catalog') {
      api
        .competencies({
          domainId: activeDomainId || undefined,
          search: compSearch || undefined,
          limit: PAGE_SIZE,
          offset: compOffset,
        })
        .then((res) => active && setCompetenciesData(res))
        .catch((err) => active && setError(err.message));
    } else if (selectedRoleDetail?.id) {
      api
        .competencyBenchmarks({
          jobRoleId: selectedRoleDetail.id,
          domainId: activeDomainId || undefined,
          limit: PAGE_SIZE,
          offset: compOffset,
        })
        .then((res) => active && setRoleBenchmarksData(res))
        .catch((err) => active && setError(err.message));
    }
    return () => {
      active = false;
    };
  }, [activeDomainId, compSearch, compOffset, explorerMode, selectedRoleDetail?.id]);

  const handleSelectRole = async (roleId) => {
    try {
      const detail = await api.jobRoleDetail(roleId);
      setSelectedRoleDetail(detail);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSetCareerGoal = async (roleId) => {
    setSavingGoal(true);
    setError('');
    setSuccess('');
    try {
      await api.updateProfile({ job_role_id: roleId });
      await refreshProfile();
      setSuccess('Target career role updated. Your skill requirements and curriculum alignment are refreshed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingGoal(false);
    }
  };

  return (
    <DashboardLayout
      title="Career Intelligence & Industry Benchmarks"
      subtitle="Explore database-driven job roles, required skills, and 450+ benchmark competencies"
    >
      {loading ? (
        <LoadingState message="Loading career categories and industry benchmarks..." />
      ) : (
        <div className="space-y-6">
          <ErrorBanner message={error} />
          <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

          {/* Category Tabs */}
          <div className="sp-card p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#0F172A]">Career Categories</h2>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = cat.id === selectedCategoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
              {/* Role List */}
              <div className="lg:col-span-5 space-y-2.5">
                {roles.map((r) => {
                  const isCurrentGoal = profile?.job_role_id === r.id;
                  const isInspected = selectedRoleDetail?.id === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleSelectRole(r.id)}
                      className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                        isInspected
                          ? 'bg-[#EFF6FF] border-[#2563EB]'
                          : 'bg-white border-[#E2E8F0] hover:border-[#93C5FD]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#0F172A]">{r.title}</span>
                        {isCurrentGoal && (
                          <span className="px-2 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-[10px] font-bold">
                            Active Goal
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#475569] mt-1 line-clamp-2">{r.description}</p>
                      <p className="text-[11px] font-semibold text-[#1D4ED8] mt-2">
                        {r.skill_count} industry skills · {r.demand_outlook}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Selected Role Skill Benchmarks */}
              <div className="lg:col-span-7">
                {selectedRoleDetail ? (
                  <div className="p-6 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div>
                        <span className="text-xs font-semibold text-[#1D4ED8]">
                          {selectedRoleDetail.category_name}
                        </span>
                        <h3 className="text-xl font-bold text-[#0F172A] mt-0.5">{selectedRoleDetail.title}</h3>
                        <p className="text-xs text-[#475569] mt-1">{selectedRoleDetail.description}</p>
                      </div>
                      {profile?.job_role_id === selectedRoleDetail.id ? (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Current Target Role</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={savingGoal}
                          onClick={() => handleSetCareerGoal(selectedRoleDetail.id)}
                          className="px-4 py-2 rounded-xl sp-btn-primary text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          {savingGoal ? 'Updating...' : 'Set as Target Role'}
                        </button>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                        Required Industry Skills &amp; Benchmarks
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {selectedRoleDetail.skills.map((sk) => (
                          <div key={sk.skill_id} className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#0F172A]">{sk.name}</span>
                              <span className="px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#DBEAFE] text-[11px] font-bold text-[#1D4ED8]">
                                {sk.industry_benchmark_score}/100
                              </span>
                            </div>
                            <p className="text-[11px] text-[#64748B] mt-1">
                              {sk.skill_category} · Weight {sk.importance_weight}x · {sk.is_core ? 'Core' : 'Supporting'}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-center text-sm text-[#475569]">
                    Select a job role to inspect its required skills and benchmarks.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 450+ Industry Competency Benchmark Explorer */}
          <div className="sp-card p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-[#2563EB]" />
                  <h2 className="text-base font-bold text-[#0F172A]">
                    {explorerMode === 'catalog'
                      ? `Industry Competency Benchmark Database (${competenciesData.total} matching)`
                      : `${selectedRoleDetail?.title || 'Role'} Competency Benchmarks (${roleBenchmarksData.total} mapped)`}
                  </h2>
                </div>
                <p className="text-xs text-[#475569] mt-0.5">
                  Organized across 4 core industry domains with proficiency levels and relevance weights
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-1">
                  <button
                    type="button"
                    onClick={() => setExplorerMode('catalog')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      explorerMode === 'catalog' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#475569]'
                    }`}
                  >
                    Full Catalog (450+)
                  </button>
                  <button
                    type="button"
                    disabled={!selectedRoleDetail}
                    onClick={() => setExplorerMode('role_benchmarks')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                      explorerMode === 'role_benchmarks' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#475569]'
                    }`}
                  >
                    Role Benchmarks
                  </button>
                </div>

                {explorerMode === 'catalog' && (
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={compSearch}
                      onChange={(e) => setCompSearch(e.target.value)}
                      placeholder="Search competencies..."
                      className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs focus:outline-none focus:border-[#2563EB] focus:bg-white"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* 4 Core Domain Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <button
                type="button"
                onClick={() => setActiveDomainId('')}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  activeDomainId === ''
                    ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                }`}
              >
                <p className="text-xs font-bold">All 4 Domains</p>
                <p className="text-[11px] opacity-80">Full industry catalog</p>
              </button>
              {domains.map((dom) => (
                <button
                  key={dom.id}
                  type="button"
                  onClick={() => setActiveDomainId(dom.id)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    activeDomainId === dom.id
                      ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:bg-[#EFF6FF]'
                  }`}
                >
                  <p className="text-xs font-bold truncate">{dom.name}</p>
                  <p className="text-[11px] opacity-80">{dom.competency_count} competencies</p>
                </button>
              ))}
            </div>

            {explorerMode === 'catalog' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {competenciesData.items.map((comp) => (
                  <div key={comp.id} className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#DBEAFE] text-[10px] font-bold text-[#1D4ED8]">
                        {comp.code}
                      </span>
                      <span className="text-[11px] font-bold text-[#0F172A]">Benchmark {comp.benchmark_score}%</span>
                    </div>
                    <p className="text-xs font-bold text-[#0F172A] leading-snug">{comp.name}</p>
                    <p className="text-[11px] text-[#475569] line-clamp-2">{comp.description}</p>
                    <div className="flex items-center justify-between text-[10px] text-[#64748B] pt-1">
                      <span className="truncate">{comp.category}</span>
                      <span className="font-semibold text-[#1D4ED8] shrink-0">{comp.required_proficiency_level}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {roleBenchmarksData.items.map((bm) => (
                  <div key={bm.id} className="p-4 rounded-xl bg-[#EFF6FF]/60 border border-[#DBEAFE] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#DBEAFE] text-[10px] font-bold text-[#1D4ED8]">
                        {bm.competency_code} · {bm.priority_tier}
                      </span>
                      <span className="text-[11px] font-bold text-[#0F172A]">Expected {bm.expected_score}%</span>
                    </div>
                    <p className="text-xs font-bold text-[#0F172A] leading-snug">{bm.competency_name}</p>
                    <div className="flex items-center justify-between text-[10px] text-[#64748B] pt-1">
                      <span className="truncate">{bm.domain_name}</span>
                      {bm.skill_name && <span className="font-semibold text-[#1D4ED8] shrink-0">{bm.skill_name}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pagination Footer */}
            {(() => {
              const total = explorerMode === 'catalog' ? competenciesData.total : roleBenchmarksData.total;
              const startIdx = total === 0 ? 0 : compOffset + 1;
              const endIdx = Math.min(total, compOffset + PAGE_SIZE);
              return (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
                  <span className="text-xs text-[#64748B]">
                    Showing {startIdx}&ndash;{endIdx} of {total} benchmark records
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={compOffset === 0}
                      onClick={() => setCompOffset((o) => Math.max(0, o - PAGE_SIZE))}
                      className="px-3 py-1.5 rounded-xl sp-btn-secondary text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Previous</span>
                    </button>
                    <button
                      type="button"
                      disabled={compOffset + PAGE_SIZE >= total}
                      onClick={() => setCompOffset((o) => o + PAGE_SIZE)}
                      className="px-3 py-1.5 rounded-xl sp-btn-secondary text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
