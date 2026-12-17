import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  Maximize2,
  MessageSquareWarning,
  ShieldAlert,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../services/apiClient.ts';
import { ACHIEVEMENT_LEVEL_LABELS } from '../domain/rules.ts';
import type { ExternalSubmissionItem } from '../types/crest.ts';
import {
  AnimatedBanner,
  AnimatedCounter,
  AnimatedModal,
  EASE_OUT_EXPO,
  RevealBlock,
  SPRING_SNAPPY,
  SlidingTabBar,
  TopAccentLine,
} from '../components/motion/MotionPrimitives.tsx';

interface EvidenceInfo {
  signedUrl: string | null;
  mimeType: string | null;
  externalUrl: string | null;
  expiresInSec: number;
}

const SCOPE_TABS: Array<{ id: 'assigned' | 'all'; label: string }> = [
  { id: 'assigned', label: 'Assigned to Me' },
  { id: 'all', label: 'All Institutional Pending' },
];

export function VerificationQueuePage() {
  const { user, categories, refreshNotifications } = useAuth();
  const [items, setItems] = useState<ExternalSubmissionItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<'oldest_first' | 'newest_first'>('oldest_first');
  const [scope, setScope] = useState<'assigned' | 'all'>(
    user?.role === 'ADMIN' ? 'all' : 'assigned'
  );

  // Evidence Viewer
  const [evidence, setEvidence] = useState<EvidenceInfo | null>(null);
  const [loadingEvidence, setLoadingEvidence] = useState(false);
  const [zoomPct, setZoomPct] = useState(100);

  // Actions
  const [approveRemarks, setApproveRemarks] = useState('');
  const [reassignCategoryId, setReassignCategoryId] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  // Clarify / Reject Modal
  const [modalAction, setModalAction] = useState<'CLARIFY' | 'REJECT' | null>(null);
  const [modalRemarks, setModalRemarks] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (categoryFilter) qs.set('category_id', categoryFilter);
      qs.set('sort', sortOrder);
      qs.set('scope', scope);

      const data = await apiRequest<{ totalPending: number; items: ExternalSubmissionItem[] }>(
        `/verifications/queue?${qs.toString()}`
      );
      setItems(data.items);
      setSelectedId((prev) => {
        if (prev && data.items.some((i) => i.id === prev)) return prev;
        return data.items[0]?.id ?? null;
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load verification queue.',
      });
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, sortOrder, scope]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const selectedItem = items.find((i) => i.id === selectedId) ?? null;

  useEffect(() => {
    if (!selectedItem) {
      setEvidence(null);
      return;
    }
    setReassignCategoryId(selectedItem.categoryId);
    setApproveRemarks('');
    setZoomPct(100);

    let cancelled = false;
    async function fetchEvidence() {
      setLoadingEvidence(true);
      try {
        const data = await apiRequest<EvidenceInfo>(
          `/verifications/${selectedItem!.id}/evidence-url`
        );
        if (!cancelled) setEvidence(data);
      } catch (err) {
        console.error('Failed to fetch signed evidence URL:', err);
        if (!cancelled) setEvidence(null);
      } finally {
        if (!cancelled) setLoadingEvidence(false);
      }
    }
    fetchEvidence();
    return () => {
      cancelled = true;
    };
  }, [selectedItem]);

  const submitDecision = async (
    action: 'APPROVE' | 'CLARIFY' | 'REJECT',
    remarks?: string
  ) => {
    if (!selectedItem) return;
    setActionBusy(true);
    setFeedback(null);
    setModalError(null);
    try {
      await apiRequest(`/verifications/${selectedItem.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ action, remarks }),
      });

      setModalAction(null);
      setModalRemarks('');
      setFeedback({
        type: 'success',
        text:
          action === 'APPROVE'
            ? `"${selectedItem.title}" verified and published to ${selectedItem.studentName}'s portfolio.`
            : action === 'CLARIFY'
              ? `Clarification request dispatched to ${selectedItem.studentName}.`
              : `"${selectedItem.title}" rejected and archived in the institutional audit log.`,
      });
      await Promise.all([loadQueue(), refreshNotifications()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to record verification decision.';
      if (modalAction) setModalError(msg);
      else setFeedback({ type: 'error', text: msg });
    } finally {
      setActionBusy(false);
    }
  };

  const handleReassign = async () => {
    if (!selectedItem || !reassignCategoryId || reassignCategoryId === selectedItem.categoryId) {
      return;
    }
    setActionBusy(true);
    setFeedback(null);
    try {
      await apiRequest(`/verifications/${selectedItem.id}/reassign`, {
        method: 'PATCH',
        body: JSON.stringify({ new_category_id: reassignCategoryId }),
      });
      setFeedback({
        type: 'success',
        text: `"${selectedItem.title}" reassigned to the new category's designated verifier.`,
      });
      await Promise.all([loadQueue(), refreshNotifications()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to reassign category.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <RevealBlock direction="up" distance={14}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18191F] tracking-tight">
              Faculty Verification Queue
            </h1>
            <p className="text-sm text-[#4A5162] mt-1">
              Inspect documentary proof in an isolated viewer and verify external student claims
              before portfolio publication.
            </p>
          </div>

          <SlidingTabBar
            tabs={SCOPE_TABS}
            activeTab={scope}
            onChange={setScope}
            layoutId="queue-scope-tab"
            className="self-start sm:self-auto"
          />
        </div>
      </RevealBlock>

      <AnimatedBanner
        show={Boolean(feedback)}
        role={feedback?.type === 'error' ? 'alert' : 'status'}
        className={`p-3.5 rounded-[3px] border text-sm flex items-center gap-2 ${
          feedback?.type === 'error'
            ? 'border-[#B42318]/30 bg-[#FEF3F2] text-[#B42318]'
            : 'border-[#0F6E43]/30 bg-[#ECFDF3] text-[#0F6E43]'
        }`}
      >
        {feedback?.type === 'error' ? (
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>{feedback?.text}</span>
      </AnimatedBanner>

      {/* Split-Pane Review Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: QueueSidebar */}
        <RevealBlock delay={0.06} direction="right" distance={16} className="lg:col-span-4">
          <aside className="crest-box overflow-hidden">
            <div className="p-4 bg-[#F8F9FB] border-b border-[#E5E8EE] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-sans text-sm font-semibold text-[#18191F]">
                  Pending Review
                </h2>
                <span className="text-xs font-mono font-semibold text-[#B45309] tabular-nums">
                  <AnimatedCounter value={items.length} /> awaiting
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Filter queue by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-8 px-2 text-xs border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Sort verification queue"
                  value={sortOrder}
                  onChange={(e) =>
                    setSortOrder(e.target.value as 'oldest_first' | 'newest_first')
                  }
                  className="h-8 px-2 text-xs border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
                >
                  <option value="oldest_first">Oldest First (SLA)</option>
                  <option value="newest_first">Newest First</option>
                </select>
              </div>
            </div>

            <div className="divide-y divide-[#E5E8EE] max-h-[620px] overflow-y-auto">
              {loading ? (
                <div className="p-4 space-y-3">
                  <div className="h-16 rounded-[3px] crest-shimmer" />
                  <div className="h-16 rounded-[3px] crest-shimmer" />
                  <div className="h-16 rounded-[3px] crest-shimmer" />
                </div>
              ) : items.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
                  className="p-8 text-center space-y-2"
                >
                  <CheckCircle2 className="w-6 h-6 text-[#0F6E43] mx-auto" aria-hidden="true" />
                  <p className="text-sm font-medium text-[#18191F]">Queue Clear</p>
                  <p className="text-xs text-slate-500">
                    No pending external submissions require your review in this scope.
                  </p>
                </motion.div>
              ) : (
                items.map((item, idx) => {
                  const active = item.id === selectedId;
                  return (
                    <motion.button
                      key={item.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        duration: 0.32,
                        delay: Math.min(idx * 0.045, 0.25),
                        ease: EASE_OUT_EXPO,
                      }}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="relative w-full text-left p-4 transition-colors hover:bg-[#F8F9FB] cursor-pointer"
                    >
                      {active && (
                        <motion.span
                          layoutId="queue-selected-bg"
                          transition={SPRING_SNAPPY}
                          aria-hidden="true"
                          className="absolute inset-0 bg-[#EEF1FF] ring-1 ring-inset ring-[#2E3FD1]/25"
                        />
                      )}
                      <div className="relative z-10">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-[#2E3FD1] truncate">
                            {item.categoryName}
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {item.submittedAt.slice(0, 10)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-[#18191F] line-clamp-2">
                          {item.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          {item.studentName} · {item.studentGrade}-{item.studentSection}
                        </p>
                      </div>
                    </motion.button>
                  );
                })
              )}
            </div>
          </aside>
        </RevealBlock>

        {/* Right: SubmissionDetailPane */}
        <RevealBlock delay={0.1} direction="left" distance={16} className="lg:col-span-8">
          <section className="crest-box overflow-hidden">
            <TopAccentLine delay={0.14} />
            <div className="p-6">
              <AnimatePresence mode="wait">
                {!selectedItem ? (
                  <motion.div
                    key="empty-detail"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, transition: { duration: 0.1 } }}
                    className="py-16 text-center text-sm text-slate-500"
                  >
                    Select a pending submission from the queue sidebar to inspect documentary
                    evidence.
                  </motion.div>
                ) : (
                  <motion.div
                    key={selectedItem.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
                    transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                    className="space-y-6"
                  >
                    {/* Student & Claim Metadata */}
                    <div className="space-y-3 border-b border-[#E5E8EE] pb-5">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                        <span className="font-semibold text-[#2E3FD1]">
                          {selectedItem.categoryName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{ACHIEVEMENT_LEVEL_LABELS[selectedItem.achievementLevel]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {selectedItem.achievementDate}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Assigned to {selectedItem.assignedVerifierName}</span>
                      </div>

                      <h2 className="font-display text-2xl font-semibold text-[#18191F]">
                        {selectedItem.title}
                      </h2>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs">
                        <div>
                          <p className="text-slate-500">Student</p>
                          <p className="font-semibold text-[#18191F] mt-0.5">
                            {selectedItem.studentName}
                          </p>
                          <p className="font-mono text-slate-500">
                            {selectedItem.studentRollNumber} · {selectedItem.studentGrade}-
                            {selectedItem.studentSection}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">Award / Position</p>
                          <p className="font-semibold text-[#18191F] mt-0.5">
                            {selectedItem.awardPosition}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">Organizing Body</p>
                          <p className="font-semibold text-[#18191F] mt-0.5">
                            {selectedItem.organizingBody}
                          </p>
                        </div>
                      </div>

                      {selectedItem.description && (
                        <p className="text-sm text-[#4A5162] leading-relaxed pt-2">
                          {selectedItem.description}
                        </p>
                      )}
                    </div>

                    {/* Sandboxed Inline Evidence Viewer */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-sans text-sm font-semibold text-[#18191F]">
                          Documentary Evidence Viewer
                        </h3>
                        {evidence?.signedUrl && evidence.mimeType?.startsWith('image/') && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label="Zoom out evidence"
                              onClick={() => setZoomPct((z) => Math.max(50, z - 25))}
                              className="w-8 h-8 rounded-[3px] border border-[#CFD5E0] bg-white flex items-center justify-center text-[#18191F] hover:border-[#18191F] transition-colors cursor-pointer"
                            >
                              <ZoomOut className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-mono text-slate-600 w-12 text-center tabular-nums">
                              {zoomPct}%
                            </span>
                            <button
                              type="button"
                              aria-label="Zoom in evidence"
                              onClick={() => setZoomPct((z) => Math.min(200, z + 25))}
                              className="w-8 h-8 rounded-[3px] border border-[#CFD5E0] bg-white flex items-center justify-center text-[#18191F] hover:border-[#18191F] transition-colors cursor-pointer"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Fit evidence to width"
                              onClick={() => setZoomPct(100)}
                              className="w-8 h-8 rounded-[3px] border border-[#CFD5E0] bg-white flex items-center justify-center text-[#18191F] hover:border-[#18191F] transition-colors cursor-pointer"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="border border-[#D9DDE5] rounded-[3px] bg-[#F8F9FB] p-4 space-y-3">
                        {loadingEvidence ? (
                          <div className="h-32 rounded-[2px] crest-shimmer" />
                        ) : (
                          <>
                            {evidence?.signedUrl && evidence.mimeType === 'application/pdf' && (
                              <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ duration: 0.3 }}
                                className="border border-[#D9DDE5] bg-white rounded-[2px] overflow-hidden"
                              >
                                <iframe
                                  title="Uploaded Certificate PDF"
                                  src={evidence.signedUrl}
                                  sandbox="allow-same-origin"
                                  className="w-full h-96"
                                />
                              </motion.div>
                            )}

                            {evidence?.signedUrl && evidence.mimeType?.startsWith('image/') && (
                              <div className="border border-[#D9DDE5] bg-white rounded-[2px] overflow-auto max-h-96 p-3 flex justify-center">
                                <motion.img
                                  src={evidence.signedUrl}
                                  alt={`Submitted certificate for ${selectedItem.title}`}
                                  referrerPolicy="no-referrer"
                                  animate={{ width: `${zoomPct}%` }}
                                  transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                                  style={{ maxWidth: 'none' }}
                                  className="h-auto object-contain"
                                />
                              </div>
                            )}

                            {evidence?.externalUrl && (
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-white border border-[#D9DDE5] rounded-[3px] p-3.5 hover:border-[#2E3FD1]/50 transition-colors">
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <FileText
                                    className="w-4 h-4 text-[#2E3FD1] shrink-0 mt-0.5"
                                    aria-hidden="true"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[#18191F]">
                                      Official External Result Registry Link
                                    </p>
                                    <p className="text-xs font-mono text-slate-500 truncate mt-0.5">
                                      {evidence.externalUrl}
                                    </p>
                                  </div>
                                </div>
                                <a
                                  href={evidence.externalUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] border border-[#CFD5E0] text-xs font-medium text-[#2E3FD1] hover:border-[#2E3FD1] hover:bg-[#F5F7FF] whitespace-nowrap shrink-0 transition-colors"
                                >
                                  Inspect Official Link
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                </a>
                              </div>
                            )}

                            {!evidence?.signedUrl && !evidence?.externalUrl && (
                              <p className="text-xs text-[#B42318] inline-flex items-center gap-1.5">
                                <ShieldAlert className="w-4 h-4" />
                                No verifiable documentary proof attached.
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {/* Verification Action Bar */}
                    <div className="border-t border-[#E5E8EE] pt-5 space-y-4">
                      <div>
                        <label
                          htmlFor="approve-remarks"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Verification Notes (optional for approval)
                        </label>
                        <input
                          id="approve-remarks"
                          type="text"
                          value={approveRemarks}
                          onChange={(e) => setApproveRemarks(e.target.value)}
                          placeholder="e.g., Confirmed against official organizer award list."
                          className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-[3px] text-[#18191F]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <motion.button
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          type="button"
                          disabled={actionBusy}
                          onClick={() => submitDecision('APPROVE', approveRemarks)}
                          className="h-10 px-4 rounded-[3px] bg-[#0F6E43] hover:bg-[#0B5634] text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-60 transition-colors cursor-pointer shadow-xs"
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          Approve & Publish
                        </motion.button>

                        <motion.button
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          type="button"
                          disabled={actionBusy}
                          onClick={() => {
                            setModalAction('CLARIFY');
                            setModalRemarks('');
                            setModalError(null);
                          }}
                          className="h-10 px-4 rounded-[3px] border border-[#B45309] text-[#B45309] hover:bg-[#FFFBEB] text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <MessageSquareWarning className="w-4 h-4" aria-hidden="true" />
                          Request Clarification
                        </motion.button>

                        <motion.button
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          type="button"
                          disabled={actionBusy}
                          onClick={() => {
                            setModalAction('REJECT');
                            setModalRemarks('');
                            setModalError(null);
                          }}
                          className="h-10 px-4 rounded-[3px] border border-[#B42318] text-[#B42318] hover:bg-[#FEF3F2] text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          Reject
                        </motion.button>
                      </div>

                      {/* Secondary Governance Action: Reassign Category */}
                      <div className="pt-3 border-t border-[#E5E8EE] flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-slate-500">
                          Misclassified claim? Reassigning updates the routed department verifier.
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            aria-label="Reassign category"
                            value={reassignCategoryId}
                            onChange={(e) => setReassignCategoryId(e.target.value)}
                            className="h-9 px-2.5 text-xs border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={actionBusy || reassignCategoryId === selectedItem.categoryId}
                            onClick={handleReassign}
                            className="h-9 px-3 rounded-[3px] border border-[#CFD5E0] bg-white text-xs font-medium text-[#18191F] hover:border-[#18191F] inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                            Reassign Category
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>
        </RevealBlock>
      </div>

      {/* Mandatory Remarks Modal for Clarification / Rejection */}
      <AnimatedModal
        open={Boolean(modalAction && selectedItem)}
        onClose={() => setModalAction(null)}
        ariaLabel={
          modalAction === 'CLARIFY' ? 'Request Clarification' : 'Reject External Submission'
        }
        maxWidth="max-w-md"
      >
        {modalAction && selectedItem && (
          <div>
            <TopAccentLine
              color={modalAction === 'CLARIFY' ? 'bg-[#B45309]' : 'bg-[#B42318]'}
              delay={0.04}
            />
            <div className="px-6 py-4 bg-[#F8F9FB] border-b border-[#E5E8EE] flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#18191F]">
                  {modalAction === 'CLARIFY'
                    ? 'Request Student Clarification'
                    : 'Reject Achievement Claim'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{selectedItem.title}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModalAction(null)}
                className="p-1 text-slate-500 hover:text-[#18191F] rounded-[2px] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <AnimatedBanner
                show={Boolean(modalError)}
                role="alert"
                className="p-3 rounded-[3px] border border-[#B42318]/30 bg-[#FEF3F2] text-xs text-[#B42318]"
              >
                {modalError}
              </AnimatedBanner>

              <div>
                <label
                  htmlFor="decision-remarks"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {modalAction === 'CLARIFY'
                    ? 'Mandatory Clarification Instructions (min. 10 characters)'
                    : 'Mandatory Rejection Justification for Audit Log (min. 10 characters)'}
                </label>
                <textarea
                  id="decision-remarks"
                  rows={4}
                  value={modalRemarks}
                  onChange={(e) => setModalRemarks(e.target.value)}
                  placeholder={
                    modalAction === 'CLARIFY'
                      ? 'Specify the missing document, official link, or metadata correction needed...'
                      : 'State the formal institutional reason this submission cannot be verified...'
                  }
                  className="w-full p-3 text-sm border border-[#CFD5E0] rounded-[3px] text-[#18191F]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalAction(null)}
                  className="px-4 py-2 text-xs font-medium border border-[#CFD5E0] rounded-[3px] text-[#18191F] hover:bg-[#F8F9FB] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => submitDecision(modalAction, modalRemarks)}
                  className={`px-4 py-2 text-xs font-medium text-white rounded-[3px] disabled:opacity-60 transition-colors cursor-pointer ${
                    modalAction === 'CLARIFY'
                      ? 'bg-[#B45309] hover:bg-[#92400E]'
                      : 'bg-[#B42318] hover:bg-[#912018]'
                  }`}
                >
                  {actionBusy
                    ? 'Saving...'
                    : modalAction === 'CLARIFY'
                      ? 'Send Clarification Request'
                      : 'Confirm Rejection'}
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatedModal>
    </div>
  );
}
