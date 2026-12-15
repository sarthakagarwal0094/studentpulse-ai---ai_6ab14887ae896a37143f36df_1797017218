import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Plus, Save, ShieldCheck, Trash2, TrendingUp } from 'lucide-react';
import { api } from '../api/client';
import { ErrorBanner, LoadingState, SuccessBanner } from '../components/StatusStates';
import { useAuth } from '../contexts/AuthContext';
import { useAcademicOptions } from '../hooks/useAcademicOptions';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { supabase } from '../services/supabase';
import { formatShortDate } from '../utils/formatters';

export function ProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const { institutions, programs, semesters } = useAcademicOptions();
  const [roles, setRoles] = useState([]);
  const [subjectCatalog, setSubjectCatalog] = useState([]);
  const [history, setHistory] = useState([]);
  const [skillProgress, setSkillProgress] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [form, setForm] = useState({
    full_name: '',
    institution_name: '',
    program_name: '',
    specialization: '',
    current_semester: 5,
    academic_year: '',
    job_role_id: '',
  });

  const [courseForm, setCourseForm] = useState({
    subject_name: '',
    subject_code: '',
    semester: 5,
  });

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name || '',
        institution_name: profile.institution_name || '',
        program_name: profile.program_name || '',
        specialization: profile.specialization || '',
        current_semester: profile.current_semester || 5,
        academic_year: profile.academic_year || '',
        job_role_id: profile.job_role_id || '',
      });
      setCourseForm((prev) => ({
        ...prev,
        semester: profile.current_semester || 5,
      }));
    }
  }, [profile]);

  useEffect(() => {
    let active = true;
    Promise.all([api.jobRoles(), api.coursesCatalog(), api.assessmentHistory(), api.skillProgress()])
      .then(([allRoles, catalog, hist, progress]) => {
        if (!active) return;
        setRoles(allRoles);
        setSubjectCatalog(catalog);
        setHistory(hist);
        setSkillProgress(progress || []);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await api.updateProfile({
        full_name: form.full_name.trim(),
        institution_name: form.institution_name.trim(),
        program_name: form.program_name.trim(),
        specialization: form.specialization.trim() || null,
        current_semester: Number(form.current_semester),
        academic_year: form.academic_year.trim(),
        job_role_id: form.job_role_id || null,
      });
      await refreshProfile();
      setSuccess('Profile and career goal saved. Skill benchmarks and alignment updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddCourse = async (e) => {
    e.preventDefault();
    if (!courseForm.subject_name.trim()) return;
    setError('');
    setSuccess('');
    try {
      await api.addCourse({
        subject_name: courseForm.subject_name.trim(),
        subject_code: courseForm.subject_code.trim() || null,
        semester: Number(courseForm.semester) || Number(form.current_semester),
      });
      setCourseForm({ subject_name: '', subject_code: '', semester: Number(form.current_semester) });
      await refreshProfile();
      setSuccess('Course added to your academic profile.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteCourse = async (courseId) => {
    setError('');
    try {
      await api.deleteCourse(courseId);
      await refreshProfile();
      setSuccess('Course removed.');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <DashboardLayout
      title="My Academic & Career Profile"
      subtitle="Manage personal details, active semester courses, career goal, and skill development"
    >
      {loading ? (
        <LoadingState message="Loading profile details..." />
      ) : (
        <div className="space-y-6">
          <ErrorBanner message={error} />
          <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Personal & Academic Form */}
            <form onSubmit={handleSaveProfile} className="lg:col-span-7 sp-card p-6 space-y-4">
              <h2 className="text-base font-bold text-[#0F172A]">Personal &amp; Academic Details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Email</label>
                  <input
                    type="email"
                    disabled
                    value={profile?.email || ''}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-sm text-[#64748B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Institution</label>
                  <input
                    type="text"
                    list="profile-institutions-list"
                    value={form.institution_name}
                    onChange={(e) => setForm((p) => ({ ...p, institution_name: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                  />
                  <datalist id="profile-institutions-list">
                    {institutions.map((inst) => (
                      <option key={inst.id} value={inst.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Academic Program</label>
                  <input
                    type="text"
                    list="profile-programs-list"
                    value={form.program_name}
                    onChange={(e) => setForm((p) => ({ ...p, program_name: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                  />
                  <datalist id="profile-programs-list">
                    {programs.map((prog) => (
                      <option key={prog.id} value={prog.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Specialization</label>
                  <input
                    type="text"
                    value={form.specialization}
                    onChange={(e) => setForm((p) => ({ ...p, specialization: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">Semester</label>
                    <select
                      value={form.current_semester}
                      onChange={(e) => setForm((p) => ({ ...p, current_semester: Number(e.target.value) }))}
                      className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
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
                      value={form.academic_year}
                      onChange={(e) => setForm((p) => ({ ...p, academic_year: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Target Job Role</label>
                <select
                  value={form.job_role_id}
                  onChange={(e) => setForm((p) => ({ ...p, job_role_id: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="">Select a job role...</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.category_name})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving Changes...' : 'Save Profile'}</span>
              </button>
            </form>

            {/* Current Subjects */}
            <div className="lg:col-span-5 sp-card p-6 space-y-4">
              <h2 className="text-base font-bold text-[#0F172A]">
                Enrolled Subjects ({profile?.courses?.length || 0})
              </h2>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {profile?.courses?.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0F172A] truncate">{c.subject_name}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {c.subject_code ? `${c.subject_code} · ` : ''}Semester {c.semester}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCourse(c.id)}
                      className="p-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      aria-label={`Delete ${c.subject_name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddCourse} className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                <p className="text-xs font-bold text-[#334155]">Quick Add Subject</p>
                <input
                  type="text"
                  list="profile-subject-catalog"
                  required
                  value={courseForm.subject_name}
                  onChange={(e) => setCourseForm((p) => ({ ...p, subject_name: e.target.value }))}
                  placeholder="Subject name"
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                />
                <datalist id="profile-subject-catalog">
                  {subjectCatalog.map((s) => (
                    <option key={s.id} value={s.name} />
                  ))}
                </datalist>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={courseForm.subject_code}
                    onChange={(e) => setCourseForm((p) => ({ ...p, subject_code: e.target.value }))}
                    placeholder="Code"
                    className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                  />
                  <select
                    value={courseForm.semester}
                    onChange={(e) => setCourseForm((p) => ({ ...p, semester: Number(e.target.value) }))}
                    className="w-full px-2 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                  >
                    {semesters.map((s) => (
                      <option key={s.id || s.number} value={s.number}>
                        Sem {s.number}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Skill Development Tracking */}
          <div className="sp-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-[#2563EB]" />
                <h2 className="text-base font-bold text-[#0F172A]">Tracked Skill Development</h2>
              </div>
              <Link to="/analytics" className="text-xs font-semibold text-[#2563EB] hover:underline">
                View Charts &rarr;
              </Link>
            </div>
            {skillProgress.length === 0 ? (
              <p className="text-xs text-[#475569]">
                Complete your first diagnostic assessment to track proficiency growth over time.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {skillProgress.map((sp) => (
                  <div key={sp.skill_id} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F172A] truncate">{sp.skill_name}</span>
                      <span className="text-xs font-extrabold text-[#1D4ED8]">{Math.round(sp.latest_score)}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#EFF6FF] overflow-hidden">
                      <div className="h-full bg-[#2563EB]" style={{ width: `${sp.latest_score}%` }} />
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      {sp.points[sp.points.length - 1]?.proficiency_level} · {sp.points.length} assessment(s)
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Historical Assessment Records */}
          <div className="sp-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0F172A]">Historical Assessment Records</h2>
              <Link to="/assessment" className="text-xs font-semibold text-[#2563EB] hover:underline">
                Open Assessment Center &rarr;
              </Link>
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-[#475569]">No completed assessments recorded yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {history.map((item) => (
                  <div key={item.assessment_id} className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-sm font-bold text-[#0F172A]">{item.job_role_title}</p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {formatShortDate(item.started_at)} · {item.status}
                    </p>
                    {item.overall_score !== null && (
                      <p className="text-base font-extrabold text-[#1D4ED8] mt-2">
                        {item.overall_score.toFixed(1)}%
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

export function SettingsPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [sysStatus, setSysStatus] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .health()
      .then(setSysStatus)
      .catch(() => {});
  }, []);

  const handlePasswordUpdate = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Password confirmation does not match.');
      return;
    }
    if (!supabase) {
      setError('Supabase authentication is not configured.');
      return;
    }
    setUpdatingPassword(true);
    const { error: updateErr } = await supabase.auth.updateUser({ password: newPassword });
    setUpdatingPassword(false);
    if (updateErr) {
      setError(updateErr.message);
    } else {
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Account password updated securely.');
    }
  };

  const handlePasswordResetEmail = async () => {
    setError('');
    setMessage('');
    if (!supabase || !user?.email) {
      setError('Unable to send reset link right now.');
      return;
    }
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (resetErr) setError(resetErr.message);
    else setMessage(`Password reset link sent to ${user.email}.`);
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <DashboardLayout title="Account Settings" subtitle="Manage authentication security and platform integrations">
      <div className="max-w-3xl space-y-6">
        <ErrorBanner message={error} />
        <SuccessBanner message={message} onDismiss={() => setMessage('')} />

        <div className="sp-card p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">Account Security</h2>
              <p className="text-xs text-[#475569]">Signed in as {user?.email}</p>
            </div>
          </div>

          <form onSubmit={handlePasswordUpdate} className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E2E8F0]">
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">New Password</label>
              <input
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">Confirm New Password</label>
              <input
                type="password"
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap gap-3 pt-1">
              <button
                type="submit"
                disabled={updatingPassword}
                className="px-4 py-2.5 rounded-xl sp-btn-primary text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                <span>{updatingPassword ? 'Updating Password...' : 'Update Password'}</span>
              </button>
              <button
                type="button"
                onClick={handlePasswordResetEmail}
                className="px-4 py-2.5 rounded-xl sp-btn-secondary text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>Send Password Reset Email</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out Securely</span>
              </button>
            </div>
          </form>
        </div>

        <div className="sp-card p-6 space-y-3">
          <h2 className="text-base font-bold text-[#0F172A]">Connected Services Status</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <p className="font-semibold text-[#64748B]">Backend API</p>
              <p className="font-bold text-[#0F172A] mt-1">{sysStatus ? 'Connected' : 'Checking...'}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <p className="font-semibold text-[#64748B]">Supabase PostgreSQL</p>
              <p className="font-bold text-[#0F172A] mt-1">
                {sysStatus?.database_connected ? 'Connected' : 'Pending Configuration'}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <p className="font-semibold text-[#64748B]">Groq Primary AI &amp; Whisper</p>
              <p className="font-bold text-[#0F172A] mt-1">
                {sysStatus?.groq_configured
                  ? `${sysStatus.groq_model || 'openai/gpt-oss-120b'} + ${sysStatus.whisper_model || 'whisper-large-v3-turbo'}`
                  : 'Not Configured'}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <p className="font-semibold text-[#64748B]">Gemini Fallback AI</p>
              <p className="font-bold text-[#0F172A] mt-1">
                {sysStatus?.gemini_configured ? sysStatus.gemini_model || 'gemini-2.5-flash' : 'Deterministic Fallback'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
