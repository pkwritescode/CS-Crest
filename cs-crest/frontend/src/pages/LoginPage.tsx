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

const ROLE_DESCRIPTIONS: Record<UserRole, { label: string; summary: string }> = {
  STUDENT: {
    label: 'Student',
    summary: 'Portfolio & submissions',
  },
  TEACHER: {
    label: 'Faculty',
    summary: 'OD rosters & verification',
  },
  ADMIN: {
    label: 'Admin',
    summary: 'Routing & audit log',
  },
  REVIEWER: {
    label: 'Reviewer',
    summary: 'Student directory & transcripts',
  },
};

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
    title: 'Automated Routing',
    body: 'Department-matched review with documentary evidence.',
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
      navigate(getDefaultRouteForRole(signedIn.role));
    }
  };

  const handlePersonaLogin = async (email: string) => {
    setBusyKey(email);
    const signedIn = await signInAsPersona(email);
    setBusyKey(null);
    if (signedIn) {
      navigate(getDefaultRouteForRole(signedIn.role));
    }
  };

  return (
    <div className="min-h-screen crest-canvas flex flex-col">
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
        className="bg-[#15171E] border-b border-[#2A2D39] text-white shadow-[0_4px_20px_-6px_rgba(0,0,0,0.28)]"
      >
        <div className="max-w-[1240px] mx-auto px-6 h-15 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <motion.span
              whileHover={{ scale: 1.08 }}
              transition={SPRING_SNAPPY}
              className="w-7 h-7 rounded-[3px] bg-[#2E3FD1] text-white flex items-center justify-center shadow-[0_2px_10px_rgba(46,63,209,0.45)]"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </motion.span>
            <span className="font-display text-lg font-semibold tracking-tight">
              CS Crest
            </span>
          </div>
          <span className="text-xs font-mono text-slate-400">
            cscrest.institutional.edu
          </span>
        </div>
      </motion.header>

      <main className="flex-1 max-w-[1240px] w-full mx-auto px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Deep Obsidian Architectural Mandate Panel */}
        <motion.section
          initial={{ opacity: 0, x: -20, filter: 'blur(3px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.56, ease: EASE_OUT_EXPO }}
          className="lg:col-span-6 crest-dark-grid text-white rounded-[3px] border border-[#2C3040] overflow-hidden flex flex-col justify-between shadow-[0_18px_40px_-16px_rgba(15,17,24,0.5)]"
        >
          <TopAccentLine color="bg-gradient-to-r from-[#2E3FD1] via-[#6E7BFF] to-[#2E3FD1]" delay={0.14} />

          {/* Subtle drifting atmospheric ambient glow */}
          <div
            aria-hidden="true"
            className="crest-ambient-orb pointer-events-none absolute -top-24 -left-16 w-80 h-80 rounded-full bg-[#2E3FD1]/25 blur-3xl"
          />

          <div className="relative z-10 p-8 sm:p-10 flex-1 flex flex-col justify-between gap-10">
            <div className="space-y-3">
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.44, delay: 0.12, ease: EASE_OUT_EXPO }}
                className="text-xs font-mono font-medium tracking-wide text-[#93A0FF]"
              >
                CS Crest
              </motion.p>
              <motion.h1
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.54, delay: 0.18, ease: EASE_OUT_EXPO }}
                className="font-display text-3xl sm:text-4xl font-semibold text-white leading-tight text-balance"
              >
                Verified student records, built to last.
              </motion.h1>
            </div>

            <StaggerContainer
              delayChildren={0.32}
              staggerDelay={0.09}
              className="border-t border-[#2E3242] pt-6 space-y-5"
            >
              {PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <StaggerItem key={pillar.title}>
                    <div className="group flex items-start gap-3.5">
                      <span
                        className={`w-8 h-8 rounded-[3px] border flex items-center justify-center shrink-0 mt-0.5 transition-transform duration-200 group-hover:scale-105 ${pillar.boxBg}`}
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

        {/* Right: Crisp 3px Institutional Sign-In Box */}
        <motion.section
          initial={{ opacity: 0, x: 20, filter: 'blur(3px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.56, delay: 0.08, ease: EASE_OUT_EXPO }}
          className="lg:col-span-6 flex"
        >
          <div className="w-full crest-box overflow-hidden flex flex-col">
            <TopAccentLine delay={0.2} />
            <div className="p-7 sm:p-9 flex-1 flex flex-col justify-between gap-6">
              <div className="space-y-6">
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.42, delay: 0.16, ease: EASE_OUT_EXPO }}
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
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.22, ease: EASE_OUT_EXPO }}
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
                  delayChildren={0.28}
                  staggerDelay={0.065}
                  className="space-y-2.5"
                >
                  {personas.map((persona) => {
                    const info = ROLE_DESCRIPTIONS[persona.role];
                    const isLoading = busyKey === persona.email;
                    return (
                      <StaggerItem key={persona.id}>
                        <motion.button
                          type="button"
                          whileHover={{ x: 4 }}
                          whileTap={{ scale: 0.99 }}
                          transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                          onClick={() => handlePersonaLogin(persona.email)}
                          disabled={busyKey !== null}
                          className="group w-full text-left p-3.5 rounded-[3px] border border-[#D9DDE5] bg-[#FAFBFD] hover:border-[#2E3FD1] hover:bg-white hover:shadow-[0_6px_18px_-8px_rgba(46,63,209,0.22)] transition-all duration-200 flex items-center justify-between gap-4 disabled:opacity-60 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm font-semibold text-[#18191F] group-hover:text-[#2E3FD1] transition-colors">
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
