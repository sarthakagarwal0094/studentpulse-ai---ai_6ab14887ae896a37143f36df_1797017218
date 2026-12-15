import React, { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  BookOpenCheck,
  Briefcase,
  ClipboardCheck,
  Compass,
  FolderGit2,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  Mic,
  Settings,
  Target,
  UserCircle2,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../contexts/AuthContext';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/career', label: 'My Career', icon: Briefcase },
  { to: '/assessment', label: 'Skill Assessment', icon: ClipboardCheck },
  { to: '/mock-interview', label: 'Mock Interview', icon: Mic },
  { to: '/skill-analysis', label: 'Skill Analysis', icon: Target },
  { to: '/curriculum', label: 'Curriculum Alignment', icon: BookOpenCheck },
  { to: '/exam-marks', label: 'Subject Marks', icon: Award },
  { to: '/projects', label: 'Project Review', icon: FolderGit2 },
  { to: '/roadmap', label: 'Learning Roadmap', icon: Compass },
  { to: '/analytics', label: 'Analytics', icon: LineChart },
  { to: '/profile', label: 'My Profile', icon: UserCircle2 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function DashboardLayout({ children, title, subtitle }) {
  const { profile, user, signOut } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const displayName = profile?.full_name || user?.user_metadata?.full_name || user?.email || 'Student';
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const notifications = [
    ...(!profile?.job_role_id
      ? [
          {
            title: 'Select a Career Goal',
            detail: 'Choose your target job role to unlock skill benchmarks and gap tracking.',
            to: '/career',
            cta: 'Choose Goal',
          },
        ]
      : []),
    ...(profile && (!profile.courses || profile.courses.length === 0)
      ? [
          {
            title: 'Add Semester Subjects',
            detail: 'Link your current coursework to calculate curriculum-to-career alignment.',
            to: '/curriculum',
            cta: 'Add Courses',
          },
        ]
      : []),
    {
      title: 'Diagnostic Assessment Check-In',
      detail: `Measure or refresh your proficiency against ${profile?.job_role_title || 'industry'} benchmarks.`,
      to: '/assessment',
      cta: 'Open Assessments',
    },
    {
      title: 'Learning Roadmap Progress',
      detail: 'Track completed milestones and weekly study hours in your personalized plan.',
      to: '/roadmap',
      cta: 'View Roadmap',
    },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#E2E8F0]">
      <div className="px-5 py-5 border-b border-[#E2E8F0]">
        <BrandLogo to="/dashboard" />
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Dashboard navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#DBEAFE] text-[#1D4ED8] font-semibold'
                  : 'text-[#475569] hover:bg-[#EFF6FF] hover:text-[#0F172A]'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-[#E2E8F0]">
        <div className="rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#1D4ED8]">
            <BarChart3 className="w-4 h-4" />
            <span>Active Career Goal</span>
          </div>
          <p className="text-sm font-semibold text-[#0F172A] mt-1 truncate">
            {profile?.job_role_title || 'Select a target role'}
          </p>
          <p className="text-xs text-[#475569] mt-0.5">
            {profile?.current_semester ? `Semester ${profile.current_semester}` : 'Academic Profile'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium text-[#475569] hover:bg-[#EFF6FF] hover:text-[#0F172A] transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/25 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-[#EFF6FF] text-[#0F172A]"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 sm:px-8 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] text-[#0F172A]"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] truncate">
                  {title || 'StudentPulse AI'}
                </h1>
                {subtitle && <p className="text-xs sm:text-sm text-[#475569] truncate">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <Link
                to="/career"
                className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors"
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>{profile?.job_role_title || 'Choose Career Goal'}</span>
              </Link>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative p-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sp-card p-4 z-40 shadow-lg">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                        Readiness Actions ({notifications.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-[#2563EB] font-semibold cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <div className="space-y-2.5 text-xs text-[#475569]">
                      {notifications.map((item) => (
                        <div key={item.title} className="p-2.5 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE]">
                          <p className="font-semibold text-[#0F172A]">{item.title}</p>
                          <p className="mt-0.5 leading-relaxed">{item.detail}</p>
                          <Link
                            to={item.to}
                            onClick={() => setNotifOpen(false)}
                            className="inline-block mt-2 text-xs font-semibold text-[#1D4ED8] hover:underline"
                          >
                            {item.cta} &rarr;
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <Link
                to="/profile"
                className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#EFF6FF] transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold flex items-center justify-center">
                  {initials}
                </div>
                <span className="hidden sm:inline text-xs font-semibold text-[#0F172A] max-w-[120px] truncate">
                  {displayName}
                </span>
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
