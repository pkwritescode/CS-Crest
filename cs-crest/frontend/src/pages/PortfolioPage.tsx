import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowUpRight,
  Camera,
  Clock,
  Download,
  FileText,
  Filter,
  LayoutGrid,
  ListTree,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiDownloadBlob, apiRequest } from '../services/apiClient.ts';
import { ACHIEVEMENT_LEVEL_LABELS } from '../domain/rules.ts';
import {
  PORTFOLIO_THEMES,
  buildCollageVisualMap,
  getAchievementVisual,
  getDefaultPortraitForStudent,
  getPortfolioTheme,
  type PortfolioThemeId,
  type PortfolioThemeSpec,
} from '../domain/themes.ts';
import { ThemeSettingsModal } from '../components/common/ThemeSettingsModal.tsx';
import {
  AnimatedBanner,
  AnimatedCounter,
  AnimatedDrawer,
  AnimatedModal,
  EASE_OUT_EXPO,
  ExpandablePanel,
  RevealBlock,
  SPRING_BOUNCY,
  SPRING_SNAPPY,
  StaggerContainer,
  StaggerItem,
  TopAccentLine,
} from '../components/motion/MotionPrimitives.tsx';
import type {
  AchievementLevel,
  ExternalSubmissionItem,
  PortfolioEntryItem,
  StudentPortfolioHeader,
} from '../types/crest.ts';

const STATUS_DISPLAY: Record<
  ExternalSubmissionItem['status'],
  { label: string; className: string }
> = {
  PENDING_VERIFICATION: { label: 'Pending', className: 'text-[#B45309]' },
  CLARIFICATION_REQUESTED: { label: 'Clarify', className: 'text-[#B42318]' },
  VERIFIED: { label: 'Verified', className: 'text-[#0F6E43]' },
  REJECTED: { label: 'Rejected', className: 'text-[#B42318]' },
};

type ViewMode = 'collage' | 'timeline';

function getYearShort(dateStr: string): string {
  return dateStr?.slice(0, 4) || '';
}

function getActiveTabTextColor(themeId: PortfolioThemeId): string {
  if (themeId === 'indie-zine') return 'text-[#FFF9EC]';
  if (themeId === 'retro-arcade' || themeId === 'midnight-gold') return 'text-[#0A0B0F]';
  if (themeId === 'swiss-minimal' || themeId === 'retro-mac') return 'text-white';
  return '';
}

export function PortfolioPage() {
  const { studentId } = useParams<{ studentId?: string }>();
  const { user, academicYears } = useAuth();

  const targetStudentId = studentId || 'me';
  const isOwnStudentView =
    user?.role === 'STUDENT' && (!studentId || studentId === user.id || studentId === 'me');

  const [header, setHeader] = useState<StudentPortfolioHeader | null>(null);
  const [allEntries, setAllEntries] = useState<PortfolioEntryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>('collage');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  const [previewThemeOverride, setPreviewThemeOverride] = useState<PortfolioThemeId | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioInitialTab, setStudioInitialTab] = useState<'themes' | 'profile'>('themes');
  const [inspectEntry, setInspectEntry] = useState<PortfolioEntryItem | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mySubmissions, setMySubmissions] = useState<ExternalSubmissionItem[]>([]);
  const [loadingDrawer, setLoadingDrawer] = useState(false);

  const loadPortfolio = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPreviewThemeOverride(null);
    try {
      const [profileData, achData] = await Promise.all([
        apiRequest<StudentPortfolioHeader>(`/portfolios/${targetStudentId}`),
        apiRequest<{ items: PortfolioEntryItem[] }>(
          `/portfolios/${targetStudentId}/achievements?sort=newest`
        ),
      ]);
      setHeader(profileData);
      setAllEntries(achData.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load portfolio.');
    } finally {
      setLoading(false);
    }
  }, [targetStudentId]);

  useEffect(() => {
    loadPortfolio();
  }, [loadPortfolio]);

  const activeThemeId =
    previewThemeOverride ??
    (isOwnStudentView && user?.portfolioTheme
      ? user.portfolioTheme
      : header?.portfolioTheme || 'executive-obsidian');

  const theme = getPortfolioTheme(activeThemeId);
  const c = theme.classes;

  const activePortraitUrl = getDefaultPortraitForStudent(
    header?.fullName ?? user?.fullName ?? 'Student',
    isOwnStudentView ? user?.studentProfile?.portraitUrl ?? header?.portraitUrl : header?.portraitUrl
  );

  // Keep hero copy whisper-quiet: custom bio only if user explicitly wrote one, else 1 short focus line
  const customBio = isOwnStudentView
    ? user?.studentProfile?.portfolioBio ?? header?.portfolioBio
    : header?.portfolioBio;

  const categoryTabs = useMemo(() => {
    const counts = new Map<string, { id: string; name: string; count: number }>();
    for (const e of allEntries) {
      const existing = counts.get(e.categoryId);
      if (existing) existing.count += 1;
      else counts.set(e.categoryId, { id: e.categoryId, name: e.categoryName, count: 1 });
    }
    const sorted = Array.from(counts.values()).sort((a, b) => b.count - a.count);
    return [
      { id: 'ALL', label: 'All', count: allEntries.length },
      ...sorted.map((item) => ({ id: item.id, label: item.name, count: item.count })),
    ];
  }, [allEntries]);

  const entries = useMemo(() => {
    const filtered = allEntries.filter((e) => {
      if (categoryFilter !== 'ALL' && e.categoryId !== categoryFilter) return false;
      if (yearFilter && e.academicYearId !== yearFilter) return false;
      if (sourceFilter && e.sourceType !== sourceFilter) return false;
      if (levelFilter && e.achievementLevel !== levelFilter) return false;
      return true;
    });
    return [...filtered].sort((a, b) =>
      sortOrder === 'newest'
        ? b.eventDate.localeCompare(a.eventDate)
        : a.eventDate.localeCompare(b.eventDate)
    );
  }, [allEntries, categoryFilter, yearFilter, sourceFilter, levelFilter, sortOrder]);

  const visualMap = useMemo(() => buildCollageVisualMap(entries), [entries]);
  const getTileImg = (entry: PortfolioEntryItem, idx: number) =>
    visualMap[entry.id] ?? getAchievementVisual(entry.categoryName, entry.title, idx);

  const activeAdvancedFilterCount =
    (yearFilter ? 1 : 0) +
    (sourceFilter ? 1 : 0) +
    (levelFilter ? 1 : 0) +
    (sortOrder !== 'newest' ? 1 : 0);

  const hasAnyFilter = categoryFilter !== 'ALL' || activeAdvancedFilterCount > 0;

  const resetFilters = () => {
    setCategoryFilter('ALL');
    setYearFilter('');
    setSourceFilter('');
    setLevelFilter('');
    setSortOrder('newest');
  };

  const openPendingDrawer = async () => {
    setDrawerOpen(true);
    setLoadingDrawer(true);
    try {
      const data = await apiRequest<{ items: ExternalSubmissionItem[] }>(
        '/achievements/my-submissions'
      );
      setMySubmissions(data.items.filter((i) => i.status !== 'VERIFIED'));
    } catch (err) {
      console.error('Failed to load pending submissions:', err);
    } finally {
      setLoadingDrawer(false);
    }
  };

  const handleExportPdf = async () => {
    if (!header) return;
    setExporting(true);
    try {
      const qs = yearFilter ? `?year=${encodeURIComponent(yearFilter)}` : '';
      await apiDownloadBlob(
        `/portfolios/${targetStudentId}/export-pdf${qs}`,
        `CS-Crest-Transcript-${header.rollNumber}.pdf`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export transcript.');
    } finally {
      setExporting(false);
    }
  };

  const filterKey = `${theme.id}|${viewMode}|${categoryFilter}|${yearFilter}|${sourceFilter}|${levelFilter}|${sortOrder}`;

  if (loading && !header) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-[380px] rounded-[32px] crest-shimmer border border-[#E2E6F0]" />
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="h-80 rounded-[26px] crest-shimmer md:col-span-7" />
          <div className="h-80 rounded-[26px] crest-shimmer md:col-span-5" />
        </div>
      </div>
    );
  }

  if (error && !header) {
    return (
      <RevealBlock>
        <div className="rounded-[28px] bg-white border border-[#E2E6F0] p-10 text-center space-y-3">
          <p className="text-base font-semibold text-[#18191F]">Unavailable</p>
          <p className="text-sm text-slate-600">{error}</p>
          {user?.role !== 'STUDENT' && (
            <Link
              to="/directory"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#2E3FD1] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              Directory
            </Link>
          )}
        </div>
      </RevealBlock>
    );
  }

  if (!header) return null;

  const heroIsDark =
    theme.isDark ||
    theme.id === 'executive-obsidian' ||
    theme.id === 'botanical-studio' ||
    theme.id === 'sunset-atelier' ||
    theme.id === 'emerald-ivy';

  const activeTabText = getActiveTabTextColor(theme.id);

  // Reusable minimalist Portrait Card
  const renderPortrait = (extraClass = '', sizeClass = 'max-w-[330px]') => (
    <motion.div
      initial={{ opacity: 0, scale: 0.94, y: 14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.06, ease: EASE_OUT_EXPO }}
      className={`group relative w-full ${sizeClass} aspect-[3/4] overflow-hidden ${c.heroPortraitFrame} ${extraClass}`}
    >
      <img
        src={activePortraitUrl}
        alt={header.fullName}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.04]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/60 via-black/15 to-transparent"
      />
      {isOwnStudentView && (
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => {
            setStudioInitialTab('profile');
            setStudioOpen(true);
          }}
          className="absolute top-3 right-3 h-8 px-2.5 rounded-xl bg-black/55 hover:bg-black/75 text-white border border-white/20 text-xs font-medium inline-flex items-center gap-1.5 backdrop-blur-sm transition-colors cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5" aria-hidden="true" />
          Photo
        </motion.button>
      )}
      <div className="absolute bottom-3 inset-x-3 flex items-center justify-between text-xs text-white/95 px-1">
        <span className="inline-flex items-center gap-1.5 font-medium drop-shadow-sm">
          <ShieldCheck className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
          Verified
        </span>
        <span className={`${c.monoFont} text-[11px] opacity-85 tabular-nums`}>
          &apos;{String(header.enrollmentYear + 4).slice(-2)}
        </span>
      </div>
    </motion.div>
  );

  // Reusable ultra-minimal stats strip
  const renderStats = (alignCenter = false) => (
    <div
      className={`grid grid-cols-3 gap-2.5 sm:gap-3.5 w-full max-w-md ${
        alignCenter ? 'mx-auto' : ''
      }`}
    >
      <div className={`px-3.5 py-2.5 ${c.statTile}`}>
        <p className={`text-xl sm:text-2xl font-semibold ${c.monoFont} ${heroIsDark ? 'text-white' : c.heading}`}>
          <AnimatedCounter value={header.verifiedCount} />
        </p>
        <p className={`text-[11px] ${heroIsDark ? 'text-slate-400' : c.mutedText}`}>Verified</p>
      </div>
      <div className={`px-3.5 py-2.5 ${c.statTile}`}>
        <p className={`text-xl sm:text-2xl font-semibold ${c.monoFont} ${heroIsDark ? 'text-[#A5B4FC]' : c.accentText}`}>
          <AnimatedCounter value={header.schoolOdCount} />
        </p>
        <p className={`text-[11px] ${heroIsDark ? 'text-slate-400' : c.mutedText}`}>School OD</p>
      </div>
      <div className={`px-3.5 py-2.5 ${c.statTile}`}>
        <p className={`text-xl sm:text-2xl font-semibold ${c.monoFont} ${heroIsDark ? 'text-[#34D399]' : c.verifiedText}`}>
          <AnimatedCounter value={header.externalVerifiedCount} />
        </p>
        <p className={`text-[11px] ${heroIsDark ? 'text-slate-400' : c.mutedText}`}>External</p>
      </div>
    </div>
  );

  // Reusable minimal action buttons
  const renderActions = (alignCenter = false) => (
    <div className={`flex flex-wrap items-center gap-2.5 ${alignCenter ? 'justify-center' : ''}`}>
      <motion.button
        type="button"
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.97 }}
        transition={SPRING_SNAPPY}
        onClick={handleExportPdf}
        disabled={exporting}
        className={`h-10 px-4 text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60 transition-all cursor-pointer ${c.primaryBtn}`}
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        {exporting ? 'Exporting...' : 'Transcript'}
      </motion.button>

      {isOwnStudentView && (
        <>
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            transition={SPRING_SNAPPY}
            onClick={openPendingDrawer}
            className={`h-10 px-3.5 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${c.secondaryBtn}`}
          >
            <Clock className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
            Pending ({header.pendingCount ?? 0})
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            transition={SPRING_SNAPPY}
            onClick={() => {
              setStudioInitialTab('themes');
              setStudioOpen(true);
            }}
            className={`h-10 px-3.5 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${c.secondaryBtn}`}
          >
            <Palette className="w-3.5 h-3.5" aria-hidden="true" />
            {theme.name}
          </motion.button>
        </>
      )}
    </div>
  );

  // Reusable compact identity line
  const renderMetaLine = (alignCenter = false) => (
    <div
      className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs ${c.monoFont} tabular-nums ${
        alignCenter ? 'justify-center' : ''
      } ${heroIsDark ? 'text-slate-300' : c.mutedText}`}
    >
      <span className={`font-semibold ${heroIsDark ? 'text-[#A5B4FC]' : c.accentText}`}>
        {header.rollNumber}
      </span>
      <span className="opacity-35" aria-hidden="true">·</span>
      <span>{header.grade} {header.section}</span>
      {header.house && (
        <>
          <span className="opacity-35" aria-hidden="true">·</span>
          <span className={c.bodyFont}>{header.house}</span>
        </>
      )}
    </div>
  );

  // =========================================================================
  // 6 DISTINCT STRUCTURAL HERO LAYOUTS (driven by theme.layoutVariant)
  // =========================================================================
  const renderHero = () => {
    const ambientGlow = heroIsDark ? (
      <div
        aria-hidden="true"
        style={{ backgroundColor: theme.preview.accent }}
        className="crest-ambient-orb pointer-events-none absolute -top-28 -right-24 w-96 h-96 rounded-full opacity-20 blur-3xl"
      />
    ) : null;

    // 1. EDITORIAL SPREAD (Vogue Editorial, Ivy League) — Portrait LEFT, Editorial Masthead RIGHT
    if (theme.layoutVariant === 'editorial-spread') {
      return (
        <section className={`relative overflow-hidden ${c.heroCard}`}>
          {ambientGlow}
          <div className="relative z-10 p-7 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-5 flex justify-center lg:justify-start">
              {renderPortrait('', 'max-w-[350px]')}
            </div>
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6 lg:pl-4">
              {renderMetaLine(false)}
              <motion.h1
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                className={`${c.displayFont} text-4xl sm:text-5xl lg:text-[58px] font-semibold tracking-tight leading-[1.03] text-balance ${
                  heroIsDark ? 'text-white' : c.heading
                }`}
              >
                {header.fullName}
              </motion.h1>
              {header.academicFocus && (
                <p className={`text-base sm:text-lg ${heroIsDark ? 'text-slate-200' : c.accentText}`}>
                  {header.academicFocus}
                </p>
              )}
              {customBio && (
                <p className={`text-sm max-w-lg line-clamp-2 ${heroIsDark ? 'text-slate-300/85' : c.bodyText}`}>
                  {customBio}
                </p>
              )}
              <div className={`pt-4 border-t ${heroIsDark ? 'border-white/12' : c.divider} space-y-5`}>
                {renderStats(false)}
                {renderActions(false)}
              </div>
            </div>
          </div>
        </section>
      );
    }

    // 2. ZINE SCRAPBOOK (Indie Zine, Sunset Atelier) — Tilted Polaroid Portrait + Expressive Zine Spread
    if (theme.layoutVariant === 'zine-scrapbook') {
      return (
        <section className={`relative overflow-hidden ${c.heroCard}`}>
          {ambientGlow}
          <div className="relative z-10 p-7 sm:p-10 lg:p-11 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-6">
              {renderMetaLine(false)}
              <motion.h1
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                className={`${c.displayFont} text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.02] text-balance ${
                  heroIsDark ? 'text-white' : c.heading
                }`}
              >
                {header.fullName}
              </motion.h1>
              {header.academicFocus && (
                <p className={`text-base font-semibold ${heroIsDark ? 'text-[#FDE68A]' : c.accentText}`}>
                  {header.academicFocus}
                </p>
              )}
              {renderStats(false)}
              {renderActions(false)}
            </div>

            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              {/* Tactile Polaroid matte wrapper with subtle tilt */}
              <div
                className={`p-3 pb-7 rounded-[24px] transition-transform duration-300 -rotate-2 hover:rotate-0 ${
                  theme.id === 'indie-zine'
                    ? 'bg-[#FFFDF7] border-2 border-[#18181B] shadow-[8px_8px_0px_#F97316]'
                    : 'bg-[#FFF8F4]/95 shadow-[0_24px_50px_-14px_rgba(0,0,0,0.45)]'
                }`}
              >
                {renderPortrait('rounded-[16px]', 'w-[260px] sm:w-[290px]')}
                <div className="mt-3 px-1 flex items-center justify-between text-xs font-mono text-[#18181B]">
                  <span className="font-semibold truncate">{header.fullName}</span>
                  <span className="opacity-65">{header.grade}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      );
    }

    // 3. CINEMA SPOTLIGHT (Noir Prestige, Botanical Studio) — Centered Exhibition Stage
    if (theme.layoutVariant === 'cinema-spotlight') {
      return (
        <section className={`relative overflow-hidden ${c.heroCard}`}>
          {ambientGlow}
          <div className="relative z-10 p-7 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Identity Column */}
            <div className="lg:col-span-4 space-y-5 text-center lg:text-left">
              {renderMetaLine(false)}
              <motion.h1
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                className={`${c.displayFont} text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.05] text-balance text-white`}
              >
                {header.fullName}
              </motion.h1>
              {header.academicFocus && (
                <p className="text-sm sm:text-base text-slate-300">{header.academicFocus}</p>
              )}
              {customBio && (
                <p className="text-xs sm:text-sm text-slate-400 line-clamp-2">{customBio}</p>
              )}
            </div>

            {/* Centerpiece Oversized Portrait */}
            <div className="lg:col-span-4 flex justify-center">
              {renderPortrait('', 'max-w-[300px]')}
            </div>

            {/* Right Metrics & Actions Rail */}
            <div className="lg:col-span-4 flex flex-col justify-center gap-5 lg:items-end">
              <div className="grid grid-cols-3 lg:grid-cols-1 gap-3 w-full lg:max-w-[230px]">
                <div className={`px-4 py-3 flex items-baseline justify-between gap-2 ${c.statTile}`}>
                  <span className="text-xs text-slate-400">Verified</span>
                  <span className={`text-2xl font-semibold ${c.monoFont} text-white`}>
                    <AnimatedCounter value={header.verifiedCount} />
                  </span>
                </div>
                <div className={`px-4 py-3 flex items-baseline justify-between gap-2 ${c.statTile}`}>
                  <span className="text-xs text-slate-400">School OD</span>
                  <span className={`text-2xl font-semibold ${c.monoFont} ${c.accentText}`}>
                    <AnimatedCounter value={header.schoolOdCount} />
                  </span>
                </div>
                <div className={`px-4 py-3 flex items-baseline justify-between gap-2 ${c.statTile}`}>
                  <span className="text-xs text-slate-400">External</span>
                  <span className={`text-2xl font-semibold ${c.monoFont} text-[#34D399]`}>
                    <AnimatedCounter value={header.externalVerifiedCount} />
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2.5 justify-center lg:justify-end">
                {renderActions(false)}
              </div>
            </div>
          </div>
        </section>
      );
    }

    // 4. RETRO DESKTOP (Retro 80s CRT, Classic 90s Studio) — Dual Independent OS Windows
    if (theme.layoutVariant === 'retro-desktop') {
      const isDarkRetro = theme.id === 'retro-arcade';
      const titleBarClass = isDarkRetro
        ? 'border-b border-[#22D3EE]/30 bg-[#0B0818] text-[#22D3EE]'
        : 'border-b-2 border-[#374151] bg-[#E5E9F0] text-[#111827]';

      return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Window 1: Profile Dossier */}
          <section className={`lg:col-span-7 overflow-hidden flex flex-col ${c.heroCard}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between text-xs ${c.monoFont} ${titleBarClass}`}>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                <span className="ml-1.5 font-semibold">Profile</span>
              </div>
              <span className="opacity-70">{header.rollNumber}</span>
            </div>
            <div className="p-7 sm:p-9 flex-1 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                {renderMetaLine(false)}
                <h1
                  className={`${c.displayFont} text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.06] ${
                    heroIsDark ? 'text-white' : c.heading
                  }`}
                >
                  {header.fullName}
                </h1>
                {header.academicFocus && (
                  <p className={`text-base font-medium ${heroIsDark ? 'text-[#22D3EE]' : c.accentText}`}>
                    {header.academicFocus}
                  </p>
                )}
              </div>
              <div className="space-y-5">
                {renderStats(false)}
                {renderActions(false)}
              </div>
            </div>
          </section>

          {/* Window 2: Standalone Portrait Media Frame */}
          <section className={`lg:col-span-5 overflow-hidden flex flex-col ${c.heroCard}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between text-xs ${c.monoFont} ${titleBarClass}`}>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                <span className="ml-1.5 font-semibold">Portrait</span>
              </div>
              <span className="opacity-70">3:4</span>
            </div>
            <div className="p-4 flex-1 flex items-center justify-center">
              {renderPortrait('', 'max-w-[310px]')}
            </div>
          </section>
        </div>
      );
    }

    // 5. SWISS FOLIO (Old School Broadsheet, Swiss International) — Full-Width Monumental Masthead
    if (theme.layoutVariant === 'swiss-folio') {
      return (
        <section className={`relative overflow-hidden ${c.heroCard}`}>
          <div className="p-7 sm:p-10 lg:p-12 space-y-8">
            {/* Full-Width Top Masthead */}
            <div className={`pb-7 border-b ${c.divider} flex flex-col md:flex-row md:items-end justify-between gap-4`}>
              <div className="space-y-2">
                {renderMetaLine(false)}
                <motion.h1
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                  className={`${c.displayFont} text-5xl sm:text-6xl lg:text-[68px] font-semibold tracking-tight leading-[0.98] ${c.heading}`}
                >
                  {header.fullName}
                </motion.h1>
              </div>
              {header.academicFocus && (
                <p className={`text-base sm:text-lg font-medium md:text-right ${c.accentText}`}>
                  {header.academicFocus}
                </p>
              )}
            </div>

            {/* Asymmetric 2-Column Split Below */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-4 flex justify-center lg:justify-start">
                {renderPortrait('', 'max-w-[280px]')}
              </div>
              <div className="lg:col-span-8 flex flex-col justify-between gap-7">
                {customBio && (
                  <p className={`text-base sm:text-lg leading-relaxed max-w-2xl ${c.bodyText}`}>
                    {customBio}
                  </p>
                )}
                {renderStats(false)}
                {renderActions(false)}
              </div>
            </div>
          </div>
        </section>
      );
    }

    // 6. BENTO COLLAGE (Executive Obsidian, Nordic Glacier) — Flagship Asymmetric Split
    return (
      <section className={`relative overflow-hidden ${c.heroCard}`}>
        {ambientGlow}
        <div className="relative z-10 p-7 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              {renderMetaLine(false)}
              <motion.h1
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                className={`${c.displayFont} text-4xl sm:text-5xl lg:text-[56px] font-semibold tracking-tight leading-[1.04] text-balance ${
                  heroIsDark ? 'text-white' : c.heading
                }`}
              >
                {header.fullName}
              </motion.h1>
              {header.academicFocus && (
                <p className={`text-base sm:text-lg font-medium ${heroIsDark ? 'text-slate-200' : c.accentText}`}>
                  {header.academicFocus}
                </p>
              )}
              {customBio && (
                <p className={`text-sm max-w-xl line-clamp-2 ${heroIsDark ? 'text-slate-300/85' : c.bodyText}`}>
                  {customBio}
                </p>
              )}
            </div>

            {renderStats(false)}
            {renderActions(false)}
          </div>

          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            {renderPortrait('', 'max-w-[330px]')}
          </div>
        </div>
      </section>
    );
  };

  // =========================================================================
  // 6 DISTINCT VISUAL ACHIEVEMENT COLLAGE ARCHITECTURES (Minimal Text + Photos)
  // =========================================================================
  const renderVisualCollage = () => {
    const layout = theme.layoutVariant;

    // A) BENTO COLLAGE: Varied-size 12-col visual photography Bento
    if (layout === 'bento-collage') {
      return (
        <div
          className="grid grid-cols-1 md:grid-cols-12 auto-rows-[220px] gap-5"
          data-testid="portfolio-grid"
        >
          {entries.map((entry, idx) => {
            const img = getTileImg(entry, idx);
            // Varied multi-scale collage spans
            const isHeroTile = idx === 0 && entries.length >= 2;
            const spanClass = isHeroTile
              ? 'md:col-span-7 md:row-span-2'
              : idx === 1 || idx === 2
                ? 'md:col-span-5 md:row-span-1'
                : entries.length === 4 && idx === 3
                  ? 'md:col-span-12 md:row-span-1'
                  : idx % 2 === 1
                    ? 'md:col-span-7 md:row-span-1'
                    : 'md:col-span-5 md:row-span-1';

            return (
              <PhotoCollageTile
                key={entry.id}
                entry={entry}
                imgUrl={img}
                index={idx}
                theme={theme}
                className={spanClass}
                isLarge={isHeroTile}
                onSelect={() => setInspectEntry(entry)}
              />
            );
          })}
        </div>
      );
    }

    // B) EDITORIAL SPREAD (Lookbook): Staggered Asymmetric Gallery Plates with Clean Below-Photo Captions
    if (layout === 'editorial-spread') {
      return (
        <div
          className="grid grid-cols-1 md:grid-cols-12 gap-7 items-start"
          data-testid="portfolio-grid"
        >
          {entries.map((entry, idx) => {
            const img = getTileImg(entry, idx);
            const pattern = idx % 4;
            const spanClass =
              pattern === 0
                ? 'md:col-span-7'
                : pattern === 1
                  ? 'md:col-span-5 md:mt-10'
                  : pattern === 2
                    ? 'md:col-span-5'
                    : 'md:col-span-7 md:-mt-6';
            const photoHeight = pattern === 0 || pattern === 3 ? 'h-[330px]' : 'h-[280px]';

            return (
              <motion.article
                key={entry.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: Math.min(idx * 0.06, 0.3), ease: EASE_OUT_EXPO }}
                whileHover={{ y: -5 }}
                onClick={() => setInspectEntry(entry)}
                className={`group cursor-pointer overflow-hidden p-3 transition-all ${c.card} ${spanClass}`}
              >
                <div className={`relative w-full ${photoHeight} rounded-[20px] overflow-hidden bg-slate-900`}>
                  <img
                    src={img}
                    alt={entry.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                  />
                  <span className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
                  </span>
                </div>
                <div className="px-2 pt-3.5 pb-1.5 flex items-end justify-between gap-4">
                  <div className="min-w-0">
                    <p className={`text-xs ${c.monoFont} ${c.mutedText}`}>
                      {entry.categoryName} · {getYearShort(entry.eventDate)}
                    </p>
                    <h3 className={`${c.displayFont} text-xl font-semibold mt-0.5 leading-snug line-clamp-2 ${c.heading}`}>
                      {entry.title}
                    </h3>
                  </div>
                  <ArrowUpRight className={`w-4 h-4 shrink-0 ${c.accentText}`} aria-hidden="true" />
                </div>
              </motion.article>
            );
          })}
        </div>
      );
    }

    // C) ZINE SCRAPBOOK: Varied Polaroid/Sticker Collage with Tactile Angles & Thick Frames
    if (layout === 'zine-scrapbook') {
      const tilts = ['-rotate-1', 'rotate-1', 'rotate-[0.6deg]', '-rotate-[0.8deg]'];
      return (
        <div
          className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start py-1"
          data-testid="portfolio-grid"
        >
          {entries.map((entry, idx) => {
            const img = getTileImg(entry, idx);
            const pattern = idx % 4;
            const spanClass =
              pattern === 0
                ? 'md:col-span-7'
                : pattern === 1
                  ? 'md:col-span-5 md:mt-6'
                  : pattern === 2
                    ? 'md:col-span-5'
                    : 'md:col-span-7';
            const heightClass = pattern === 0 || pattern === 3 ? 'h-[270px]' : 'h-[240px]';

            return (
              <motion.article
                key={entry.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: Math.min(idx * 0.06, 0.3), ease: EASE_OUT_EXPO }}
                whileHover={{ y: -6, rotate: 0 }}
                onClick={() => setInspectEntry(entry)}
                className={`group cursor-pointer p-3 pb-4 transition-all ${tilts[idx % tilts.length]} hover:rotate-0 ${c.card} ${spanClass}`}
              >
                <div className={`relative w-full ${heightClass} rounded-[14px] overflow-hidden border border-black/15`}>
                  <img
                    src={img}
                    alt={entry.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                  />
                  <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-mono">
                    {getYearShort(entry.eventDate)}
                  </div>
                </div>
                <div className="mt-3 px-1 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-[11px] font-semibold ${c.accentText}`}>{entry.categoryName}</p>
                    <h3 className={`${c.displayFont} text-lg sm:text-xl font-bold leading-snug line-clamp-1 ${c.heading}`}>
                      {entry.title}
                    </h3>
                  </div>
                  <ShieldCheck className={`w-4 h-4 shrink-0 ${c.verifiedText}`} aria-hidden="true" />
                </div>
              </motion.article>
            );
          })}
        </div>
      );
    }

    // D) CINEMA SPOTLIGHT: Widescreen 8/4 Exhibition Gallery Mosaic
    if (layout === 'cinema-spotlight') {
      return (
        <div
          className="grid grid-cols-1 md:grid-cols-12 gap-5"
          data-testid="portfolio-grid"
        >
          {entries.map((entry, idx) => {
            const img = getTileImg(entry, idx);
            const pattern = idx % 4;
            const spanClass =
              pattern === 0
                ? 'md:col-span-8 h-[370px]'
                : pattern === 1
                  ? 'md:col-span-4 h-[370px]'
                  : pattern === 2
                    ? 'md:col-span-5 h-[280px]'
                    : 'md:col-span-7 h-[280px]';

            return (
              <PhotoCollageTile
                key={entry.id}
                entry={entry}
                imgUrl={img}
                index={idx}
                theme={theme}
                className={spanClass}
                isLarge={pattern === 0}
                onSelect={() => setInspectEntry(entry)}
              />
            );
          })}
        </div>
      );
    }

    // E) RETRO DESKTOP: Framed Differently-Sized OS Media Windows Collage
    if (layout === 'retro-desktop') {
      const isDarkRetro = theme.id === 'retro-arcade';
      const titleBarClass = isDarkRetro
        ? 'border-b border-[#22D3EE]/30 bg-[#0B0818] text-[#22D3EE]'
        : 'border-b-2 border-[#4B5563] bg-[#E5E9F0] text-[#111827]';

      return (
        <div
          className="grid grid-cols-1 md:grid-cols-12 gap-5"
          data-testid="portfolio-grid"
        >
          {entries.map((entry, idx) => {
            const img = getTileImg(entry, idx);
            const pattern = idx % 4;
            const spanClass =
              pattern === 0
                ? 'md:col-span-7'
                : pattern === 1
                  ? 'md:col-span-5'
                  : pattern === 2
                    ? 'md:col-span-5'
                    : 'md:col-span-7';
            const photoH = pattern === 0 || pattern === 1 ? 'h-[260px]' : 'h-[220px]';

            return (
              <motion.article
                key={entry.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, delay: Math.min(idx * 0.06, 0.3), ease: EASE_OUT_EXPO }}
                whileHover={{ y: -5 }}
                onClick={() => setInspectEntry(entry)}
                className={`group cursor-pointer overflow-hidden flex flex-col transition-all ${c.card} ${spanClass}`}
              >
                <div className={`px-3.5 py-2 flex items-center justify-between text-[11px] ${c.monoFont} ${titleBarClass}`}>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#EF4444] shrink-0" />
                    <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />
                    <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
                    <span className="ml-1 truncate font-semibold">{entry.categoryName}</span>
                  </div>
                  <span className="opacity-75 shrink-0">{getYearShort(entry.eventDate)}</span>
                </div>
                <div className={`relative w-full ${photoH} overflow-hidden bg-slate-900`}>
                  <img
                    src={img}
                    alt={entry.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent"
                  />
                  <div className="absolute bottom-3.5 inset-x-4 flex items-end justify-between gap-3">
                    <h3 className={`${c.displayFont} text-lg sm:text-xl font-semibold text-white leading-snug line-clamp-2`}>
                      {entry.title}
                    </h3>
                    <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0 mb-1" aria-hidden="true" />
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      );
    }

    // F) SWISS FOLIO: Modular Numbered Gallery Plates (01, 02, 03...)
    return (
      <div
        className="grid grid-cols-1 md:grid-cols-12 gap-5"
        data-testid="portfolio-grid"
      >
        {entries.map((entry, idx) => {
          const img = getTileImg(entry, idx);
          const pattern = idx % 4;
          const spanClass =
            pattern === 0
              ? 'md:col-span-8'
              : pattern === 1
                ? 'md:col-span-4'
                : pattern === 2
                  ? 'md:col-span-5'
                  : 'md:col-span-7';
          const photoH = pattern === 0 || pattern === 1 ? 'h-[280px]' : 'h-[240px]';

          return (
            <motion.article
              key={entry.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: Math.min(idx * 0.06, 0.3), ease: EASE_OUT_EXPO }}
              whileHover={{ y: -4 }}
              onClick={() => setInspectEntry(entry)}
              className={`group cursor-pointer overflow-hidden flex flex-col justify-between transition-all ${c.card} ${spanClass}`}
            >
              <div className={`relative w-full ${photoH} overflow-hidden bg-slate-900`}>
                <img
                  src={img}
                  alt={entry.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                />
                <span className={`absolute top-3 left-3 px-2.5 py-0.5 text-xs font-semibold rounded-md bg-black/65 text-white ${c.monoFont} tabular-nums`}>
                  {String(idx + 1).padStart(2, '0')}
                </span>
              </div>
              <div className="p-4 sm:p-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-xs ${c.monoFont} ${c.mutedText}`}>
                    {entry.categoryName} · {getYearShort(entry.eventDate)}
                  </p>
                  <h3 className={`${c.displayFont} text-lg sm:text-xl font-semibold mt-1 leading-snug line-clamp-2 ${c.heading}`}>
                    {entry.title}
                  </h3>
                </div>
                <ArrowUpRight className={`w-4 h-4 shrink-0 ${c.accentText}`} aria-hidden="true" />
              </div>
            </motion.article>
          );
        })}
      </div>
    );
  };

  return (
    <motion.div
      key={theme.id}
      initial={{ opacity: 0.92 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
      className={`space-y-7 ${c.wrapper} ${c.bodyFont}`}
    >
      {/* Minimal Faculty/Reviewer Return & Style Switcher */}
      {user?.role !== 'STUDENT' && (
        <RevealBlock direction="right" distance={10}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/directory"
              className={`group inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium transition-colors ${
                theme.isDark
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-600 hover:text-[#2E3FD1]'
              }`}
            >
              <ArrowLeft
                className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1"
                aria-hidden="true"
              />
              Directory
            </Link>

            <div className="flex items-center gap-2 text-xs">
              <Palette className={`w-3.5 h-3.5 ${c.accentText}`} aria-hidden="true" />
              <select
                aria-label="Preview portfolio display theme"
                value={activeThemeId}
                onChange={(e) => {
                  const val = e.target.value as PortfolioThemeId;
                  setPreviewThemeOverride(val === header.portfolioTheme ? null : val);
                }}
                className={`h-8 px-2.5 rounded-xl text-xs border cursor-pointer ${
                  theme.isDark
                    ? 'bg-[#171A26] border-white/15 text-white'
                    : 'bg-white border-[#D6DCE8] text-[#18191F]'
                }`}
              >
                {PORTFOLIO_THEMES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.layoutLabel})
                    {t.id === header.portfolioTheme ? ' ★' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </RevealBlock>
      )}

      {/* Layout-Morphing Hero Section */}
      <RevealBlock delay={0.02} distance={16}>
        {renderHero()}
      </RevealBlock>

      <AnimatedBanner
        show={Boolean(error)}
        role="alert"
        className="p-3.5 rounded-2xl border border-[#B42318]/30 bg-[#FEF3F2] text-sm text-[#B42318]"
      >
        {error}
      </AnimatedBanner>

      {/* Whisper-Quiet Single-Row Filter & View Controls (Zero Heavy Section Banners) */}
      <RevealBlock delay={0.06} distance={12}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Category Filter Tabs */}
          <div className={`flex flex-wrap items-center gap-1 ${c.controlShell}`}>
            {categoryTabs.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`relative px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    active ? 'font-semibold' : c.inactiveTab
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="portfolio-category-tabs"
                      transition={SPRING_SNAPPY}
                      className={`absolute inset-0 ${c.activeTab}`}
                    />
                  )}
                  <span className={`relative z-10 ${active ? activeTabText : ''}`}>
                    {tab.label}
                  </span>
                  <span
                    className={`relative z-10 ${c.monoFont} text-[11px] opacity-70 tabular-nums ${
                      active ? activeTabText : ''
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right Controls: Collage | Timeline + Filter */}
          <div className="flex items-center gap-2">
            <div className={`flex items-center gap-1 ${c.controlShell}`}>
              {(
                [
                  { id: 'collage', label: 'Collage', icon: LayoutGrid },
                  { id: 'timeline', label: 'Timeline', icon: ListTree },
                ] as const
              ).map((mode) => {
                const active = viewMode === mode.id;
                const Icon = mode.icon;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setViewMode(mode.id)}
                    className={`relative px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active ? 'font-semibold' : c.inactiveTab
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="portfolio-view-mode"
                        transition={SPRING_SNAPPY}
                        className={`absolute inset-0 ${c.activeTab}`}
                      />
                    )}
                    <Icon
                      className={`w-3.5 h-3.5 relative z-10 ${active ? activeTabText : ''}`}
                      aria-hidden="true"
                    />
                    <span className={`relative z-10 ${active ? activeTabText : ''}`}>
                      {mode.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
              aria-label="Filter achievements"
              className={`h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filtersOpen || activeAdvancedFilterCount > 0
                  ? 'border-[#2E3FD1] bg-[#EEF1FF] text-[#2E3FD1]'
                  : theme.isDark
                    ? 'border-white/15 bg-white/5 text-slate-200 hover:border-white/35'
                    : 'border-[#D4DAE6] bg-white text-[#18191F] hover:border-[#18191F]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              {activeAdvancedFilterCount > 0 && (
                <span className={`${c.monoFont} font-semibold tabular-nums`}>
                  {activeAdvancedFilterCount}
                </span>
              )}
            </motion.button>

            <AnimatePresence>
              {hasAnyFilter && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, x: 6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 6 }}
                  transition={{ duration: 0.16 }}
                  onClick={resetFilters}
                  className={`text-xs font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer px-1 ${c.accentText}`}
                >
                  Reset
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>
      </RevealBlock>

      {/* Collapsible Compact Filters */}
      <ExpandablePanel open={filtersOpen}>
        <section
          aria-label="Filter verified achievements"
          className={`p-4 grid grid-cols-2 lg:grid-cols-4 gap-3 ${c.card}`}
        >
          <select
            aria-label="Academic year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-[#CFD5E0] rounded-xl text-[#18191F]"
          >
            <option value="">All Years</option>
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                AY {y.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Source"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-[#CFD5E0] rounded-xl text-[#18191F]"
          >
            <option value="">All Sources</option>
            <option value="SCHOOL_OD">School OD</option>
            <option value="EXTERNAL_VERIFIED">External</option>
          </select>

          <select
            aria-label="Level"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-[#CFD5E0] rounded-xl text-[#18191F]"
          >
            <option value="">All Levels</option>
            {(Object.keys(ACHIEVEMENT_LEVEL_LABELS) as AchievementLevel[]).map((lvl) => (
              <option key={lvl} value={lvl}>
                {ACHIEVEMENT_LEVEL_LABELS[lvl]}
              </option>
            ))}
          </select>

          <select
            aria-label="Order"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
            className="h-9 px-3 text-xs bg-white border border-[#CFD5E0] rounded-xl text-[#18191F]"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
          </select>
        </section>
      </ExpandablePanel>

      {/* Main Achievements Collage or Minimal Timeline */}
      <section aria-label="Verified Achievements">
        <AnimatePresence mode="wait">
          {entries.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={`p-12 text-center space-y-3 ${c.card}`}
            >
              <Filter className={`w-5 h-5 mx-auto ${c.mutedText}`} aria-hidden="true" />
              <p className={`text-sm font-semibold ${c.heading}`}>No matching achievements</p>
              {hasAnyFilter ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`px-4 py-2 text-xs font-medium cursor-pointer ${c.primaryBtn}`}
                >
                  Reset
                </button>
              ) : isOwnStudentView ? (
                <Link
                  to="/submit"
                  className={`inline-flex items-center px-4 py-2 text-xs font-medium ${c.primaryBtn}`}
                >
                  Submit Achievement
                </Link>
              ) : null}
            </motion.div>
          ) : viewMode === 'collage' ? (
            <motion.div
              key={`collage-${filterKey}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
              transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
            >
              {renderVisualCollage()}
            </motion.div>
          ) : (
            /* Clean Visual Timeline */
            <motion.div
              key={`timeline-${filterKey}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
              transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
              className="relative pl-7 sm:pl-32 space-y-5"
              data-testid="portfolio-timeline"
            >
              <motion.div
                aria-hidden="true"
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.6, ease: EASE_OUT_EXPO }}
                style={{ originY: 0 }}
                className={`absolute left-2.5 sm:left-[110px] top-4 bottom-4 w-[2px] ${c.timelineSpine}`}
              />

              {entries.map((entry, idx) => {
                const img = getTileImg(entry, idx);
                return (
                  <motion.div
                    key={entry.id}
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.34,
                      delay: Math.min(idx * 0.05, 0.3),
                      ease: EASE_OUT_EXPO,
                    }}
                    className="relative"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[24px] sm:-left-[23px] top-8 w-3 h-3 ${c.timelineNode}`}
                    />
                    <div className="hidden sm:block absolute -left-32 top-7 w-24 text-right pr-2">
                      <p className={`${c.monoFont} text-xs font-semibold tabular-nums ${c.heading}`}>
                        {getYearShort(entry.eventDate)}
                      </p>
                    </div>

                    <motion.article
                      whileHover={{ y: -3 }}
                      onClick={() => setInspectEntry(entry)}
                      className={`group cursor-pointer p-3.5 sm:p-4 flex items-center gap-4 transition-all ${c.card}`}
                    >
                      <img
                        src={img}
                        alt={entry.title}
                        referrerPolicy="no-referrer"
                        className="w-20 h-16 sm:w-24 sm:h-20 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className={`text-xs ${c.monoFont} ${c.mutedText}`}>
                          {entry.categoryName} · {ACHIEVEMENT_LEVEL_LABELS[entry.achievementLevel]}
                        </p>
                        <h3 className={`${c.displayFont} text-lg font-semibold mt-0.5 truncate ${c.heading}`}>
                          {entry.title}
                        </h3>
                      </div>
                      <ArrowUpRight className={`w-4 h-4 shrink-0 ${c.accentText}`} aria-hidden="true" />
                    </motion.article>
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Official Verified Credential Lightbox Modal (Full Details on Click) */}
      <AnimatedModal
        open={Boolean(inspectEntry)}
        onClose={() => setInspectEntry(null)}
        ariaLabel="Official Verified Achievement Record"
        maxWidth="max-w-xl"
        dialogClassName="bg-transparent rounded-[24px] shadow-2xl"
      >
        {inspectEntry && (
          <div className={`rounded-[24px] overflow-hidden ${c.modalSurface}`}>
            {/* Full-bleed visual header inside lightbox */}
            <div className="relative h-48 w-full overflow-hidden bg-slate-900">
              <img
                src={visualMap[inspectEntry.id] ?? getAchievementVisual(inspectEntry.categoryName, inspectEntry.title, 0)}
                alt={inspectEntry.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15"
              />
              <motion.button
                type="button"
                whileHover={{ rotate: 90 }}
                whileTap={{ scale: 0.9 }}
                transition={{ duration: 0.16 }}
                aria-label="Close"
                onClick={() => setInspectEntry(null)}
                className="absolute top-4 right-4 w-9 h-9 rounded-xl border border-white/25 bg-black/45 backdrop-blur-sm flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </motion.button>
              <div className="absolute bottom-4 inset-x-6 space-y-1">
                <p className={`${c.monoFont} text-[11px] text-white/80`}>
                  {inspectEntry.categoryName} · {ACHIEVEMENT_LEVEL_LABELS[inspectEntry.achievementLevel]} · {inspectEntry.eventDate}
                </p>
                <h2 className={`${c.displayFont} text-2xl font-semibold text-white leading-snug`}>
                  {inspectEntry.title}
                </h2>
              </div>
            </div>

            <div className="p-6 space-y-5">
              {inspectEntry.outcomeSummary && (
                <p className={`text-sm leading-relaxed p-4 ${c.callout} ${c.bodyText}`}>
                  {inspectEntry.outcomeSummary}
                </p>
              )}

              <div
                className={`p-3.5 rounded-2xl border flex items-center gap-3 ${
                  theme.isDark
                    ? 'bg-emerald-950/50 border-emerald-500/30 text-emerald-300'
                    : 'bg-[#ECFDF3] border-[#0F6E43]/25 text-[#0F6E43]'
                }`}
              >
                <motion.div
                  initial={{ scale: 1.25, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={SPRING_BOUNCY}
                  className="w-9 h-9 rounded-xl bg-[#0F6E43] text-white flex items-center justify-center shrink-0"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                </motion.div>
                <div className="text-xs">
                  <p className="font-semibold">{inspectEntry.provenanceLabel}</p>
                  <p className="opacity-85 mt-0.5">
                    {inspectEntry.verifierName} ·{' '}
                    <span className={`${c.monoFont} tabular-nums`}>
                      {inspectEntry.verificationTimestamp.slice(0, 10)}
                    </span>
                  </p>
                </div>
              </div>

              <div className={`pt-4 border-t flex items-center justify-between gap-3 ${c.divider}`}>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={exporting}
                  className={`text-xs font-semibold hover:underline inline-flex items-center gap-1.5 cursor-pointer ${c.accentText}`}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Transcript PDF
                </button>
                <button
                  type="button"
                  onClick={() => setInspectEntry(null)}
                  className={`h-9 px-4 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                    theme.isDark
                      ? 'border-white/20 text-white hover:bg-white/10'
                      : 'border-[#CFD5E0] bg-white text-[#18191F] hover:border-[#18191F]'
                  }`}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatedModal>

      {/* Pending Submissions Slide-Over Drawer (Student Only) */}
      <AnimatedDrawer
        open={drawerOpen && isOwnStudentView}
        onClose={() => setDrawerOpen(false)}
        ariaLabel="Pending Submissions"
      >
        <TopAccentLine color="bg-[#B45309]" delay={0.08} />
        <div className="px-6 py-4 border-b border-[#E5E8EE] bg-[#F8F9FB] flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#18191F]">Pending</h2>
          <motion.button
            type="button"
            whileHover={{ rotate: 90 }}
            whileTap={{ scale: 0.92 }}
            transition={{ duration: 0.18 }}
            aria-label="Close"
            onClick={() => setDrawerOpen(false)}
            className="w-8 h-8 rounded-xl border border-[#D9DDE5] bg-white flex items-center justify-center text-slate-600 hover:text-[#18191F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </motion.button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {loadingDrawer ? (
            <div className="space-y-3">
              <div className="h-24 rounded-2xl crest-shimmer" />
              <div className="h-24 rounded-2xl crest-shimmer" />
            </div>
          ) : mySubmissions.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <FileText className="w-5 h-5 text-slate-400 mx-auto" />
              <p className="text-sm text-slate-600">No pending claims.</p>
            </div>
          ) : (
            <StaggerContainer delayChildren={0.05} staggerDelay={0.05} className="space-y-3">
              {mySubmissions.map((item) => {
                const statusMeta = STATUS_DISPLAY[item.status];
                return (
                  <StaggerItem key={item.id}>
                    <div className="border border-[#D9DDE5] rounded-2xl p-4 space-y-1.5 bg-[#FAFBFD]">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#2E3FD1]">{item.categoryName}</span>
                        <span className={`font-semibold ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-[#18191F]">{item.title}</p>
                      <p className="text-xs text-slate-500">{item.assignedVerifierName}</p>
                      {item.verifierRemarks && (
                        <p className="pt-1.5 border-t border-[#E5E8EE] text-xs text-[#B42318]">
                          {item.verifierRemarks}
                        </p>
                      )}
                    </div>
                  </StaggerItem>
                );
              })}
            </StaggerContainer>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#E5E8EE] bg-[#F8F9FB] flex items-center justify-between">
          <Link
            to="/submit"
            onClick={() => setDrawerOpen(false)}
            className="text-xs font-semibold text-[#2E3FD1] hover:underline"
          >
            Manage Claims →
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="px-4 py-2 text-xs font-medium border border-[#CFD5E0] bg-white rounded-xl text-[#18191F] cursor-pointer"
          >
            Close
          </button>
        </div>
      </AnimatedDrawer>

      {/* Portfolio Studio Modal */}
      {isOwnStudentView && (
        <ThemeSettingsModal
          open={studioOpen}
          onClose={() => setStudioOpen(false)}
          initialTab={studioInitialTab}
        />
      )}
    </motion.div>
  );
}

/**
 * Full-bleed photographic visual collage tile with measured contrast scrim
 * and ultra-minimal typography (category, year, title, verified shield).
 */
function PhotoCollageTile({
  entry,
  imgUrl,
  index,
  theme,
  className = '',
  isLarge = false,
  onSelect,
}: {
  entry: PortfolioEntryItem;
  imgUrl: string;
  index: number;
  theme: PortfolioThemeSpec;
  className?: string;
  isLarge?: boolean;
  onSelect: () => void;
}) {
  const c = theme.classes;
  return (
    <motion.article
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.42, delay: Math.min(index * 0.06, 0.3), ease: EASE_OUT_EXPO }}
      whileHover={{ y: -5 }}
      whileTap={{ scale: 0.99 }}
      onClick={onSelect}
      className={`group relative cursor-pointer overflow-hidden bg-[#121520] ${
        isLarge ? c.featuredCard : c.card
      } ${className}`}
    >
      <img
        src={imgUrl}
        alt={entry.title}
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
      />
      {/* Measured contrast scrim for guaranteed WCAG AA white text legibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/10 transition-opacity duration-300 group-hover:from-black/90"
      />

      {/* Minimal Top Bar: Verified Shield + Year */}
      <div className="relative z-10 p-4 sm:p-5 flex items-center justify-between text-white/90">
        <span className="w-8 h-8 rounded-full bg-black/45 backdrop-blur-sm border border-white/15 flex items-center justify-center">
          <ShieldCheck className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
        </span>
        <span className={`${c.monoFont} text-[11px] px-2.5 py-1 rounded-lg bg-black/45 backdrop-blur-sm tabular-nums`}>
          {getYearShort(entry.eventDate)}
        </span>
      </div>

      {/* Minimal Bottom Caption */}
      <div className="absolute bottom-0 inset-x-0 z-10 p-5 sm:p-6 flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className={`${c.monoFont} text-[11px] text-white/80 tracking-wide`}>
            {entry.categoryName}
          </p>
          <h3
            className={`${c.displayFont} ${
              isLarge ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'
            } font-semibold text-white leading-snug line-clamp-2 text-balance`}
          >
            {entry.title}
          </h3>
        </div>
        <span className="w-9 h-9 rounded-full bg-white/15 group-hover:bg-white text-white group-hover:text-[#121520] backdrop-blur-sm flex items-center justify-center shrink-0 transition-colors duration-200">
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </span>
      </div>
    </motion.article>
  );
}
