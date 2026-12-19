import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, ImagePlus, Palette, Sparkles, User, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  CURATED_PORTRAITS,
  PORTFOLIO_THEMES,
  getDefaultPortraitForStudent,
  type PortfolioThemeId,
  type PortfolioThemeSpec,
} from '../../domain/themes.ts';
import {
  AnimatedBanner,
  AnimatedModal,
  EASE_OUT_EXPO,
  SPRING_SNAPPY,
} from '../motion/MotionPrimitives.tsx';

type StudioTab = 'themes' | 'profile';

async function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image.'));
      img.onload = () => {
        const maxW = 720;
        const maxH = 960;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function ThemeMiniLayoutPreview({ theme, active }: { theme: PortfolioThemeSpec; active: boolean }) {
  const { canvas, surface, accent, ink, radiusClass } = theme.preview;
  const borderCol =
    theme.id === 'indie-zine'
      ? '#18181B'
      : theme.isDark
        ? 'rgba(255,255,255,0.16)'
        : 'rgba(15,23,42,0.12)';

  const portraitPill = (extra = '') => (
    <div
      style={{ backgroundColor: accent, opacity: 0.92 }}
      className={`shrink-0 flex items-end justify-center overflow-hidden ${extra}`}
    >
      <div className="w-6 h-8 rounded-t-full bg-white/35" />
    </div>
  );

  return (
    <div
      style={{ backgroundColor: canvas }}
      className={`h-24 w-full p-2 border border-black/10 overflow-hidden relative ${radiusClass}`}
    >
      {/* 1. Editorial Spread: Portrait LEFT + Text RIGHT */}
      {theme.layoutVariant === 'editorial-spread' && (
        <div className="h-full flex gap-2">
          {portraitPill('w-11 h-full rounded-xl')}
          <div
            style={{ backgroundColor: surface, borderColor: borderCol }}
            className="flex-1 rounded-xl border p-2 flex flex-col justify-between"
          >
            <div className="space-y-1">
              <div style={{ backgroundColor: ink, opacity: 0.85 }} className="h-2 w-14 rounded-sm" />
              <div style={{ backgroundColor: accent }} className="h-1.5 w-8 rounded-full" />
            </div>
            <div className="grid grid-cols-2 gap-1">
              <div style={{ backgroundColor: ink, opacity: 0.14 }} className="h-5 rounded-md" />
              <div style={{ backgroundColor: ink, opacity: 0.22 }} className="h-5 rounded-md" />
            </div>
          </div>
        </div>
      )}

      {/* 2. Retro Desktop: Dual Framed OS Windows */}
      {theme.layoutVariant === 'retro-desktop' && (
        <div className="h-full flex gap-1.5">
          <div
            style={{ backgroundColor: surface, borderColor: borderCol }}
            className="flex-1 rounded-md border overflow-hidden flex flex-col"
          >
            <div style={{ backgroundColor: accent, opacity: 0.25 }} className="h-2.5 px-1 flex items-center gap-0.5">
              <span className="w-1 h-1 rounded-full bg-rose-500" />
              <span className="w-1 h-1 rounded-full bg-amber-400" />
              <span className="w-1 h-1 rounded-full bg-emerald-400" />
            </div>
            <div className="p-1.5 space-y-1">
              <div style={{ backgroundColor: ink, opacity: 0.85 }} className="h-1.5 w-12 rounded-xs" />
              <div style={{ backgroundColor: accent }} className="h-3 w-full rounded-xs opacity-70" />
            </div>
          </div>
          <div
            style={{ backgroundColor: surface, borderColor: borderCol }}
            className="w-11 rounded-md border overflow-hidden flex flex-col"
          >
            <div style={{ backgroundColor: accent, opacity: 0.25 }} className="h-2.5" />
            <div className="flex-1 p-1">{portraitPill('w-full h-full rounded-xs')}</div>
          </div>
        </div>
      )}

      {/* 3. Zine Scrapbook: Tilted Polaroid + Sticker Cards */}
      {theme.layoutVariant === 'zine-scrapbook' && (
        <div className="h-full flex items-center gap-2">
          <div
            style={{ backgroundColor: surface, borderColor: borderCol }}
            className="flex-1 h-full rounded-lg border-2 p-2 flex flex-col justify-between shadow-[2px_2px_0_#18181B]"
          >
            <div style={{ backgroundColor: ink, opacity: 0.9 }} className="h-2 w-12 rounded-xs" />
            <div className="flex gap-1">
              <div style={{ backgroundColor: accent }} className="h-6 flex-1 rounded-md -rotate-2" />
              <div style={{ backgroundColor: ink, opacity: 0.2 }} className="h-6 flex-1 rounded-md rotate-2" />
            </div>
          </div>
          <div className="p-1 bg-white rounded-lg border border-black/20 -rotate-3 shadow-sm">
            {portraitPill('w-9 h-14 rounded-md')}
          </div>
        </div>
      )}

      {/* 4. Cinema Spotlight: Centered Portrait Stage */}
      {theme.layoutVariant === 'cinema-spotlight' && (
        <div
          style={{ backgroundColor: surface, borderColor: borderCol }}
          className="h-full rounded-xl border px-2 py-1.5 flex items-center justify-between gap-1.5"
        >
          <div className="space-y-1 flex-1">
            <div style={{ backgroundColor: ink, opacity: 0.85 }} className="h-2 w-10 rounded-xs" />
            <div style={{ backgroundColor: ink, opacity: 0.3 }} className="h-1.5 w-8 rounded-xs" />
          </div>
          {portraitPill('w-10 h-full rounded-lg')}
          <div className="space-y-1 flex-1 flex flex-col items-end">
            <div style={{ backgroundColor: accent }} className="h-2 w-7 rounded-xs" />
            <div style={{ backgroundColor: ink, opacity: 0.25 }} className="h-2 w-9 rounded-xs" />
          </div>
        </div>
      )}

      {/* 5. Swiss Folio: Full-Width Top Masthead + 2-Col Modular Split */}
      {theme.layoutVariant === 'swiss-folio' && (
        <div
          style={{ backgroundColor: surface, borderColor: borderCol }}
          className="h-full rounded-lg border p-2 flex flex-col gap-1.5"
        >
          <div style={{ backgroundColor: ink, opacity: 0.9 }} className="h-2.5 w-full rounded-xs" />
          <div className="flex-1 flex gap-1.5">
            {portraitPill('w-9 h-full rounded-sm')}
            <div className="flex-1 grid grid-cols-2 gap-1">
              <div style={{ backgroundColor: accent, opacity: 0.8 }} className="rounded-sm" />
              <div style={{ backgroundColor: ink, opacity: 0.16 }} className="rounded-sm" />
            </div>
          </div>
        </div>
      )}

      {/* 6. Bento Collage: Right Portrait + Asymmetric Bento */}
      {theme.layoutVariant === 'bento-collage' && (
        <div className="h-full flex gap-2">
          <div
            style={{ backgroundColor: surface, borderColor: borderCol }}
            className="flex-1 rounded-xl border p-2 flex flex-col justify-between"
          >
            <div className="space-y-1">
              <div style={{ backgroundColor: accent }} className="h-1.5 w-7 rounded-full" />
              <div style={{ backgroundColor: ink, opacity: 0.85 }} className="h-2 w-14 rounded-sm" />
            </div>
            <div className="grid grid-cols-3 gap-1">
              <div style={{ backgroundColor: accent, opacity: 0.8 }} className="h-4 col-span-2 rounded-md" />
              <div style={{ backgroundColor: ink, opacity: 0.22 }} className="h-4 rounded-md" />
            </div>
          </div>
          {portraitPill('w-11 h-full rounded-xl')}
        </div>
      )}

      {active && (
        <motion.span
          layoutId="theme-active-check"
          transition={SPRING_SNAPPY}
          className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#2E3FD1] text-white flex items-center justify-center shadow-md"
        >
          <Check className="w-3 h-3" aria-hidden="true" />
        </motion.span>
      )}
    </div>
  );
}

export function ThemeSettingsModal({
  open,
  onClose,
  initialTab = 'themes',
}: {
  open: boolean;
  onClose: () => void;
  initialTab?: StudioTab;
}) {
  const { user, updatePreferences } = useAuth();
  const [studioTab, setStudioTab] = useState<StudioTab>(initialTab);
  const [savingThemeId, setSavingThemeId] = useState<string | null>(null);
  const [bioDraft, setBioDraft] = useState('');
  const [portraitDraft, setPortraitDraft] = useState<string>('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const prevOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (justOpened && user) {
      setStudioTab(initialTab);
      setStatusMsg(null);
      setBioDraft(user.studentProfile?.portfolioBio ?? '');
      setPortraitDraft(
        getDefaultPortraitForStudent(user.fullName, user.studentProfile?.portraitUrl)
      );
    }
  }, [open, initialTab, user]);

  if (!user) return null;

  const isStudent = user.role === 'STUDENT';
  const currentThemeId = (user.portfolioTheme || 'executive-obsidian') as PortfolioThemeId;

  const visibleThemes = PORTFOLIO_THEMES;

  const handleSelectTheme = async (themeId: PortfolioThemeId) => {
    if (themeId === currentThemeId) return;
    setSavingThemeId(themeId);
    setStatusMsg(null);
    try {
      await updatePreferences({ portfolioTheme: themeId });
      const chosen = PORTFOLIO_THEMES.find((t) => t.id === themeId);
      setStatusMsg({
        type: 'success',
        text: `Applied ${chosen?.name ?? themeId}.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save theme.',
      });
    } finally {
      setSavingThemeId(null);
    }
  };

  const handleUploadPortrait = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSavingProfile(true);
    setStatusMsg(null);
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setPortraitDraft(dataUrl);
      await updatePreferences({ portraitUrl: dataUrl });
      setStatusMsg({ type: 'success', text: 'Portrait updated.' });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to process image.',
      });
    } finally {
      setSavingProfile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setStatusMsg(null);
    try {
      await updatePreferences({
        portraitUrl: portraitDraft || null,
        portfolioBio: bioDraft.trim() || null,
      });
      setStatusMsg({ type: 'success', text: 'Saved.' });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <AnimatedModal
      open={open}
      onClose={onClose}
      ariaLabel="Theme and Portfolio Settings"
      maxWidth="max-w-4xl"
      dialogClassName="bg-transparent rounded-[22px] shadow-2xl"
    >
      <div
        style={{
          backgroundColor: 'var(--app-surface)',
          borderColor: 'var(--app-border)',
          color: 'var(--app-ink)',
        }}
        className="max-h-[calc(100dvh-3rem)] flex flex-col border rounded-[22px] overflow-hidden"
      >
        {/* Clean Minimal Studio Header */}
        <div
          style={{
            backgroundColor: 'var(--app-surface-subtle)',
            borderColor: 'var(--app-divider)',
            color: 'var(--app-ink)',
          }}
          className="px-6 py-4 border-b flex items-center justify-between gap-4 shrink-0"
        >
          <div className="flex items-center gap-3">
            <div
              style={{
                backgroundColor: 'var(--app-accent)',
                color: 'var(--app-accent-ink)',
              }}
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            >
              <Palette className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg font-semibold">Themes & Appearance</h2>
          </div>

          <motion.button
            type="button"
            whileHover={{ rotate: 90 }}
            whileTap={{ scale: 0.9 }}
            transition={{ duration: 0.16 }}
            aria-label="Close theme settings"
            onClick={onClose}
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-border)',
              color: 'var(--app-ink)',
            }}
            className="w-8 h-8 rounded-xl border flex items-center justify-center opacity-80 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </motion.button>
        </div>

        {/* Minimal Sub-nav */}
        {isStudent && (
          <div
            style={{
              backgroundColor: 'var(--app-surface-subtle)',
              borderColor: 'var(--app-divider)',
            }}
            className="px-6 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStudioTab('themes')}
                style={
                  studioTab === 'themes'
                    ? {
                        backgroundColor: 'var(--app-accent)',
                        color: 'var(--app-accent-ink)',
                      }
                    : { color: 'var(--app-ink-body)' }
                }
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity hover:opacity-90 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Themes & Layouts
              </button>
              <button
                type="button"
                onClick={() => setStudioTab('profile')}
                style={
                  studioTab === 'profile'
                    ? {
                        backgroundColor: 'var(--app-accent)',
                        color: 'var(--app-accent-ink)',
                      }
                    : { color: 'var(--app-ink-body)' }
                }
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity hover:opacity-90 cursor-pointer"
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                Portrait & Bio
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <AnimatedBanner
            show={Boolean(statusMsg)}
            role={statusMsg?.type === 'error' ? 'alert' : 'status'}
            className={`p-3 rounded-xl border text-xs font-medium ${
              statusMsg?.type === 'error'
                ? 'border-[#B42318]/30 bg-[#FEF3F2] text-[#B42318]'
                : 'border-[#0F6E43]/30 bg-[#ECFDF3] text-[#0F6E43]'
            }`}
          >
            {statusMsg?.text}
          </AnimatedBanner>

          {studioTab === 'themes' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleThemes.map((theme, idx) => {
                  const active = theme.id === currentThemeId;
                  const busy = savingThemeId === theme.id;

                  return (
                    <motion.button
                      key={theme.id}
                      type="button"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.24,
                        delay: Math.min(idx * 0.025, 0.2),
                        ease: EASE_OUT_EXPO,
                      }}
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.985 }}
                      disabled={busy}
                      onClick={() => handleSelectTheme(theme.id)}
                      className="group text-left rounded-2xl border-2 p-3 transition-all cursor-pointer"
                      style={{
                        borderColor: active ? 'var(--app-accent)' : 'var(--app-divider)',
                        backgroundColor: active ? 'var(--app-accent-soft)' : 'var(--app-surface)',
                      }}
                    >
                      <ThemeMiniLayoutPreview theme={theme} active={active} />

                      <div className="mt-2.5 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            style={{ color: 'var(--app-ink)' }}
                            className="text-sm font-semibold truncate"
                          >
                            {theme.name}
                          </span>
                          <span
                            style={{ color: 'var(--app-accent)' }}
                            className="text-[11px] font-mono shrink-0"
                          >
                            {theme.layoutLabel}
                          </span>
                        </div>
                        <p
                          style={{ color: 'var(--app-ink-muted)' }}
                          className="text-xs truncate"
                        >
                          {theme.tagline}
                        </p>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveProfile} className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-5 space-y-3">
                <div className="aspect-[3/4] w-full max-w-[250px] rounded-[24px] overflow-hidden border border-[#D9DDE5] bg-[#F4F6FA] shadow-md">
                  <img
                    src={portraitDraft}
                    alt={user.fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleUploadPortrait}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-3.5 rounded-xl border border-[#CFD5E0] bg-white hover:border-[#2E3FD1] text-xs font-medium text-[#121520] inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#2E3FD1]" aria-hidden="true" />
                    Upload Photo
                  </button>
                </div>
              </div>

              <div className="md:col-span-7 space-y-5">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#121520]">Presets</p>
                  <div className="grid grid-cols-2 gap-3">
                    {CURATED_PORTRAITS.map((preset) => {
                      const selected = portraitDraft === preset.url;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setPortraitDraft(preset.url)}
                          style={{
                            borderColor: selected ? 'var(--app-accent)' : 'var(--app-divider)',
                            backgroundColor: selected ? 'var(--app-accent-soft)' : 'var(--app-surface)',
                          }}
                          className="p-2 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-3"
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
                            referrerPolicy="no-referrer"
                            className="w-11 h-14 rounded-xl object-cover object-top shrink-0"
                          />
                          <span className="text-xs font-medium text-[#121520]">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="portfolio-bio-input"
                    className="block text-xs font-semibold text-[#121520] mb-1.5"
                  >
                    Short Bio (Optional)
                  </label>
                  <textarea
                    id="portfolio-bio-input"
                    rows={3}
                    maxLength={200}
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                    placeholder="One brief line..."
                    className="w-full p-3 text-sm border border-[#CFD5E0] rounded-2xl text-[#121520]"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-9 px-4 rounded-xl border border-[#CFD5E0] text-xs font-medium text-[#121520] cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="crest-btn-primary h-9 px-5 rounded-xl text-xs font-medium disabled:opacity-60 cursor-pointer"
                  >
                    {savingProfile ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </AnimatedModal>
  );
}
