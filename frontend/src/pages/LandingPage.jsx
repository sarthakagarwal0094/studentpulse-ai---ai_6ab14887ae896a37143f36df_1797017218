import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  LayoutDashboard,
  Play,
  Sparkles,
  Target,
  TrendingUp,
  User,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../contexts/AuthContext';

export function LandingPage() {
  const { user } = useAuth();
  const [activeNav, setActiveNav] = useState('home');
  const [demoOpen, setDemoOpen] = useState(false);

  const navLinks = [
    { id: 'home', label: 'Home', href: '#top' },
    { id: 'features', label: 'Features', href: '#features' },
    { id: 'how-it-works', label: 'How It Works', href: '#how-it-works' },
    { id: 'for-students', label: 'For Students', href: '#for-students' },
    { id: 'about', label: 'About', href: '#about' },
  ];

  const previewDomains = [
    { label: 'Data & Analytics', value: 82 },
    { label: 'AI & ML', value: 68 },
    { label: 'Software Development', value: 75 },
    { label: 'Professional Skills', value: 88 },
  ];

  return (
    <div id="top" className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <BrandLogo to="/" />

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
            {navLinks.map((item) => (
              <a
                key={item.id}
                href={item.href}
                onClick={() => setActiveNav(item.id)}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  activeNav === item.id
                    ? 'bg-[#DBEAFE] text-[#1D4ED8] font-semibold'
                    : 'text-[#475569] hover:bg-[#EFF6FF] hover:text-[#0F172A]'
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link
                to="/dashboard"
                className="px-4 py-2 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <span>Go to Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl sp-btn-secondary text-sm font-semibold"
                >
                  Log In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-xl sp-btn-primary text-sm font-semibold"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-white via-[#F8FAFC] to-[#EFF6FF]/60 pt-10 pb-16 lg:pt-14 lg:pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-semibold text-[#1D4ED8]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI-Powered Student Success Platform</span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0F172A] leading-[1.12]">
                Bridge the <br className="hidden sm:block" />
                Curriculum-to-Industry <br className="hidden sm:block" />
                <span className="text-[#2563EB] relative inline-block">
                  Reality Gap
                  <span className="block h-1.5 w-full bg-[#DBEAFE] rounded-full mt-1" />
                </span>
              </h1>

              <p className="text-base sm:text-lg text-[#475569] max-w-xl leading-relaxed">
                Assess your skills, benchmark against 450+ industry competencies, get a personalized learning roadmap,
                and become career ready with the power of AI.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to={user ? '/dashboard' : '/register'}
                  className="px-6 py-3 rounded-xl sp-btn-primary text-sm sm:text-base font-semibold inline-flex items-center gap-2"
                >
                  <span>{user ? 'Open My Dashboard' : 'Get Started Free'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setDemoOpen(true)}
                  className="px-5 py-3 rounded-xl sp-btn-secondary text-sm sm:text-base font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB]">
                    <Play className="w-3 h-3 fill-current" />
                  </span>
                  <span>Watch Demo</span>
                </button>
              </div>

              {/* Trust Strip */}
              <div className="pt-4 grid grid-cols-3 gap-4 border-t border-[#E2E8F0]">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] shrink-0">
                    <Award className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">450+</p>
                    <p className="text-xs text-[#475569]">Industry Competencies</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">4</p>
                    <p className="text-xs text-[#475569]">Core Domains</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] shrink-0">
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">Personalized</p>
                    <p className="text-xs text-[#475569]">Learning Roadmaps</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Hero Right Preview Card matching reference layout */}
            <div className="lg:col-span-6 relative">
              <div
                aria-hidden="true"
                className="absolute -inset-6 bg-[#DBEAFE]/55 rounded-[2.5rem] blur-2xl -z-10"
              />
              <div className="bg-white rounded-2xl border border-[#DBEAFE] shadow-xl overflow-hidden">
                {/* Preview inner grid */}
                <div className="grid grid-cols-12 min-h-[380px]">
                  {/* Mini Sidebar */}
                  <div className="col-span-4 bg-[#F8FAFC] border-r border-[#E2E8F0] p-3.5 flex flex-col justify-between">
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 px-1.5">
                        <div className="w-6 h-6 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB]">
                          <BookOpen className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-xs font-bold text-[#0F172A] truncate">StudentPulse AI</span>
                      </div>

                      <div className="space-y-1">
                        {[
                          { label: 'Dashboard', icon: LayoutDashboard, active: true },
                          { label: 'Skill Assessment', icon: ClipboardCheck, active: false },
                          { label: 'Roadmap', icon: Compass, active: false },
                          { label: 'Courses', icon: BookOpen, active: false },
                          { label: 'Career Insights', icon: TrendingUp, active: false },
                        ].map(({ label, icon: Icon, active }) => (
                          <div
                            key={label}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-[11px] font-medium ${
                              active ? 'bg-[#DBEAFE] text-[#1D4ED8] font-semibold' : 'text-[#475569]'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{label}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="px-2 py-1.5 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] text-[10px] font-medium text-[#1D4ED8] text-center">
                      Platform Preview
                    </div>
                  </div>

                  {/* Mini Content Canvas */}
                  <div className="col-span-8 p-4 sm:p-5 bg-white space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm sm:text-base font-bold text-[#0F172A]">Hello, Student!</p>
                        <p className="text-[11px] text-[#64748B]">Here&apos;s your learning progress</p>
                      </div>
                      <div className="flex items-center gap-1.5 text-[#64748B]">
                        <div className="w-7 h-7 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center">
                          <Bell className="w-3.5 h-3.5" />
                        </div>
                        <div className="w-7 h-7 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB]">
                          <User className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </div>

                    {/* 4 Mini KPI Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 text-center">
                        <div className="w-11 h-11 mx-auto rounded-full border-4 border-[#DBEAFE] border-t-[#2563EB] flex items-center justify-center text-xs font-bold text-[#0F172A]">
                          78%
                        </div>
                        <p className="text-[10px] font-semibold text-[#475569] mt-1.5">Overall Readiness</p>
                      </div>
                      <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 text-center flex flex-col justify-center">
                        <BarChart3 className="w-4 h-4 mx-auto text-[#2563EB] mb-1" />
                        <p className="text-sm font-bold text-[#0F172A]">4</p>
                        <p className="text-[10px] text-[#475569]">Domains Assessed</p>
                      </div>
                      <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 text-center flex flex-col justify-center">
                        <Target className="w-4 h-4 mx-auto text-[#2563EB] mb-1" />
                        <p className="text-sm font-bold text-[#0F172A]">12</p>
                        <p className="text-[10px] text-[#475569]">Skills to Improve</p>
                      </div>
                      <div className="rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] p-2.5 text-center flex flex-col justify-center">
                        <Sparkles className="w-4 h-4 mx-auto text-[#1D4ED8] mb-1" />
                        <p className="text-xs font-bold text-[#0F172A]">AI</p>
                        <p className="text-[10px] text-[#1D4ED8] font-medium">Roadmap Ready</p>
                      </div>
                    </div>

                    {/* Skill Benchmark Bars */}
                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2.5">
                      <p className="text-xs font-bold text-[#0F172A]">Your Skill Benchmark</p>
                      {previewDomains.map((row) => (
                        <div key={row.label} className="grid grid-cols-12 items-center gap-2">
                          <span className="col-span-5 text-[11px] font-medium text-[#475569] truncate">
                            {row.label}
                          </span>
                          <div className="col-span-5 h-2 rounded-full bg-[#DBEAFE] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#2563EB]"
                              style={{ width: `${row.value}%` }}
                            />
                          </div>
                          <span className="col-span-2 text-[11px] font-semibold text-[#0F172A] text-right">
                            {row.value}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section matching 4-card layout */}
      <section id="features" className="py-16 bg-white border-t border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
              Everything You Need to Be <span className="text-[#2563EB]">Industry Ready</span>
            </h2>
            <div className="h-1 w-14 bg-[#2563EB] rounded-full mx-auto mt-3" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: Target,
                title: 'Skill Assessment',
                desc: 'Evaluate your current skills with AI-powered diagnostics tailored to your target job role.',
              },
              {
                icon: BarChart3,
                title: 'Industry Benchmarking',
                desc: 'Compare your scores with 450+ real industry competencies across 4 core domains.',
              },
              {
                icon: Compass,
                title: 'Personalized Roadmap',
                desc: 'Get a semester-wise learning plan tailored to your career goal and skill gaps.',
              },
              {
                icon: Briefcase,
                title: 'Career Readiness',
                desc: 'Track your growth over time and get job-ready with the exact skills employers expect.',
              },
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="sp-card p-6 hover:border-[#93C5FD] hover:shadow-md transition-all flex flex-col"
              >
                <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#0F172A]">{title}</h3>
                <p className="text-sm text-[#475569] mt-2 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-16 bg-[#F8FAFC] border-t border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">How It Works</p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] mt-2">
              From Semester Syllabus to Job-Ready Mastery
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
            {[
              {
                step: '01',
                title: 'Add Academic Courses',
                desc: 'Enter your degree, semester, and subjects like DBMS, Java, Mathematics, or Operating Systems.',
              },
              {
                step: '02',
                title: 'Choose Target Career',
                desc: 'Select a career category and job role to load verified industry skill benchmarks.',
              },
              {
                step: '03',
                title: 'Run Skill Diagnostics',
                desc: 'Complete a role-specific assessment to measure true proficiency versus curriculum exposure.',
              },
              {
                step: '04',
                title: 'Execute Your Roadmap',
                desc: 'Close critical gaps with prioritized learning tasks, resources, and progress tracking.',
              },
            ].map((item) => (
              <div key={item.step} className="sp-card p-6">
                <span className="inline-flex px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-bold text-[#1D4ED8]">
                  Step {item.step}
                </span>
                <h3 className="text-base font-bold text-[#0F172A] mt-4">{item.title}</h3>
                <p className="text-sm text-[#475569] mt-2 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* For Students & About */}
      <section id="for-students" className="py-16 bg-white border-t border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <span className="inline-flex px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-semibold text-[#1D4ED8]">
              Built for University & College Students
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
              Know Exactly Which Subjects Contribute to Your Career Goal
            </h2>
            <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
              Studying Database Management Systems, Java, Mathematics, and Operating Systems while aiming for a Data
              Scientist or Full-Stack role? StudentPulse AI maps your courses directly to industry competencies and
              highlights what your curriculum leaves uncovered.
            </p>
            <ul className="space-y-2.5 pt-2">
              {[
                'Distinguishes academic course coverage from verified assessment mastery',
                'Deterministic Python gap engine paired with Gemini contextual guidance',
                'Tracks longitudinal assessment progress as you retake diagnostics',
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-sm text-[#334155]">
                  <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div id="about" className="sp-card-tint p-8 space-y-5">
            <h3 className="text-lg font-bold text-[#0F172A]">Ready to Benchmark Your Career Readiness?</h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Create your student profile in minutes, link your current semester courses, and generate an actionable
              skill gap analysis backed by 460+ structured industry competencies.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="px-5 py-2.5 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center gap-2"
              >
                <span>{user ? 'Go to Dashboard' : 'Create Free Student Account'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="px-5 py-2.5 rounded-xl bg-white border border-[#DBEAFE] text-sm font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors"
              >
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#F8FAFC] border-t border-[#E2E8F0] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <BrandLogo to="/" />
          <p className="text-xs text-[#64748B]">
            StudentPulse AI — Bridge the Gap Between Your Curriculum and Your Career.
          </p>
        </div>
      </footer>

      {/* Watch Demo Modal */}
      {demoOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#DBEAFE] max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F172A]">How StudentPulse AI Works</h3>
              <button
                type="button"
                onClick={() => setDemoOpen(false)}
                className="p-1.5 rounded-lg bg-[#EFF6FF] text-[#0F172A] cursor-pointer"
                aria-label="Close demo dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-[#475569]">
              <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE]">
                <p className="font-semibold text-[#0F172A]">1. Curriculum-to-Career Mapping</p>
                <p className="mt-1">
                  Add semester courses (e.g., DBMS, Mathematics, Java) and see exact overlap with your target role&apos;s
                  industry skill requirements.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="font-semibold text-[#0F172A]">2. Diagnostic Skill Assessment & Gap Engine</p>
                <p className="mt-1">
                  Python scoring calculates weighted proficiency across 4 core domains and measures exact gaps against
                  industry benchmarks.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="font-semibold text-[#0F172A]">3. Personalized Learning Roadmap</p>
                <p className="mt-1">
                  Prioritized Immediate, Short-Term, Medium-Term, and Long-Term tasks with tracked progress and curated
                  resources.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDemoOpen(false)}
                className="px-4 py-2 rounded-xl sp-btn-secondary text-sm font-semibold cursor-pointer"
              >
                Close
              </button>
              <Link
                to="/register"
                onClick={() => setDemoOpen(false)}
                className="px-4 py-2 rounded-xl sp-btn-primary text-sm font-semibold"
              >
                Get Started Free
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
