import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ImagePlus,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { ACHIEVEMENT_LEVEL_LABELS } from '../../domain/rules.ts';
import { apiRequest } from '../../services/apiClient.ts';
import type { PortfolioThemeSpec } from '../../domain/themes.ts';
import type { AchievementLevel } from '../../types/crest.ts';
import {
  AnimatedBanner,
  AnimatedModal,
  EASE_OUT_EXPO,
  SPRING_BOUNCY,
} from '../motion/MotionPrimitives.tsx';

export interface GalleryAchievementItem {
  id: string;
  title: string;
  categoryName: string;
  achievementLevel: AchievementLevel;
  outcomeSummary: string | null;
  eventDate: string;
  verifierName: string;
  provenanceLabel: string;
  verificationTimestamp: string;
  galleryUrls: string[];
}

const MAX_PHOTOS = 6;

async function resizeGalleryImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const maxW = 1200;
        const maxH = 900;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AchievementGalleryModal({
  entry,
  fallbackImgUrl,
  theme,
  onClose,
  canEdit = false,
  onGalleryUpdated,
  onExportPdf,
  exportingPdf = false,
}: {
  entry: GalleryAchievementItem | null;
  fallbackImgUrl: string;
  theme: PortfolioThemeSpec;
  onClose: () => void;
  canEdit?: boolean;
  onGalleryUpdated?: (entryId: string, nextUrls: string[]) => void;
  onExportPdf?: () => void;
  exportingPdf?: boolean;
}) {
  const c = theme.classes;
  const [activeIndex, setActiveIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadedUrls = entry?.galleryUrls ?? [];
  const photos = uploadedUrls.length > 0 ? uploadedUrls : [fallbackImgUrl];
  const safeIndex = activeIndex < photos.length ? activeIndex : 0;

  useEffect(() => {
    setActiveIndex(0);
    setErrorMsg(null);
  }, [entry?.id]);

  useEffect(() => {
    if (!entry || photos.length <= 1) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') {
        setActiveIndex((prev) => (prev + 1) % photos.length);
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entry, photos.length]);

  const persistGallery = async (nextUrls: string[]) => {
    if (!entry) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const data = await apiRequest<{ id: string; galleryUrls: string[] }>(
        `/portfolios/me/achievements/${entry.id}/gallery`,
        {
          method: 'PATCH',
          body: JSON.stringify({ galleryUrls: nextUrls }),
        }
      );
      onGalleryUpdated?.(entry.id, data.galleryUrls);
      setActiveIndex((idx) => Math.min(idx, Math.max(0, data.galleryUrls.length - 1)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save photos.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length || !entry) return;
    const remaining = MAX_PHOTOS - uploadedUrls.length;
    if (remaining <= 0) {
      setErrorMsg(`Up to ${MAX_PHOTOS} photos per achievement.`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const chosen = files.slice(0, remaining);
      const encoded = await Promise.all(chosen.map((f) => resizeGalleryImage(f)));
      const nextUrls = [...uploadedUrls, ...encoded].slice(0, MAX_PHOTOS);
      await persistGallery(nextUrls);
      setActiveIndex(nextUrls.length - 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process photo.');
      setSaving(false);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = async (removeIdx: number) => {
    const nextUrls = uploadedUrls.filter((_, i) => i !== removeIdx);
    await persistGallery(nextUrls);
  };

  const handleSetCover = async (coverIdx: number) => {
    if (coverIdx <= 0 || coverIdx >= uploadedUrls.length) return;
    const nextUrls = [
      uploadedUrls[coverIdx],
      ...uploadedUrls.filter((_, i) => i !== coverIdx),
    ];
    await persistGallery(nextUrls);
    setActiveIndex(0);
  };

  return (
    <AnimatedModal
      open={Boolean(entry)}
      onClose={onClose}
      ariaLabel="Official Verified Achievement Record"
      maxWidth="max-w-2xl"
      dialogClassName="bg-transparent rounded-[24px] shadow-2xl"
    >
      {entry && (
        <div className={`max-h-[calc(100dvh-3rem)] flex flex-col rounded-[24px] overflow-hidden ${c.modalSurface}`}>
          {/* Full-bleed Photo Carousel Stage */}
          <div className="relative h-64 sm:h-80 w-full overflow-hidden bg-[#0E1118] shrink-0">
            <AnimatePresence mode="wait">
              <motion.img
                key={`${entry.id}-${safeIndex}-${photos[safeIndex].slice(-24)}`}
                src={photos[safeIndex]}
                alt={`${entry.title} — photo ${safeIndex + 1}`}
                referrerPolicy="no-referrer"
                initial={{ opacity: 0.25, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0.25 }}
                transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                className="w-full h-full object-cover"
              />
            </AnimatePresence>

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/20"
            />

            {/* Top Controls: Counter + Close */}
            <div className="absolute top-4 inset-x-4 flex items-center justify-between gap-3">
              <span
                className={`${c.monoFont} text-[11px] px-2.5 py-1 rounded-lg bg-black/50 backdrop-blur-sm text-white/95 border border-white/15 tabular-nums`}
              >
                {uploadedUrls.length > 0
                  ? `${safeIndex + 1} / ${photos.length}`
                  : 'Cover'}
              </span>

              <motion.button
                type="button"
                whileHover={{ rotate: 90 }}
                whileTap={{ scale: 0.9 }}
                transition={{ duration: 0.16 }}
                aria-label="Close"
                onClick={onClose}
                className="w-9 h-9 rounded-xl border border-white/25 bg-black/50 backdrop-blur-sm flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </motion.button>
            </div>

            {/* Carousel Prev/Next */}
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={() => setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl bg-black/50 hover:bg-black/75 border border-white/20 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % photos.length)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl bg-black/50 hover:bg-black/75 border border-white/20 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}

            {/* Caption */}
            <div className="absolute bottom-4 inset-x-5 sm:inset-x-6 space-y-1">
              <p className={`${c.monoFont} text-[11px] text-white/80`}>
                {entry.categoryName} · {ACHIEVEMENT_LEVEL_LABELS[entry.achievementLevel]} ·{' '}
                {entry.eventDate}
              </p>
              <h2 className={`${c.displayFont} text-xl sm:text-2xl font-semibold text-white leading-snug`}>
                {entry.title}
              </h2>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
            <AnimatedBanner
              show={Boolean(errorMsg)}
              role="alert"
              className="p-3 rounded-xl border border-[#B42318]/30 bg-[#FEF3F2] text-xs font-medium text-[#B42318]"
            >
              {errorMsg}
            </AnimatedBanner>

            {/* Thumbnail Strip + Student Upload Controls */}
            {(uploadedUrls.length > 0 || canEdit) && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-semibold ${c.heading}`}>
                    Photos ({uploadedUrls.length}/{MAX_PHOTOS})
                  </span>
                  {canEdit && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        onChange={handleUploadFiles}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={saving || uploadedUrls.length >= MAX_PHOTOS}
                        onClick={() => fileInputRef.current?.click()}
                        className={`h-8 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                          theme.isDark
                            ? 'border-white/20 bg-white/5 text-white hover:bg-white/12'
                            : 'border-[#CFD5E0] bg-white text-[#18191F] hover:border-[#2E3FD1]'
                        }`}
                      >
                        <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                        {saving ? 'Saving...' : 'Add photos'}
                      </button>
                    </>
                  )}
                </div>

                {uploadedUrls.length > 0 && (
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {uploadedUrls.map((url, idx) => {
                      const isActive = idx === safeIndex;
                      return (
                        <div key={`${idx}-${url.slice(-16)}`} className="relative group shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveIndex(idx)}
                            className={`w-16 h-12 rounded-xl overflow-hidden border-2 transition-all cursor-pointer block ${
                              isActive
                                ? 'border-[#2E3FD1] scale-[1.03]'
                                : 'border-transparent opacity-75 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={url}
                              alt={`Thumbnail ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>

                          {idx === 0 && (
                            <span
                              title="Cover photo"
                              className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-[#2E3FD1] text-white flex items-center justify-center shadow-sm pointer-events-none"
                            >
                              <Star className="w-2.5 h-2.5 fill-current" />
                            </span>
                          )}

                          {canEdit && (
                            <div className="absolute -top-1.5 -right-1.5 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              {idx > 0 && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  title="Set as cover"
                                  aria-label={`Set photo ${idx + 1} as cover`}
                                  onClick={() => handleSetCover(idx)}
                                  className="w-5 h-5 rounded-full bg-[#18191F] text-white flex items-center justify-center shadow cursor-pointer"
                                >
                                  <Star className="w-2.5 h-2.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={saving}
                                title="Remove photo"
                                aria-label={`Remove photo ${idx + 1}`}
                                onClick={() => handleRemovePhoto(idx)}
                                className="w-5 h-5 rounded-full bg-[#B42318] text-white flex items-center justify-center shadow cursor-pointer"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {entry.outcomeSummary && (
              <p className={`text-sm leading-relaxed p-4 ${c.callout} ${c.bodyText}`}>
                {entry.outcomeSummary}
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
                <p className="font-semibold">{entry.provenanceLabel}</p>
                <p className="opacity-85 mt-0.5">
                  {entry.verifierName} ·{' '}
                  <span className={`${c.monoFont} tabular-nums`}>
                    {entry.verificationTimestamp.slice(0, 10)}
                  </span>
                </p>
              </div>
            </div>

            <div className={`pt-3.5 border-t flex items-center justify-between gap-3 ${c.divider}`}>
              {onExportPdf ? (
                <button
                  type="button"
                  onClick={onExportPdf}
                  disabled={exportingPdf}
                  className={`text-xs font-semibold hover:underline inline-flex items-center gap-1.5 cursor-pointer ${c.accentText}`}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Transcript PDF
                </button>
              ) : (
                <span className={`text-[11px] ${c.mutedText}`}>Verified by CS Crest</span>
              )}
              <button
                type="button"
                onClick={onClose}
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
  );
}
