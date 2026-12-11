import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Check,
  ChevronDown,
  LogOut,
  Menu,
  Palette,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { getPortfolioTheme } from '../../domain/themes.ts';
import {
  EASE_OUT_EXPO,
  PageTransition,
  SPRING_SNAPPY,
  ScrollReadingBar,
} from '../motion/MotionPrimitives.tsx';
import { ThemeSettingsModal } from './ThemeSettingsModal.tsx';
import type { UserRole } from '../../types/crest.ts';

interface NavItem {
  label: string;
  to: string;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Portfolio', to: '/portfolio', roles: ['STUDENT'] },
  { label: 'Submit', to: '/submit', roles: ['STUDENT'] },
  { label: 'On-Duty', to: '/od', roles: ['TEACHER', 'ADMIN'] },
  { label: 'Verify', to: '/verification-queue', roles: ['TEACHER', 'ADMIN'] },
  { label: 'Directory', to: '/directory', roles: ['TEACHER', 'ADMIN', 'REVIEWER'] },
  { label: 'Admin', to: '/admin', roles: ['ADMIN'] },
];

const ROLE_LABELS: Record<UserRole, string> = {
  STUDENT: 'Student',
  TEACHER: 'Faculty',
  ADMIN: 'Admin',
  REVIEWER: 'Reviewer',
};

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'STUDENT':
      return '/portfolio';
    case 'TEACHER':
      return '/verification-queue';
    case 'ADMIN':
      return '/admin';
    case 'REVIEWER':
      return '/directory';
  }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    personas,
    notifications,
    unreadNotifications,
    signInAsPersona,
    signOut,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  if (!user) return <>{children}</>;

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const isActive = (to: string) => {
    if (to === '/portfolio') return location.pathname.startsWith('/portfolio');
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  const handleSwitchPersona = async (email: string) => {
    setProfileOpen(false);
    setMobileNavOpen(false);
    const nextUser = await signInAsPersona(email);
    if (nextUser) {
      navigate(getDefaultRouteForRole(nextUser.role));
    }
  };

  const handleSignOut = async () => {
    setProfileOpen(false);
    await signOut();
    navigate('/login');
  };

  const initials = user.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const activeTheme = getPortfolioTheme(user.portfolioTheme);

  return (
    <div
      style={{ backgroundColor: activeTheme.shell.canvasBg }}
      className="min-h-screen text-[#18191F] flex flex-col transition-colors duration-300"
    >
      {/* 3-Zone Institutional Top Navigation Bar */}
      <header
        className={`sticky top-0 z-30 ${activeTheme.shell.headerBg} backdrop-blur-md border-b ${activeTheme.shell.headerBorder} text-white shadow-[0_4px_20px_-6px_rgba(0,0,0,0.28)] transition-colors duration-300`}
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <Link
            to={getDefaultRouteForRole(user.role)}
            className="group flex items-center gap-2.5 whitespace-nowrap shrink-0 text-white"
          >
            <motion.span
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.94 }}
              transition={SPRING_SNAPPY}
              className="w-7 h-7 rounded-[3px] bg-[#2E3FD1] text-white flex items-center justify-center shrink-0 shadow-[0_2px_10px_rgba(46,63,209,0.45)]"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </motion.span>
            <span className="font-display text-lg font-semibold tracking-tight group-hover:text-[#DCE1FF] transition-colors">
              CS Crest
            </span>
          </Link>

          {/* Zone 2: Role-Filtered Navigation Links with Sliding Active Bar */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 h-full"
          >
            {visibleNav.map((item) => {
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`relative h-full inline-flex items-center text-sm font-medium whitespace-nowrap shrink-0 transition-colors tracking-[0.01em] ${
                    active ? 'text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="app-nav-active-bar"
                      transition={SPRING_SNAPPY}
                      className="absolute bottom-0 inset-x-0 h-[2px] bg-[#6E7BFF] shadow-[0_0_10px_rgba(110,123,255,0.7)]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Notifications & Account Control */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Notification Bell Dropdown */}
            <div className="relative" ref={notifRef}>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.94 }}
                transition={{ duration: 0.14 }}
                aria-label={`Notifications (${unreadNotifications} unread)`}
                aria-expanded={notifOpen}
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative w-9 h-9 rounded-[3px] border border-[#323644] bg-[#20232E] text-slate-200 hover:bg-[#2A2E3D] hover:border-[#495069] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                <AnimatePresence>
                  {unreadNotifications > 0 && (
                    <motion.span
                      key={unreadNotifications}
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      transition={SPRING_SNAPPY}
                      className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-[2px] bg-[#D92D20] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums shadow-sm"
                    >
                      {unreadNotifications}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                    role="region"
                    aria-label="Notifications Inbox"
                    className="absolute right-0 mt-2 w-80 sm:w-96 bg-white text-[#18191F] border border-[#D9DDE5] rounded-[3px] shadow-2xl z-40 origin-top-right overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-[#E5E8EE] bg-[#F8F9FB] flex items-center justify-between">
                      <span className="text-xs font-semibold tracking-wide text-[#18191F]">
                        Notifications
                      </span>
                      {unreadNotifications > 0 && (
                        <button
                          type="button"
                          onClick={() => markAllNotificationsRead()}
                          className="text-xs font-medium text-[#2E3FD1] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#ECEFF4]">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-6 text-sm text-slate-500 text-center">
                          No institutional notifications yet.
                        </p>
                      ) : (
                        notifications.map((item, idx) => (
                          <motion.div
                            key={item.id}
                            initial={{ opacity: 0, x: 8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{
                              duration: 0.22,
                              delay: Math.min(idx * 0.035, 0.2),
                              ease: EASE_OUT_EXPO,
                            }}
                            className={`px-4 py-3 text-left transition-colors ${
                              item.isRead ? 'bg-white' : 'bg-[#F5F7FF]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-[#18191F] leading-snug">
                                {item.title}
                              </p>
                              {!item.isRead && (
                                <button
                                  type="button"
                                  aria-label={`Mark "${item.title}" as read`}
                                  onClick={() => markNotificationRead(item.id)}
                                  className="text-slate-400 hover:text-[#2E3FD1] p-0.5 shrink-0 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                              {item.message}
                            </p>
                            <p className="mt-1.5 text-[11px] font-mono text-slate-400 tabular-nums">
                              {new Date(item.createdAt).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </p>
                          </motion.div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* User Profile Trigger */}
            <div className="relative" ref={profileRef}>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                transition={{ duration: 0.14 }}
                aria-label="Account menu"
                aria-expanded={profileOpen}
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="h-9 pl-2 pr-2.5 rounded-[3px] border border-[#323644] bg-[#20232E] hover:bg-[#2A2E3D] hover:border-[#495069] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="w-6 h-6 rounded-[2px] bg-[#2E3FD1] text-white text-[11px] font-mono font-semibold flex items-center justify-center shrink-0">
                  {initials}
                </span>
                <span className="hidden sm:inline text-sm font-medium text-white max-w-[140px] truncate">
                  {user.fullName}
                </span>
                <span className="hidden lg:inline text-xs text-slate-400">
                  · {ROLE_LABELS[user.role]}
                </span>
                <motion.span
                  animate={{ rotate: profileOpen ? 180 : 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                  className="inline-flex"
                >
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                </motion.span>
              </motion.button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                    className="absolute right-0 mt-2 w-72 bg-white text-[#18191F] border border-[#D9DDE5] rounded-2xl shadow-2xl z-40 py-2 origin-top-right"
                  >
                    <div className="px-4 py-2.5 border-b border-[#ECEFF4]">
                      <p className="text-sm font-semibold text-[#18191F]">{user.fullName}</p>
                      <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                        {user.institutionalId} · {ROLE_LABELS[user.role]}
                      </p>
                    </div>

                    {/* Settings & 12-Theme Customization Studio Trigger */}
                    <div className="py-2 border-b border-[#ECEFF4]">
                      <p className="px-4 pb-1.5 text-[11px] font-semibold text-slate-500">
                        Settings
                      </p>
                      <motion.button
                        type="button"
                        whileHover={{ x: 2 }}
                        transition={{ duration: 0.14 }}
                        onClick={() => {
                          setProfileOpen(false);
                          setSettingsOpen(true);
                        }}
                        className="w-full px-4 py-2 text-left text-xs flex items-center justify-between gap-2 text-[#18191F] hover:bg-[#F5F7FF] transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 font-medium">
                          <Palette className="w-3.5 h-3.5 text-[#2E3FD1]" aria-hidden="true" />
                          <span>Themes & Portfolio Style</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 shrink-0">
                          <span
                            style={{ backgroundColor: activeTheme.preview.accent }}
                            className="w-2.5 h-2.5 rounded-full inline-block border border-black/15"
                          />
                          <span className="max-w-[78px] truncate">{activeTheme.name}</span>
                        </span>
                      </motion.button>
                    </div>

                    {personas.length > 0 && (
                      <div className="py-2 border-b border-[#ECEFF4]">
                        <p className="px-4 pb-1.5 text-[11px] font-semibold text-slate-500">
                          Switch Profile
                        </p>
                        {personas.map((persona) => {
                          const isCurrent = persona.email === user.email;
                          return (
                            <motion.button
                              key={persona.id}
                              type="button"
                              whileHover={{ x: 2 }}
                              transition={{ duration: 0.14 }}
                              onClick={() => handleSwitchPersona(persona.email)}
                              className={`w-full px-4 py-2 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                                isCurrent
                                  ? 'bg-[#F5F7FF] text-[#2E3FD1] font-semibold'
                                  : 'text-slate-700 hover:bg-[#F8F9FB]'
                              }`}
                            >
                              <span className="truncate">
                                {persona.fullName} ({ROLE_LABELS[persona.role]})
                              </span>
                              {isCurrent && <UserCheck className="w-3.5 h-3.5 shrink-0" />}
                            </motion.button>
                          );
                        })}
                      </div>
                    )}

                    <div className="pt-1">
                      <motion.button
                        type="button"
                        whileHover={{ x: 2 }}
                        transition={{ duration: 0.14 }}
                        onClick={handleSignOut}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-[#B42318] hover:bg-[#FEF3F2] flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        Sign Out
                      </motion.button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Mobile Menu Button */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileNavOpen((v) => !v)}
              className="md:hidden w-9 h-9 rounded-[3px] border border-[#323644] bg-[#20232E] flex items-center justify-center text-slate-200 cursor-pointer"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </motion.button>
          </div>
        </div>

        {/* Animated Mobile Nav Drawer */}
        <AnimatePresence>
          {mobileNavOpen && (
            <motion.nav
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              aria-label="Mobile Navigation"
              className="md:hidden overflow-hidden border-t border-[#2A2D39] bg-[#1B1E28]"
            >
              <div className="px-4 py-3 space-y-1">
                {visibleNav.map((item) => {
                  const active = isActive(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileNavOpen(false)}
                      className={`block px-3 py-2.5 rounded-[3px] text-sm font-medium transition-colors ${
                        active
                          ? 'bg-[#2E3FD1] text-white'
                          : 'text-slate-200 hover:bg-[#2B2F3D]'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
        <ScrollReadingBar />
      </header>

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-8">
        <PageTransition key={location.pathname}>{children}</PageTransition>
      </main>

      <footer
        className={`border-t mt-auto transition-colors duration-300 ${
          activeTheme.isDark
            ? 'border-white/10 bg-[#0F1118]/90 text-slate-400'
            : 'border-[#D9DDE5] bg-white/90 text-slate-500'
        }`}
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
          <span>CS Crest</span>
          <span className="font-mono opacity-80">cscrest.institutional.edu</span>
        </div>
      </footer>

      <ThemeSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
