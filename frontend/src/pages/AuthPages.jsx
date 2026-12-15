import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, KeyRound, Mail, UserPlus } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { ErrorBanner, SetupConfigAlert, SuccessBanner } from '../components/StatusStates';
import { useAuth } from '../contexts/AuthContext';
import { useAcademicOptions } from '../hooks/useAcademicOptions';
import { isSupabaseConfigured, supabase } from '../services/supabase';
import { isValidEmail } from '../utils/formatters';

function AuthShell({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="bg-white border-b border-[#E2E8F0] px-4 sm:px-8 h-16 flex items-center justify-between">
        <BrandLogo to="/" />
        <Link to="/" className="text-sm font-medium text-[#475569] hover:text-[#0F172A]">
          Back to Home
        </Link>
      </header>
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md sp-card p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">{title}</h1>
            <p className="text-sm text-[#475569] mt-1">{subtitle}</p>
          </div>
          {!isSupabaseConfigured && <SetupConfigAlert />}
          {children}
        </div>
      </main>
    </div>
  );
}

export function LoginPage() {
  const { user, profile, loading, profileLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resendMessage, setResendMessage] = useState('');

  useEffect(() => {
    if (!loading && user && !profileLoading) {
      const target = location.state?.from || (profile?.onboarding_completed ? '/dashboard' : '/onboarding');
      navigate(target, { replace: true });
    }
  }, [loading, user, profile, profileLoading, navigate, location.state]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResendMessage('');
    if (!supabase) {
      setError('Supabase authentication is not configured yet.');
      return;
    }
    if (!isValidEmail(email) || !password) {
      setError('Please enter a valid email address and password.');
      return;
    }
    setSubmitting(true);
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setSubmitting(false);
    if (authError) {
      setError(authError.message);
    }
  };

  const handleResendVerification = async () => {
    if (!supabase || !isValidEmail(email)) return;
    setError('');
    const { error: resendErr } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (resendErr) setError(resendErr.message);
    else setResendMessage(`Verification email resent to ${email.trim()}.`);
  };

  const handleGoogleAuth = async () => {
    setError('');
    if (!supabase) {
      setError('Supabase authentication is not configured yet.');
      return;
    }
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (oauthError) setError(oauthError.message);
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to continue tracking your curriculum alignment and career readiness."
    >
      <ErrorBanner message={error} />
      <SuccessBanner message={resendMessage} onDismiss={() => setResendMessage('')} />
      {error.toLowerCase().includes('confirm') && isValidEmail(email) && (
        <button
          type="button"
          onClick={handleResendVerification}
          className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
        >
          Resend confirmation email to {email.trim()}
        </button>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1.5">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="student@university.edu"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-[#334155]">Password</label>
            <Link to="/forgot-password" className="text-xs font-semibold text-[#2563EB] hover:underline">
              Forgot password?
            </Link>
          </div>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !isSupabaseConfigured}
          className="w-full py-2.5 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
        >
          <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      <div className="relative flex items-center justify-center">
        <div className="border-t border-[#E2E8F0] w-full" />
        <span className="bg-white px-3 text-xs text-[#64748B]">or</span>
        <div className="border-t border-[#E2E8F0] w-full" />
      </div>

      <button
        type="button"
        onClick={handleGoogleAuth}
        disabled={!isSupabaseConfigured}
        className="w-full py-2.5 rounded-xl sp-btn-secondary text-sm font-semibold disabled:opacity-60 cursor-pointer"
      >
        Continue with Google
      </button>

      <p className="text-center text-xs text-[#475569]">
        New to StudentPulse AI?{' '}
        <Link to="/register" className="font-semibold text-[#2563EB] hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { institutions, programs, semesters } = useAcademicOptions();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    institution: '',
    program: '',
    specialization: '',
    semester: '5',
    academicYear: '2026-2027',
  });
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [resendNote, setResendNote] = useState('');
  const [verificationSent, setVerificationSent] = useState(false);

  useEffect(() => {
    if (user) {
      navigate('/onboarding', { replace: true });
    }
  }, [user, navigate]);

  const updateField = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!supabase) {
      setError('Supabase authentication is not configured yet.');
      return;
    }
    if (!isValidEmail(form.email)) {
      setError('Please enter a valid student email address.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    setSubmitting(true);
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: {
          full_name: form.fullName.trim(),
          institution_name: form.institution.trim(),
          program_name: form.program.trim(),
          specialization: form.specialization.trim() || null,
          current_semester: form.semester,
          academic_year: form.academicYear.trim(),
        },
      },
    });
    setSubmitting(false);

    if (signUpError) {
      setError(signUpError.message);
      return;
    }
    if (!data.session) {
      setVerificationSent(true);
    } else {
      navigate('/onboarding');
    }
  };

  const handleResend = async () => {
    if (!supabase) return;
    setResending(true);
    setError('');
    setResendNote('');
    const { error: resendErr } = await supabase.auth.resend({
      type: 'signup',
      email: form.email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setResending(false);
    if (resendErr) setError(resendErr.message);
    else setResendNote('Confirmation link re-sent to your inbox.');
  };

  if (verificationSent) {
    return (
      <AuthShell
        title="Verify your email"
        subtitle="We sent a confirmation link to activate your StudentPulse AI account."
      >
        <ErrorBanner message={error} />
        <SuccessBanner message={resendNote} onDismiss={() => setResendNote('')} />
        <div className="p-5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] text-center space-y-3">
          <Mail className="w-8 h-8 text-[#2563EB] mx-auto" />
          <p className="text-sm font-semibold text-[#0F172A]">Check {form.email}</p>
          <p className="text-xs text-[#475569]">
            Click the verification link in your inbox, then sign in to begin your academic onboarding.
          </p>
        </div>
        <div className="space-y-2.5">
          <Link
            to="/login"
            className="w-full py-2.5 rounded-xl sp-btn-primary text-sm font-semibold flex items-center justify-center gap-2"
          >
            <span>Proceed to Login</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <button
            type="button"
            disabled={resending}
            onClick={handleResend}
            className="w-full py-2.5 rounded-xl sp-btn-secondary text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {resending ? 'Sending...' : 'Resend Verification Email'}
          </button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your student account"
      subtitle="Set up your academic profile and unlock personalized skill benchmarking."
    >
      <ErrorBanner message={error} />

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1">Full Name</label>
          <input
            type="text"
            required
            value={form.fullName}
            onChange={updateField('fullName')}
            placeholder="Sarthak Sharma"
            className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1">Email Address</label>
          <input
            type="email"
            required
            value={form.email}
            onChange={updateField('email')}
            placeholder="sarthak@university.edu"
            className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1">Password (min 8 chars)</label>
          <input
            type="password"
            required
            minLength={8}
            value={form.password}
            onChange={updateField('password')}
            placeholder="Create a strong password"
            className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1">Institution / University</label>
          <input
            type="text"
            list="auth-institutions-list"
            required
            value={form.institution}
            onChange={updateField('institution')}
            placeholder="Select or enter your university"
            className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
          <datalist id="auth-institutions-list">
            {institutions.map((inst) => (
              <option key={inst.id} value={inst.name} />
            ))}
          </datalist>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Degree / Program</label>
            <input
              type="text"
              list="auth-programs-list"
              required
              value={form.program}
              onChange={updateField('program')}
              placeholder="e.g., B.Tech in CSE"
              className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
            <datalist id="auth-programs-list">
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
              onChange={updateField('specialization')}
              placeholder="e.g., Data Science"
              className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Current Semester</label>
            <select
              value={form.semester}
              onChange={updateField('semester')}
              className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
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
              required
              value={form.academicYear}
              onChange={updateField('academicYear')}
              placeholder="2026-2027"
              className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || !isSupabaseConfigured}
          className="w-full py-2.5 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>{submitting ? 'Creating account...' : 'Create Account'}</span>
        </button>
      </form>

      <p className="text-center text-xs text-[#475569]">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!supabase) {
      setError('Supabase authentication is not configured yet.');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setSubmitting(false);
    if (resetError) {
      setError(resetError.message);
    } else {
      setSent(true);
    }
  };

  return (
    <AuthShell title="Reset your password" subtitle="Enter your email to receive a secure password reset link.">
      <ErrorBanner message={error} />
      {sent && (
        <SuccessBanner message="Password reset instructions have been sent to your email address." />
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1.5">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="student@university.edu"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>
        <button
          type="submit"
          disabled={submitting || !isSupabaseConfigured}
          className="w-full py-2.5 rounded-xl sp-btn-primary text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          {submitting ? 'Sending link...' : 'Send Reset Link'}
        </button>
      </form>
      <p className="text-center text-xs text-[#475569]">
        Remembered your password?{' '}
        <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
          Back to login
        </Link>
      </p>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }
    setSubmitting(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setDone(true);
    setTimeout(() => navigate('/dashboard'), 1500);
  };

  return (
    <AuthShell title="Choose a new password" subtitle="Set a fresh password for your StudentPulse AI account.">
      <ErrorBanner message={error} />
      {done && <SuccessBanner message="Password updated! Redirecting to your dashboard..." />}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1.5">New Password</label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1.5">Confirm Password</label>
          <input
            type="password"
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>
        <button
          type="submit"
          disabled={submitting || !isSupabaseConfigured}
          className="w-full py-2.5 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
        >
          <KeyRound className="w-4 h-4" />
          <span>{submitting ? 'Updating...' : 'Update Password'}</span>
        </button>
      </form>
    </AuthShell>
  );
}

export function AuthCallbackPage() {
  const { user, profile, loading, profileLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !profileLoading) {
      if (!user) {
        navigate('/login', { replace: true });
      } else if (profile?.onboarding_completed) {
        navigate('/dashboard', { replace: true });
      } else {
        navigate('/onboarding', { replace: true });
      }
    }
  }, [loading, profileLoading, user, profile, navigate]);

  return (
    <AuthShell title="Completing sign-in" subtitle="Verifying your credentials with Supabase Auth...">
      <div className="flex items-center gap-3 p-4 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] text-sm text-[#0F172A]">
        <CheckCircle2 className="w-5 h-5 text-[#2563EB]" />
        <span>Redirecting you to your StudentPulse AI workspace...</span>
      </div>
    </AuthShell>
  );
}
