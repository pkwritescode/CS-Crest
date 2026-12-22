import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { getDefaultRouteForRole } from '../components/common/AppShell.tsx';
import { AntigravityParticles } from '../components/motion/AntigravityParticles.tsx';
import {
  AnimatedBanner,
  EASE_OUT_EXPO,
  SPRING_SNAPPY,
} from '../components/motion/MotionPrimitives.tsx';

function GoogleMark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function LoginPage() {
  const { authError, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [isLight, setIsLight] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('crest-login-theme') === 'light';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('crest-login-theme', isLight ? 'light' : 'dark');
    } catch {
      // Ignore storage errors
    }
  }, [isLight]);

  const handleGoogleLogin = async () => {
    setBusy(true);
    const signedIn = await signInWithGoogle();
    setBusy(false);
    if (signedIn) {
      navigate(getDefaultRouteForRole(signedIn.role, signedIn.canReviewQueue));
    }
  };

  return (
    <div
      className={`relative min-h-screen w-full overflow-hidden flex flex-col transition-colors duration-300 ${
        isLight ? 'bg-[#F4F6FB] text-[#11131A]' : 'bg-[#070911] text-white'
      }`}
    >
      {/* Subtle radial vignette backdrop behind isometric dot matrix */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 transition-opacity duration-300"
        style={{
          backgroundImage: isLight
            ? 'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(46, 63, 209, 0.09), transparent 65%), radial-gradient(ellipse 60% 50% at 50% 100%, rgba(14, 165, 233, 0.06), transparent 70%)'
            : 'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(56, 78, 224, 0.15), transparent 65%), radial-gradient(ellipse 60% 50% at 50% 100%, rgba(16, 185, 129, 0.05), transparent 70%)',
        }}
      />

      {/* Subtle isometric dot ripple background */}
      <AntigravityParticles mode={isLight ? 'light' : 'dark'} />

      {/* Minimal Floating Glass Header */}
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
        className="relative z-10 w-full max-w-[1280px] mx-auto px-5 sm:px-8 pt-6 flex items-center justify-between"
      >
        <div className="flex items-center gap-2.5">
          <motion.span
            whileHover={{ scale: 1.07, rotate: -4 }}
            transition={SPRING_SNAPPY}
            className={`w-8 h-8 rounded-xl bg-gradient-to-br from-[#2E3FD1] to-[#5B6CFF] text-white flex items-center justify-center border border-white/20 ${
              isLight
                ? 'shadow-[0_6px_18px_-4px_rgba(46,63,209,0.45)]'
                : 'shadow-[0_0_24px_-4px_rgba(78,108,255,0.75)]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </motion.span>
          <span
            className={`font-display text-[18px] font-semibold tracking-tight transition-colors duration-300 ${
              isLight ? 'text-[#11131A]' : 'text-white'
            }`}
          >
            CS Crest
          </span>
        </div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.96 }}
          transition={SPRING_SNAPPY}
          onClick={() => setIsLight((prev) => !prev)}
          aria-pressed={isLight}
          aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
          title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
          className={`inline-flex items-center gap-2 h-8 px-3 rounded-full border backdrop-blur-md text-[11px] font-mono transition-colors duration-300 cursor-pointer ${
            isLight
              ? 'bg-white/80 border-[#D2DAE9] text-slate-700 hover:bg-white shadow-xs'
              : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/[0.1]'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${
              isLight
                ? 'bg-[#2E3FD1] shadow-[0_0_8px_rgba(46,63,209,0.75)]'
                : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
            }`}
          />
          csacademy.in
        </motion.button>
      </motion.header>

      {/* Centered Frosted Glass Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 py-10">
        <motion.section
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
          className={`relative w-full max-w-[448px] rounded-[28px] backdrop-blur-2xl border overflow-hidden transition-colors duration-300 ${
            isLight
              ? 'bg-white/78 border-[#D7DFEF] shadow-[0_28px_70px_-24px_rgba(24,34,72,0.18),0_0_0_1px_rgba(255,255,255,0.9)_inset]'
              : 'bg-[#0D1120]/72 border-white/[0.12] shadow-[0_32px_90px_-20px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.04)_inset]'
          }`}
        >
          {/* Top luminous hairline accent */}
          <div
            aria-hidden="true"
            className={`h-px w-full bg-gradient-to-r from-transparent to-transparent ${
              isLight ? 'via-[#2E3FD1]/55' : 'via-[#6E7BFF]/80'
            }`}
          />

          <div className="p-8 sm:p-10 flex flex-col items-center text-center">
            {/* Emblem */}
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT_EXPO }}
              className="relative mb-6"
            >
              <div
                aria-hidden="true"
                className={`absolute inset-0 -m-2.5 rounded-2xl blur-xl ${
                  isLight ? 'bg-[#2E3FD1]/18' : 'bg-[#4E6CFF]/20'
                }`}
              />
              <div
                className={`relative w-14 h-14 rounded-2xl bg-gradient-to-br from-[#2E3FD1] via-[#4A5BF0] to-[#6E7BFF] flex items-center justify-center border border-white/25 ${
                  isLight
                    ? 'shadow-[0_12px_28px_-8px_rgba(46,63,209,0.5)]'
                    : 'shadow-[0_12px_32px_-8px_rgba(78,108,255,0.75)]'
                }`}
              >
                <ShieldCheck className="w-7 h-7 text-white" aria-hidden="true" />
              </div>
            </motion.div>

            {/* Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.12, ease: EASE_OUT_EXPO }}
              className={`font-display text-[32px] sm:text-[36px] font-semibold tracking-tight leading-[1.1] transition-colors duration-300 ${
                isLight ? 'text-[#11131A]' : 'text-white'
              }`}
            >
              Verified student records,{' '}
              <span
                className={`bg-gradient-to-r bg-clip-text text-transparent ${
                  isLight
                    ? 'from-[#2230AE] via-[#2E3FD1] to-[#0284C7]'
                    : 'from-[#8EA2FF] via-[#67E8F9] to-[#A78BFA]'
                }`}
              >
                built to last.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.46, delay: 0.18, ease: EASE_OUT_EXPO }}
              className={`mt-3.5 text-sm leading-relaxed max-w-[34ch] transition-colors duration-300 ${
                isLight ? 'text-slate-600' : 'text-slate-300/85'
              }`}
            >
              Sign in with your CS Academy Google account to access portfolios, On-Duty approvals,
              and faculty verification.
            </motion.p>

            {/* Error Banner */}
            <AnimatedBanner
              show={Boolean(authError)}
              role="alert"
              className={`mt-5 w-full p-3 rounded-xl border text-xs text-left ${
                isLight
                  ? 'border-rose-300 bg-rose-50 text-rose-700'
                  : 'border-rose-400/30 bg-rose-500/12 text-rose-200'
              }`}
            >
              {authError}
            </AnimatedBanner>

            {/* Primary Google SSO Button */}
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.24, ease: EASE_OUT_EXPO }}
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.985 }}
              onClick={handleGoogleLogin}
              disabled={busy}
              className={`group relative mt-7 w-full h-12 px-5 rounded-2xl text-sm font-semibold inline-flex items-center justify-center gap-3 transition-all duration-200 disabled:opacity-70 cursor-pointer overflow-hidden ${
                isLight
                  ? 'bg-[#11131A] hover:bg-[#1E2230] text-white shadow-[0_14px_28px_-10px_rgba(17,19,26,0.38)]'
                  : 'bg-white hover:bg-[#F5F7FF] text-[#11131A] shadow-[0_14px_34px_-10px_rgba(99,124,255,0.55),0_1px_0_rgba(255,255,255,0.9)_inset]'
              }`}
            >
              {/* Subtle sheen on hover */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent to-transparent ${
                  isLight ? 'via-white/15' : 'via-indigo-200/40'
                }`}
              />
              {busy ? (
                <span
                  className={`w-4 h-4 rounded-full border-2 animate-spin ${
                    isLight
                      ? 'border-white/30 border-t-white'
                      : 'border-[#2E3FD1]/30 border-t-[#2E3FD1]'
                  }`}
                />
              ) : (
                <GoogleMark className="w-[18px] h-[18px] shrink-0" />
              )}
              <span className="relative">
                {busy ? 'Connecting to Google...' : 'Continue with Google'}
              </span>
            </motion.button>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
