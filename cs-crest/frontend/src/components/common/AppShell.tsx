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
  requiresReviewQueue?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Portfolio', to: '/portfolio', roles: ['STUDENT'] },
  { label: 'Submit', to: '/submit', roles: ['STUDENT'] },
  { label: 'On-Duty', to: '/od', roles: ['TEACHER', 'ADMIN'] },
  { label: 'Verify', to: '/verification-queue', roles: ['TEACHER', 'ADMIN'], requiresReviewQueue: true },
  { label: 'Directory', to: '/directory', roles: ['TEACHER', 'ADMIN'] },
  { label: 'Admin', to: '/admin', roles: ['ADMIN'] },
];

export function getRoleDisplayLabel(role: UserRole, canReviewQueue?: boolean): string {
  switch (role) {
    case 'STUDENT':
      return 'Student';
    case 'TEACHER':
      return canReviewQueue ? 'Faculty · Verifier' : 'Faculty';
    case 'ADMIN':
      return 'Admin';
    default:
      return 'Faculty';
  }
}

export function getDefaultRouteForRole(role: UserRole, canReviewQueue?: boolean): string {
  switch (role) {
    case 'STUDENT':
      return '/portfolio';
    case 'TEACHER':
      return canReviewQueue ? '/verification-queue' : '/od';
    case 'ADMIN':
      return '/admin';
    default:
      return '/od';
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

  const activeTheme = getPortfolioTheme(user?.portfolioTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme.id;
    document.documentElement.dataset.themeMode = activeTheme.isDark ? 'dark' : 'light';
  }, [activeTheme.id, activeTheme.isDark]);

  if (!user) return <>{children}</>;

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (!item.roles.includes(user.role)) return false;
    if (item.requiresReviewQueue && user.role !== 'ADMIN' && !user.canReviewQueue) return false;
    return true;
  });

  const isActive = (to: string) => {
    if (to === '/portfolio') return location.pathname.startsWith('/portfolio');
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  const handleSwitchPersona = async (email: string) => {
    setProfileOpen(false);
    setMobileNavOpen(false);
    const nextUser = await signInAsPersona(email);
    if (nextUser) {
      navigate(getDefaultRouteForRole(nextUser.role, nextUser.canReviewQueue));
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

  const userRoleLabel = getRoleDisplayLabel(user.role, user.canReviewQueue);
  const isPortfolioRoute = location.pathname.startsWith('/portfolio');

  const THEME_BG_CLASS: Record<string, string> = {
    'executive-obsidian': 'crest-shell-grid',
    'editorial-ivory': 'theme-bg-editorial',
    'retro-arcade': 'theme-bg-retro-crt',
    'indie-zine': 'theme-bg-indie-dots',
    'midnight-gold': 'theme-bg-noir-gold',
    'retro-mac': 'theme-bg-retro-mac',
  };

  const activeBgClass = THEME_BG_CLASS[activeTheme.id] || 'crest-shell-grid';
  const activePillTextIsAccentInk =
    activeTheme.id === 'retro-arcade' ||
    activeTheme.id === 'midnight-gold' ||
    activeTheme.id === 'indie-zine';

  return (
    <div
      style={{ backgroundColor: 'var(--app-canvas)', color: 'var(--app-ink)' }}
      className={`min-h-screen flex flex-col transition-colors duration-300 ${activeBgClass}`}
    >
      {/* Floating Architectural Command Bar */}
      <div className="sticky top-0 z-30 px-3 sm:px-6 pt-3 pointer-events-none">
        <header
          style={{
            backgroundColor: 'var(--app-bar-bg)',
            borderColor: 'var(--app-border)',
            color: 'var(--app-bar-text)',
          }}
          className="pointer-events-auto relative max-w-[1280px] mx-auto rounded-2xl border backdrop-blur-xl shadow-[0_12px_30px_-14px_rgba(15,23,42,0.22)] transition-colors duration-300"
        >
          <div className="h-14 px-3 sm:px-4 flex items-center justify-between gap-4">
            {/* Zone 1: Brand Wordmark */}
            <Link
              to={getDefaultRouteForRole(user.role, user.canReviewQueue)}
              className="group flex items-center gap-2.5 whitespace-nowrap shrink-0"
            >
              <motion.span
                whileHover={{ scale: 1.07, rotate: -3 }}
                whileTap={{ scale: 0.94 }}
                transition={SPRING_SNAPPY}
                style={{
                  backgroundColor: 'var(--app-accent)',
                  color: 'var(--app-accent-ink)',
                }}
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-md"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </motion.span>
              <span
                style={{ color: 'var(--app-bar-text)' }}
                className="font-display text-[17px] font-semibold tracking-tight transition-opacity group-hover:opacity-80"
              >
                CS Crest
              </span>
            </Link>

            {/* Zone 2: Inset Sliding-Pill Navigation Rail */}
            <nav
              aria-label="Primary Navigation"
              style={{
                backgroundColor: 'var(--app-bar-rail)',
                borderColor: 'var(--app-border)',
              }}
              className="hidden md:flex items-center gap-1 p-1 rounded-xl border"
            >
              {visibleNav.map((item) => {
                const active = isActive(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    style={{
                      color: active
                        ? activePillTextIsAccentInk
                          ? 'var(--app-accent-ink)'
                          : 'var(--app-bar-text)'
                        : 'var(--app-bar-muted)',
                    }}
                    className={`relative px-3.5 py-1.5 rounded-lg text-[13px] whitespace-nowrap shrink-0 transition-colors ${
                      active ? 'font-semibold' : 'font-medium hover:opacity-100 opacity-85'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="app-nav-active-pill"
                        transition={SPRING_SNAPPY}
                        style={{
                          backgroundColor: 'var(--app-bar-pill)',
                          borderColor: 'var(--app-border)',
                        }}
                        className="absolute inset-0 rounded-lg border shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Zone 3: Notifications & Account Control */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Notification Bell Dropdown */}
              <div className="relative" ref={notifRef}>
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.94 }}
                  transition={SPRING_SNAPPY}
                  aria-label={`Notifications (${unreadNotifications} unread)`}
                  aria-expanded={notifOpen}
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setProfileOpen(false);
                  }}
                  style={{
                    backgroundColor: 'var(--app-bar-rail)',
                    borderColor: 'var(--app-border)',
                    color: 'var(--app-bar-text)',
                  }}
                  className="relative w-9 h-9 rounded-xl border flex items-center justify-center transition-opacity hover:opacity-90 cursor-pointer"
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
                        className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-md bg-[#D92D20] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums shadow-sm"
                      >
                        {unreadNotifications}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>

                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.96 }}
                      transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                      role="region"
                      aria-label="Notifications Inbox"
                      className="crest-popover absolute right-0 mt-3 w-80 sm:w-96 bg-white text-[#18191F] border border-[#CFD8EE] rounded-2xl shadow-2xl z-40 origin-top-right overflow-hidden"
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
                            No notifications yet.
                          </p>
                        ) : (
                          notifications.map((item, idx) => (
                            <motion.div
                              key={item.id}
                              initial={{ opacity: 0, x: 8 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{
                                duration: 0.2,
                                delay: Math.min(idx * 0.03, 0.18),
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
                  transition={SPRING_SNAPPY}
                  aria-label="Account menu"
                  aria-expanded={profileOpen}
                  onClick={() => {
                    setProfileOpen((v) => !v);
                    setNotifOpen(false);
                  }}
                  style={{
                    backgroundColor: 'var(--app-bar-rail)',
                    borderColor: 'var(--app-border)',
                    color: 'var(--app-bar-text)',
                  }}
                  className="h-9 pl-1.5 pr-2.5 rounded-xl border flex items-center gap-2 transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span
                    style={{
                      backgroundColor: 'var(--app-accent)',
                      color: 'var(--app-accent-ink)',
                    }}
                    className="w-6 h-6 rounded-lg text-[11px] font-mono font-semibold flex items-center justify-center shrink-0"
                  >
                    {initials}
                  </span>
                  <span
                    style={{ color: 'var(--app-bar-text)' }}
                    className="hidden sm:inline text-[13px] font-medium max-w-[140px] truncate"
                  >
                    {user.fullName}
                  </span>
                  <motion.span
                    animate={{ rotate: profileOpen ? 180 : 0 }}
                    transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                    className="inline-flex"
                  >
                    <ChevronDown
                      className="w-3.5 h-3.5 opacity-65"
                      aria-hidden="true"
                    />
                  </motion.span>
                </motion.button>

                <AnimatePresence>
                  {profileOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.96 }}
                      transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                      className="crest-popover absolute right-0 mt-3 w-76 bg-white text-[#18191F] border border-[#CFD8EE] rounded-2xl shadow-2xl z-40 py-2 origin-top-right"
                    >
                      <div className="px-4 py-2.5 border-b border-[#ECEFF4]">
                        <p className="text-sm font-semibold text-[#18191F]">{user.fullName}</p>
                        <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                          {user.institutionalId} · {userRoleLabel}
                        </p>
                      </div>

                      {/* Settings & 6-Theme Customization Studio Trigger */}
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
                            const pLabel = getRoleDisplayLabel(
                              persona.role,
                              persona.canReviewQueue
                            );
                            return (
                              <motion.button
                                key={persona.id}
                                type="button"
                                whileHover={{ x: 2 }}
                                transition={{ duration: 0.14 }}
                                onClick={() => handleSwitchPersona(persona.email)}
                                className={`w-full px-4 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  isCurrent
                                    ? 'bg-[#F5F7FF] text-[#2E3FD1] font-semibold'
                                    : 'text-slate-700 hover:bg-[#F8F9FB]'
                                }`}
                              >
                                <span className="truncate">
                                  {persona.fullName}
                                  <span className="text-slate-400 font-normal"> · {pLabel}</span>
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
                style={{
                  backgroundColor: 'var(--app-bar-rail)',
                  borderColor: 'var(--app-border)',
                  color: 'var(--app-bar-text)',
                }}
                className="md:hidden w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer"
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
                transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                aria-label="Mobile Navigation"
                style={{ borderColor: 'var(--app-divider)' }}
                className="md:hidden overflow-hidden border-t"
              >
                <div className="px-3 py-2.5 grid grid-cols-2 gap-1.5">
                  {visibleNav.map((item) => {
                    const active = isActive(item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileNavOpen(false)}
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--app-accent)',
                                color: 'var(--app-accent-ink)',
                              }
                            : { color: 'var(--app-bar-text)' }
                        }
                        className="px-3 py-2.5 rounded-xl text-sm font-medium text-center transition-opacity hover:opacity-85"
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
      </div>

      <main
        className={`flex-1 w-full max-w-[1280px] mx-auto px-3 sm:px-6 py-6 sm:py-8 ${
          isPortfolioRoute ? '' : 'crest-themed-scope'
        }`}
      >
        <PageTransition key={location.pathname}>{children}</PageTransition>
      </main>

      <footer
        style={{
          backgroundColor: 'var(--app-bar-bg)',
          borderColor: 'var(--app-border)',
          color: 'var(--app-ink-muted)',
        }}
        className="border-t mt-auto backdrop-blur-md transition-colors duration-300"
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
