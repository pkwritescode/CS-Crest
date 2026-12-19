import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Link2,
  Lock,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../services/apiClient.ts';
import {
  AnimatedBanner,
  AnimatedModal,
  SPRING_SNAPPY,
} from '../motion/MotionPrimitives.tsx';

interface SharePortfolioModalProps {
  open: boolean;
  onClose: () => void;
  studentName: string;
  rollNumber: string;
  shareToken: string | null;
  shareEnabled: boolean;
  onShareStateChange: (next: { shareToken: string | null; shareEnabled: boolean }) => void;
}

export function SharePortfolioModal({
  open,
  onClose,
  studentName,
  rollNumber,
  shareToken,
  shareEnabled,
  onShareStateChange,
}: SharePortfolioModalProps) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const shareUrl =
    shareToken && typeof window !== 'undefined'
      ? `${window.location.origin}/p/${shareToken}`
      : '';

  useEffect(() => {
    let active = true;
    if (!open || !shareEnabled || !shareUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(shareUrl, {
      width: 560,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#121520',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, shareEnabled, shareUrl]);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setFeedback(null);
    }
  }, [open]);

  const callShareAction = async (action: 'enable' | 'disable' | 'regenerate') => {
    setBusy(true);
    setFeedback(null);
    try {
      const data = await apiRequest<{ shareToken: string | null; shareEnabled: boolean }>(
        '/portfolios/me/share',
        {
          method: 'POST',
          body: JSON.stringify({ action }),
        }
      );
      onShareStateChange(data);
      setFeedback({
        type: 'success',
        text:
          action === 'disable'
            ? 'Public link disabled.'
            : action === 'regenerate'
              ? 'New link created. Previous links no longer work.'
              : 'Public link enabled.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update sharing settings.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback({ type: 'error', text: 'Copy failed. Please select and copy the URL manually.' });
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `CS-Crest-QR-${rollNumber.replace(/[^a-zA-Z0-9-_]/g, '')}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <AnimatedModal
      open={open}
      onClose={onClose}
      ariaLabel="Share Portfolio"
      maxWidth="max-w-lg"
      dialogClassName="bg-transparent rounded-[24px] shadow-2xl"
    >
      <div
        style={{
          backgroundColor: 'var(--app-surface)',
          borderColor: 'var(--app-border)',
          color: 'var(--app-ink)',
        }}
        className="max-h-[calc(100dvh-3rem)] flex flex-col border rounded-[24px] overflow-hidden"
      >
        {/* Header */}
        <div
          style={{
            backgroundColor: 'var(--app-surface-subtle)',
            borderColor: 'var(--app-divider)',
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
              <Share2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold leading-tight">Share Portfolio</h2>
              <p
                style={{ color: 'var(--app-ink-muted)' }}
                className="text-xs leading-tight mt-0.5"
              >
                Read-only link & QR code
              </p>
            </div>
          </div>

          <motion.button
            type="button"
            whileHover={{ rotate: 90 }}
            whileTap={{ scale: 0.9 }}
            transition={{ duration: 0.16 }}
            aria-label="Close share dialog"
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

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <AnimatedBanner
            show={Boolean(feedback)}
            role={feedback?.type === 'error' ? 'alert' : 'status'}
            className={`p-3 rounded-xl border text-xs font-medium ${
              feedback?.type === 'error'
                ? 'border-[#B42318]/30 bg-[#FEF3F2] text-[#B42318]'
                : 'border-[#0F6E43]/30 bg-[#ECFDF3] text-[#0F6E43]'
            }`}
          >
            {feedback?.text}
          </AnimatedBanner>

          {/* Toggle Row */}
          <div
            style={{
              backgroundColor: 'var(--app-surface-subtle)',
              borderColor: 'var(--app-divider)',
            }}
            className="p-4 rounded-2xl border flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                style={{
                  backgroundColor: shareEnabled ? 'rgba(15, 110, 67, 0.14)' : 'var(--app-surface)',
                  color: shareEnabled ? '#0F6E43' : 'var(--app-ink-muted)',
                  borderColor: 'var(--app-divider)',
                }}
                className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
              >
                {shareEnabled ? (
                  <Globe className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Lock className="w-4 h-4" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {shareEnabled ? 'Public link active' : 'Private'}
                </p>
                <p style={{ color: 'var(--app-ink-muted)' }} className="text-xs">
                  {shareEnabled
                    ? 'Anyone with the link can view verified items.'
                    : 'Enable to generate a link and QR code.'}
                </p>
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={SPRING_SNAPPY}
              disabled={busy}
              onClick={() => callShareAction(shareEnabled ? 'disable' : 'enable')}
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all disabled:opacity-60 ${
                shareEnabled
                  ? 'border border-[#B42318]/30 bg-[#FEF3F2] text-[#B42318] hover:bg-[#FEE4E2]'
                  : 'crest-btn-primary'
              }`}
            >
              {busy ? '...' : shareEnabled ? 'Disable' : 'Enable'}
            </motion.button>
          </div>

          {shareEnabled && shareUrl && (
            <div className="space-y-5">
              {/* QR Card */}
              <div className="flex flex-col items-center gap-3">
                <div className="p-4 rounded-2xl bg-white border border-[#D9DDE5] shadow-md">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR code for ${studentName}'s verified CS Crest portfolio`}
                      className="w-44 h-44 sm:w-48 sm:h-48 object-contain"
                    />
                  ) : (
                    <div className="w-44 h-44 sm:w-48 sm:h-48 rounded-xl crest-shimmer" />
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={!qrDataUrl}
                    onClick={handleDownloadQr}
                    className="crest-btn-primary h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download QR
                  </button>
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      backgroundColor: 'var(--app-surface-subtle)',
                      borderColor: 'var(--app-border)',
                      color: 'var(--app-ink)',
                    }}
                    className="h-9 px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    Preview
                  </a>
                </div>
              </div>

              {/* Share URL Copy Row */}
              <div className="space-y-2">
                <label
                  htmlFor="share-portfolio-url"
                  style={{ color: 'var(--app-ink-muted)' }}
                  className="flex items-center gap-1.5 text-xs font-medium"
                >
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Read-only link
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="share-portfolio-url"
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    style={{
                      backgroundColor: 'var(--app-surface-subtle)',
                      borderColor: 'var(--app-border)',
                      color: 'var(--app-ink)',
                    }}
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl border font-mono text-xs"
                  />
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={handleCopy}
                    className="h-10 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: copied ? '#0F6E43' : 'var(--app-accent)',
                      borderColor: copied ? '#0F6E43' : 'var(--app-accent)',
                      color: copied ? '#FFFFFF' : 'var(--app-accent-ink)',
                    }}
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </motion.button>
                </div>
              </div>

              {/* Regenerate Link */}
              <div
                style={{ borderColor: 'var(--app-divider)' }}
                className="pt-3 border-t flex items-center justify-between gap-3"
              >
                <span style={{ color: 'var(--app-ink-muted)' }} className="text-[11px]">
                  Emails and pending claims stay hidden.
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => callShareAction('regenerate')}
                  style={{ color: 'var(--app-ink-body)' }}
                  className="text-xs font-medium inline-flex items-center gap-1.5 hover:underline whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  New link
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </AnimatedModal>
  );
}
