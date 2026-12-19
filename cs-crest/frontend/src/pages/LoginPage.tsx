import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, CheckCircle2, FileCheck2, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { getDefaultRouteForRole } from '../components/common/AppShell.tsx';
import {
  AnimatedBanner,
  EASE_OUT_EXPO,
  SPRING_SNAPPY,
  StaggerContainer,
  StaggerItem,
  TopAccentLine,
} from '../components/motion/MotionPrimitives.tsx';
import type { UserRole } from '../types/crest.ts';

function getPersonaInfo(role: UserRole, canReviewQueue?: boolean): { label: string; summary: string } {
  if (role === 'STUDENT') {
    return { label: 'Student', summary: 'Portfolio & submissions' };
  }
  if (role === 'TEACHER') {
    return canReviewQueue
      ? { label: 'Faculty · Verifier', summary: 'On-Duty, directory & review queue' }
      : { label: 'Faculty', summary: 'On-Duty & student directory' };
  }
  return { label: 'Admin', summary: 'Queue access, routing & audit log' };
}

const PILLARS = [
  {
    icon: CheckCircle2,
    iconColor: 'text-[#34D399]',
    boxBg: 'bg-[#34D399]/10 border-[#34D399]/25',
    title: '100% Faculty-Verified',
    body: 'Only confirmed On-Duty and verified external honors appear.',
  },
  {
    icon: FileCheck2,
    iconColor: 'text-[#8C98FF]',
    boxBg: 'bg-[#6E7BFF]/12 border-[#6E7BFF]/30',
    title: 'Delegated Review Queue',
    body: 'All faculty run On-Duty; designated reviewers verify entries.',
  },
  {
    icon: Lock,
    iconColor: 'text-slate-200',
    boxBg: 'bg-white/8 border-white/15',
    title: 'Immutable Audit Trail',
    body: 'Append-only records built to last across cohorts.',
  },
];

export function LoginPage() {
  const { personas, authError, signInWithGoogle, signInAsPersona } = useAuth();
  const navigate = useNavigate();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setBusyKey('google');
    const signedIn = await signInWithGoogle();
    setBusyKey(null);
    if (signedIn) {
      navigate(getDefaultRouteForRole(signedIn.role, signedIn.canReviewQueue));
    }
  };

  const handlePersonaLogin = async (email: string) => {
    setBusyKey(email);
    const signedIn = await signInAsPersona(email);
    setBusyKey(null);
    if (signedIn) {
      navigate(getDefaultRouteForRole(signedIn.role, signedIn.canReviewQueue));
    }
  };

  return (
    <div className="min-h-screen crest-canvas flex flex-col">
      {/* Matching Floating Architectural Top Bar */}
      <div className="sticky top-0 z-30 px-3 sm:px-6 pt-3">
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: EASE_OUT_EXPO }}
          className="max-w-[1240px] mx-auto h-14 px-4 rounded-2xl bg-white/86 backdrop-blur-xl border border-[#CFD8EE] shadow-[0_12px_30px_-14px_rgba(24,34,72,0.18),inset_0_1px_0_rgba(255,255,255,0.85)] flex items-center justify-between"
        >
          <div className="flex items-center gap-2.5">
            <motion.span
              whileHover={{ scale: 1.07, rotate: -3 }}
              transition={SPRING_SNAPPY}
              className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#2E3FD1] to-[#4A5BF0] text-white flex items-center justify-center shadow-[0_4px_14px_-2px_rgba(46,63,209,0.5)]"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </motion.span>
            <span className="font-display text-[17px] font-semibold tracking-tight text-[#18191F]">
              CS Crest
            </span>
          </div>
          <span className="hidden sm:inline text-xs font-mono text-slate-500">
            cscrest.institutional.edu
          </span>
        </motion.header>
      </div>

      <main className="flex-1 max-w-[1240px] w-full mx-auto px-3 sm:px-6 py-6 sm:py-10 lg:py-12 grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left: Deep Obsidian Architectural Mandate Panel */}
        <motion.section
          initial={{ opacity: 0, x: -16, filter: 'blur(2.5px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
          className="md:col-span-5 lg:col-span-6 crest-dark-grid text-white rounded-2xl border border-[#2C3040] overflow-hidden flex flex-col justify-between shadow-[0_18px_40px_-16px_rgba(15,17,24,0.5)]"
        >
          <TopAccentLine color="bg-gradient-to-r from-[#2E3FD1] via-[#6E7BFF] to-[#2E3FD1]" delay={0.1} />

          <div
            aria-hidden="true"
            className="crest-ambient-orb pointer-events-none absolute -top-24 -left-16 w-80 h-80 rounded-full bg-[#2E3FD1]/25 blur-3xl"
          />

          <div className="relative z-10 p-6 sm:p-8 lg:p-10 flex-1 flex flex-col justify-between gap-8 lg:gap-10">
            <div className="space-y-3">
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.34, delay: 0.08, ease: EASE_OUT_EXPO }}
                className="text-xs font-mono font-medium tracking-wide text-[#93A0FF]"
              >
                CS Crest
              </motion.p>
              <motion.h1
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.14, ease: EASE_OUT_EXPO }}
                className="font-display text-[clamp(1.75rem,3.4vw,2.6rem)] font-semibold text-white leading-[1.08] text-balance"
              >
                Verified student records, built to last.
              </motion.h1>
            </div>

            <StaggerContainer
              delayChildren={0.22}
              staggerDelay={0.07}
              className="border-t border-[#2E3242] pt-6 space-y-4 sm:space-y-5"
            >
              {PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <StaggerItem key={pillar.title}>
                    <div className="group flex items-start gap-3.5">
                      <span
                        className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 transition-transform duration-200 group-hover:scale-105 ${pillar.boxBg}`}
                      >
                        <Icon className={`w-4 h-4 ${pillar.iconColor}`} aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="font-sans text-sm font-semibold text-white">
                          {pillar.title}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-400 mt-0.5 leading-relaxed">
                          {pillar.body}
                        </p>
                      </div>
                    </div>
                  </StaggerItem>
                );
              })}
            </StaggerContainer>
          </div>
        </motion.section>

        {/* Right: Kotlin-Style Rounded Sign-In Box */}
        <motion.section
          initial={{ opacity: 0, x: 16, filter: 'blur(2.5px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.42, delay: 0.06, ease: EASE_OUT_EXPO }}
          className="md:col-span-7 lg:col-span-6 flex"
        >
          <div className="w-full crest-box overflow-hidden flex flex-col">
            <TopAccentLine delay={0.14} />
            <div className="p-6 sm:p-8 lg:p-9 flex-1 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.12, ease: EASE_OUT_EXPO }}
                >
                  <h2 className="font-display text-2xl font-semibold text-[#18191F]">
                    Sign in
                  </h2>
                </motion.div>

                <AnimatedBanner
                  show={Boolean(authError)}
                  role="alert"
                  className="p-3.5 rounded-xl border border-[#B42318]/30 bg-[#FEF3F2] text-sm text-[#B42318]"
                >
                  {authError}
                </AnimatedBanner>

                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.16, ease: EASE_OUT_EXPO }}
                  whileTap={{ scale: 0.985 }}
                  onClick={handleGoogleLogin}
                  disabled={busyKey !== null}
                  className="w-full h-11 px-4 rounded-xl crest-btn-primary text-sm font-medium flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  {busyKey === 'google'
                    ? 'Connecting...'
                    : 'Continue with Google SSO'}
                </motion.button>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-[#E5E8EE]" />
                  <span className="mx-3 text-xs text-slate-500">Or select a profile</span>
                  <div className="flex-grow border-t border-[#E5E8EE]" />
                </div>

                <StaggerContainer
                  delayChildren={0.2}
                  staggerDelay={0.05}
                  className="space-y-2.5"
                >
                  {personas.map((persona) => {
                    const info = getPersonaInfo(persona.role, persona.canReviewQueue);
                    const isLoading = busyKey === persona.email;
                    return (
                      <StaggerItem key={persona.id}>
                        <motion.button
                          type="button"
                          whileHover={{ x: 3 }}
                          whileTap={{ scale: 0.99 }}
                          transition={SPRING_SNAPPY}
                          onClick={() => handlePersonaLogin(persona.email)}
                          disabled={busyKey !== null}
                          className="group w-full text-left p-3.5 rounded-xl border border-[#CFD8EE] bg-[#F8FAFF] hover:border-[#2E3FD1] hover:bg-white hover:shadow-[0_8px_20px_-10px_rgba(46,63,209,0.26)] transition-all duration-200 flex items-center justify-between gap-4 disabled:opacity-60 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-[#18191F] group-hover:text-[#2E3FD1] transition-colors">
                              <span>{info.label}</span>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-normal text-slate-600 truncate">
                                {persona.fullName}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                              {info.summary}
                            </p>
                          </div>
                          <span className="text-xs font-medium text-[#2E3FD1] inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                            {isLoading ? 'Opening...' : 'Enter'}
                            <ArrowRight
                              className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1"
                              aria-hidden="true"
                            />
                          </span>
                        </motion.button>
                      </StaggerItem>
                    );
                  })}
                </StaggerContainer>
              </div>
            </div>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
