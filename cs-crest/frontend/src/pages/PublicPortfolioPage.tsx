import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowUpRight, Layers, ShieldCheck } from 'lucide-react';
import {
  buildCollageVisualMap,
  getAchievementVisual,
  getDefaultPortraitForStudent,
  getPortfolioTheme,
} from '../domain/themes.ts';
import {
  AchievementGalleryModal,
  type GalleryAchievementItem,
} from '../components/common/AchievementGalleryModal.tsx';
import {
  AnimatedCounter,
  EASE_OUT_EXPO,
  RevealBlock,
  SPRING_SNAPPY,
} from '../components/motion/MotionPrimitives.tsx';
import type { ApiEnvelope, PublicPortfolioPayload } from '../types/crest.ts';

const THEME_BG_CLASS: Record<string, string> = {
  'executive-obsidian': 'crest-shell-grid',
  'editorial-ivory': 'theme-bg-editorial',
  'retro-arcade': 'theme-bg-retro-crt',
  'indie-zine': 'theme-bg-indie-dots',
  'midnight-gold': 'theme-bg-noir-gold',
  'retro-mac': 'theme-bg-retro-mac',
};

function getYearShort(dateStr: string): string {
  return dateStr?.slice(0, 4) || '';
}

export function PublicPortfolioPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<PublicPortfolioPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [inspectEntry, setInspectEntry] = useState<GalleryAchievementItem | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setNotFound(false);
      try {
        const res = await fetch(`/api/v1/public/portfolios/${encodeURIComponent(token || '')}`);
        const payload = (await res.json()) as ApiEnvelope<PublicPortfolioPayload>;
        if (!active) return;
        if (!res.ok || !payload.success || !payload.data) {
          setNotFound(true);
        } else {
          setData(payload.data);
        }
      } catch {
        if (active) setNotFound(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [token]);

  const theme = getPortfolioTheme(data?.header.portfolioTheme);
  const c = theme.classes;

  useEffect(() => {
    if (!data) return;
    const prevTheme = document.documentElement.dataset.theme;
    const prevMode = document.documentElement.dataset.themeMode;
    document.documentElement.dataset.theme = theme.id;
    document.documentElement.dataset.themeMode = theme.isDark ? 'dark' : 'light';
    return () => {
      if (prevTheme) document.documentElement.dataset.theme = prevTheme;
      if (prevMode) document.documentElement.dataset.themeMode = prevMode;
    };
  }, [data, theme.id, theme.isDark]);

  const entries = useMemo(() => {
    if (!data) return [];
    if (categoryFilter === 'ALL') return data.entries;
    return data.entries.filter((e) => e.categoryId === categoryFilter);
  }, [data, categoryFilter]);

  const categoryTabs = useMemo(() => {
    if (!data) return [];
    const counts = new Map<string, { id: string; name: string; count: number }>();
    for (const e of data.entries) {
      const existing = counts.get(e.categoryId);
      if (existing) existing.count += 1;
      else counts.set(e.categoryId, { id: e.categoryId, name: e.categoryName, count: 1 });
    }
    return [
      { id: 'ALL', label: 'All', count: data.entries.length },
      ...Array.from(counts.values())
        .sort((a, b) => b.count - a.count)
        .map((item) => ({ id: item.id, label: item.name, count: item.count })),
    ];
  }, [data]);

  const visualMap = useMemo(() => buildCollageVisualMap(entries), [entries]);
  const getTileImg = (entry: GalleryAchievementItem, idx: number) =>
    entry.galleryUrls?.[0] ||
    visualMap[entry.id] ||
    getAchievementVisual(entry.categoryName, entry.title, idx);

  if (loading) {
    return (
      <div className="min-h-screen crest-shell-grid p-4 sm:p-8 flex items-center justify-center">
        <div className="w-full max-w-[1160px] space-y-6">
          <div className="h-14 rounded-2xl crest-shimmer" />
          <div className="h-[340px] rounded-[32px] crest-shimmer" />
        </div>
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="min-h-screen crest-shell-grid flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[28px] bg-white border border-[#CFD8EE] shadow-xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EEF2FF] text-[#2E3FD1] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#18191F]">Link unavailable</h1>
          <p className="text-sm text-slate-600">
            This shared portfolio link is invalid, expired, or turned off by the student.
          </p>
          <Link
            to="/login"
            className="inline-flex items-center justify-center h-10 px-5 rounded-xl bg-[#2E3FD1] text-white text-sm font-medium hover:bg-[#2230AE] transition-colors"
          >
            Go to CS Crest
          </Link>
        </div>
      </div>
    );
  }

  const { header } = data;
  const portraitUrl = getDefaultPortraitForStudent(header.fullName, header.portraitUrl);
  const bgClass = THEME_BG_CLASS[theme.id] || 'crest-shell-grid';
  const heroIsDark = theme.isDark || theme.id === 'executive-obsidian';

  return (
    <div
      style={{ backgroundColor: 'var(--app-canvas)', color: 'var(--app-ink)' }}
      className={`min-h-screen flex flex-col ${bgClass}`}
    >
      {/* Minimal Floating Header */}
      <div className="sticky top-0 z-30 px-3 sm:px-6 pt-3">
        <header
          style={{
            backgroundColor: 'var(--app-bar-bg)',
            borderColor: 'var(--app-border)',
            color: 'var(--app-bar-text)',
          }}
          className="max-w-[1160px] mx-auto h-14 px-4 rounded-2xl border backdrop-blur-xl shadow-[0_12px_30px_-14px_rgba(15,23,42,0.22)] flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2.5">
            <span
              style={{
                backgroundColor: 'var(--app-accent)',
                color: 'var(--app-accent-ink)',
              }}
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-display text-[17px] font-semibold tracking-tight">CS Crest</span>
          </div>

          <span
            style={{ color: 'var(--app-ink-muted)' }}
            className="inline-flex items-center gap-1.5 text-xs font-medium"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#0F6E43]" aria-hidden="true" />
            Verified Portfolio
          </span>
        </header>
      </div>

      <main className="flex-1 w-full max-w-[1160px] mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-7">
        {/* Hero Section */}
        <RevealBlock delay={0.02} distance={14}>
          <section className={`relative overflow-hidden ${c.heroCard}`}>
            {heroIsDark && (
              <div
                aria-hidden="true"
                style={{ backgroundColor: theme.preview.accent }}
                className="crest-ambient-orb pointer-events-none absolute -top-28 -right-24 w-96 h-96 rounded-full opacity-20 blur-3xl"
              />
            )}
            <div className="relative z-10 p-5 sm:p-8 lg:p-11 grid grid-cols-1 sm:grid-cols-12 gap-6 sm:gap-8 items-center">
              <div className="sm:col-span-7 space-y-4 min-w-0">
                <div
                  className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${c.monoFont} tabular-nums ${
                    heroIsDark ? 'text-slate-300' : c.mutedText
                  }`}
                >
                  <span className={`font-semibold ${heroIsDark ? 'text-[#A5B4FC]' : c.accentText}`}>
                    {header.rollNumber}
                  </span>
                  <span className="opacity-35">·</span>
                  <span>
                    {header.grade} {header.section}
                  </span>
                  {header.house && (
                    <>
                      <span className="opacity-35">·</span>
                      <span className={c.bodyFont}>{header.house}</span>
                    </>
                  )}
                </div>

                <h1
                  className={`${c.displayFont} text-[clamp(2rem,4.4vw,3.5rem)] font-semibold tracking-tight leading-[1.04] text-balance ${
                    heroIsDark ? 'text-white' : c.heading
                  }`}
                >
                  {header.fullName}
                </h1>

                {header.academicFocus && (
                  <p className={`text-sm sm:text-base lg:text-lg font-medium ${heroIsDark ? 'text-slate-200' : c.accentText}`}>
                    {header.academicFocus}
                  </p>
                )}

                {header.portfolioBio && (
                  <p className={`text-xs sm:text-sm max-w-xl ${heroIsDark ? 'text-slate-300/85' : c.bodyText}`}>
                    {header.portfolioBio}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2.5 max-w-md pt-2">
                  <div className={`px-3 py-2.5 ${c.statTile}`}>
                    <p className={`text-lg sm:text-2xl font-semibold ${c.monoFont} ${heroIsDark ? 'text-white' : c.heading}`}>
                      <AnimatedCounter value={header.verifiedCount} />
                    </p>
                    <p className={`text-[11px] mt-0.5 ${heroIsDark ? 'text-slate-400' : c.mutedText}`}>
                      Verified
                    </p>
                  </div>
                  <div className={`px-3 py-2.5 ${c.statTile}`}>
                    <p className={`text-lg sm:text-2xl font-semibold ${c.monoFont} ${heroIsDark ? 'text-[#A5B4FC]' : c.accentText}`}>
                      <AnimatedCounter value={header.schoolOdCount} />
                    </p>
                    <p className={`text-[11px] mt-0.5 ${heroIsDark ? 'text-slate-400' : c.mutedText}`}>
                      School OD
                    </p>
                  </div>
                  <div className={`px-3 py-2.5 ${c.statTile}`}>
                    <p className={`text-lg sm:text-2xl font-semibold ${c.monoFont} ${heroIsDark ? 'text-[#34D399]' : c.verifiedText}`}>
                      <AnimatedCounter value={header.externalVerifiedCount} />
                    </p>
                    <p className={`text-[11px] mt-0.5 ${heroIsDark ? 'text-slate-400' : c.mutedText}`}>
                      External
                    </p>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-5 flex justify-center sm:justify-end">
                <div
                  className={`relative w-full max-w-[240px] sm:max-w-[270px] lg:max-w-[310px] aspect-[3/4] overflow-hidden ${c.heroPortraitFrame}`}
                >
                  <img
                    src={portraitUrl}
                    alt={header.fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 to-transparent"
                  />
                  <div className="absolute bottom-3 inset-x-3 flex items-center justify-between text-xs text-white/95 px-1">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <ShieldCheck className="w-4 h-4 text-[#34D399]" />
                      Verified
                    </span>
                    <span className={`${c.monoFont} text-[11px] opacity-85 tabular-nums`}>
                      &apos;{String(header.enrollmentYear + 4).slice(-2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </RevealBlock>

        {/* Category Filter Tabs */}
        {categoryTabs.length > 1 && (
          <div className={`inline-flex flex-wrap items-center gap-1 ${c.controlShell}`}>
            {categoryTabs.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`relative px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                    active ? 'font-semibold' : c.inactiveTab
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="public-category-tabs"
                      transition={SPRING_SNAPPY}
                      className={`absolute inset-0 ${c.activeTab}`}
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                  <span className={`relative z-10 ${c.monoFont} text-[11px] opacity-70 tabular-nums`}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Achievements Visual Collage */}
        {entries.length === 0 ? (
          <div className={`p-12 text-center ${c.card}`}>
            <p className={`text-sm font-medium ${c.mutedText}`}>No verified achievements yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 auto-rows-[220px] gap-4 sm:gap-5">
            {entries.map((entry, idx) => {
              const img = getTileImg(entry, idx);
              const isHeroTile = idx === 0 && entries.length >= 2;
              const spanClass = isHeroTile
                ? 'md:col-span-7 md:row-span-2'
                : idx === 1 || idx === 2
                  ? 'md:col-span-5'
                  : idx % 2 === 1
                    ? 'md:col-span-7'
                    : 'md:col-span-5';
              const photoCount = entry.galleryUrls?.length ?? 0;

              return (
                <motion.article
                  key={entry.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.34, delay: Math.min(idx * 0.045, 0.24), ease: EASE_OUT_EXPO }}
                  whileHover={{ y: -4 }}
                  onClick={() => setInspectEntry(entry)}
                  className={`group relative cursor-pointer overflow-hidden bg-[#121520] ${
                    isHeroTile ? c.featuredCard : c.card
                  } ${spanClass}`}
                >
                  <img
                    src={img}
                    alt={entry.title}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/10"
                  />
                  <div className="relative z-10 p-4 flex items-center justify-between text-white/90">
                    <span className="w-8 h-8 rounded-full bg-black/45 backdrop-blur-sm border border-white/15 flex items-center justify-center">
                      <ShieldCheck className="w-4 h-4 text-[#34D399]" />
                    </span>
                    <div className="flex items-center gap-1.5">
                      {photoCount > 1 && (
                        <span className={`${c.monoFont} text-[11px] px-2 py-1 rounded-lg bg-black/45 backdrop-blur-sm inline-flex items-center gap-1 tabular-nums`}>
                          <Layers className="w-3 h-3" />
                          {photoCount}
                        </span>
                      )}
                      <span className={`${c.monoFont} text-[11px] px-2.5 py-1 rounded-lg bg-black/45 backdrop-blur-sm tabular-nums`}>
                        {getYearShort(entry.eventDate)}
                      </span>
                    </div>
                  </div>
                  <div className="absolute bottom-0 inset-x-0 z-10 p-4 sm:p-6 flex items-end justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className={`${c.monoFont} text-[11px] text-white/80`}>{entry.categoryName}</p>
                      <h3
                        className={`${c.displayFont} ${
                          isHeroTile ? 'text-xl sm:text-3xl' : 'text-base sm:text-xl'
                        } font-semibold text-white leading-snug line-clamp-2`}
                      >
                        {entry.title}
                      </h3>
                    </div>
                    <span className="w-8 h-8 rounded-full bg-white/15 group-hover:bg-white text-white group-hover:text-[#121520] backdrop-blur-sm flex items-center justify-center shrink-0 transition-colors">
                      <ArrowUpRight className="w-4 h-4" />
                    </span>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </main>

      <footer
        style={{
          backgroundColor: 'var(--app-bar-bg)',
          borderColor: 'var(--app-border)',
          color: 'var(--app-ink-muted)',
        }}
        className="border-t mt-auto backdrop-blur-md"
      >
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-4 flex items-center justify-between text-xs">
          <span>CS Crest · Verified Student Record</span>
          <span className="font-mono opacity-80">Read-only</span>
        </div>
      </footer>

      <AchievementGalleryModal
        entry={inspectEntry}
        fallbackImgUrl={inspectEntry ? getTileImg(inspectEntry, 0) : ''}
        theme={theme}
        onClose={() => setInspectEntry(null)}
        canEdit={false}
      />
    </div>
  );
}
