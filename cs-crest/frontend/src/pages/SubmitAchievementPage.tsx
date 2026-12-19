import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Pencil,
  Send,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../services/apiClient.ts';
import {
  ACHIEVEMENT_LEVEL_LABELS,
  validateExternalSubmission,
} from '../domain/rules.ts';
import {
  AnimatedBanner,
  AnimatedModal,
  EASE_OUT_EXPO,
  RevealBlock,
  TopAccentLine,
} from '../components/motion/MotionPrimitives.tsx';
import type { AchievementLevel, ExternalSubmissionItem } from '../types/crest.ts';

const STATUS_STYLE: Record<
  ExternalSubmissionItem['status'],
  { label: string; color: string }
> = {
  PENDING_VERIFICATION: { label: 'Pending Verification', color: 'text-[#B45309]' },
  CLARIFICATION_REQUESTED: { label: 'Clarification Requested', color: 'text-[#B42318]' },
  VERIFIED: { label: 'Verified & Published', color: 'text-[#0F6E43]' },
  REJECTED: { label: 'Rejected', color: 'text-[#B42318]' },
};

export function SubmitAchievementPage() {
  const { categories, refreshNotifications } = useAuth();

  const [submissions, setSubmissions] = useState<ExternalSubmissionItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  // New Submission Form state
  const [title, setTitle] = useState('');
  const [organizingBody, setOrganizingBody] = useState('');
  const [achievementDate, setAchievementDate] = useState('2026-11-28');
  const [achievementLevel, setAchievementLevel] = useState<AchievementLevel>('NATIONAL');
  const [awardPosition, setAwardPosition] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Resubmit Clarification Modal
  const [editingItem, setEditingItem] = useState<ExternalSubmissionItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAward, setEditAward] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editFile, setEditFile] = useState<File | null>(null);
  const [resubmitting, setResubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const loadSubmissions = useCallback(async () => {
    setLoadingList(true);
    try {
      const data = await apiRequest<{ items: ExternalSubmissionItem[] }>(
        '/achievements/my-submissions'
      );
      setSubmissions(data.items);
    } catch (err) {
      console.error('Failed to load submissions:', err);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  const selectedCategory = categories.find((c) => c.id === categoryId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const check = validateExternalSubmission({
      title,
      organizingBody,
      achievementDate,
      achievementLevel,
      awardPosition,
      categoryId,
      hasEvidenceFile: Boolean(evidenceFile),
      evidenceExternalUrl: evidenceUrl,
    });
    if (!check.valid) {
      setFormError(check.errors[0]);
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('organizing_body', organizingBody.trim());
      formData.append('achievement_date', achievementDate);
      formData.append('achievement_level', achievementLevel);
      formData.append('award_position', awardPosition.trim());
      formData.append('category_id', categoryId);
      if (description.trim()) formData.append('description', description.trim());
      if (evidenceUrl.trim()) formData.append('evidence_external_url', evidenceUrl.trim());
      if (evidenceFile) formData.append('evidence_file', evidenceFile);

      const res = await apiRequest<{
        id: string;
        status: string;
        assignedVerifier: string;
        departmentLabel: string;
      }>('/achievements/external', {
        method: 'POST',
        body: formData,
      });

      setSuccessMessage(
        `Submitted and deterministically routed to ${res.assignedVerifier} (${res.departmentLabel}). This claim will appear on your published portfolio once verified.`
      );
      setTitle('');
      setOrganizingBody('');
      setAwardPosition('');
      setDescription('');
      setEvidenceUrl('');
      setEvidenceFile(null);
      await Promise.all([loadSubmissions(), refreshNotifications()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit achievement.');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (item: ExternalSubmissionItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditAward(item.awardPosition);
    setEditDescription(item.description || '');
    setEditUrl(item.evidenceExternalUrl || '');
    setEditFile(null);
    setEditError(null);
  };

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setEditError(null);
    setResubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', editTitle.trim());
      fd.append('award_position', editAward.trim());
      fd.append('description', editDescription.trim());
      fd.append('evidence_external_url', editUrl.trim());
      if (editFile) fd.append('evidence_file', editFile);

      await apiRequest(`/achievements/external/${editingItem.id}`, {
        method: 'PUT',
        body: fd,
      });
      setEditingItem(null);
      await Promise.all([loadSubmissions(), refreshNotifications()]);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to resubmit claim.');
    } finally {
      setResubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <RevealBlock distance={14}>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18191F] tracking-tight">
          Submit External Achievement
        </h1>
        <p className="text-sm text-[#4A5162] mt-1 max-w-2xl">
          Submit independent competitions, publications, or fellowships with documentary proof.
          Claims route automatically to the designated faculty department verifier.
        </p>
      </RevealBlock>

      {/* Submission Form */}
      <RevealBlock delay={0.07} distance={18}>
        <section className="crest-box overflow-hidden">
          <TopAccentLine delay={0.14} />
          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6" noValidate>
            <AnimatedBanner
              show={Boolean(formError)}
              role="alert"
              className="p-3.5 rounded-xl border border-[#B42318]/30 bg-[#FEF3F2] text-sm text-[#B42318] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </AnimatedBanner>

            <AnimatedBanner
              show={Boolean(successMessage)}
              role="status"
              className="p-3.5 rounded-xl border border-[#0F6E43]/30 bg-[#ECFDF3] text-sm text-[#0F6E43] flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{successMessage}</span>
            </AnimatedBanner>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="md:col-span-2">
                <label htmlFor="ext-title" className="block text-sm font-medium text-[#18191F] mb-1.5">
                  Achievement Title <span className="text-[#B42318]">*</span>
                </label>
                <input
                  id="ext-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., International Quantum Computing Challenge"
                  className="w-full h-10 px-3.5 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                />
              </div>

              <div>
                <label htmlFor="ext-org" className="block text-sm font-medium text-[#18191F] mb-1.5">
                  Organizing Body <span className="text-[#B42318]">*</span>
                </label>
                <input
                  id="ext-org"
                  type="text"
                  required
                  value={organizingBody}
                  onChange={(e) => setOrganizingBody(e.target.value)}
                  placeholder="e.g., IEEE Student Computer Society"
                  className="w-full h-10 px-3.5 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                />
              </div>

              <div>
                <label htmlFor="ext-award" className="block text-sm font-medium text-[#18191F] mb-1.5">
                  Award or Position Earned <span className="text-[#B42318]">*</span>
                </label>
                <input
                  id="ext-award"
                  type="text"
                  required
                  value={awardPosition}
                  onChange={(e) => setAwardPosition(e.target.value)}
                  placeholder="e.g., Gold Medal — First Place Overall"
                  className="w-full h-10 px-3.5 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                />
              </div>

              <div>
                <label htmlFor="ext-cat" className="block text-sm font-medium text-[#18191F] mb-1.5">
                  Achievement Category <span className="text-[#B42318]">*</span>
                </label>
                <select
                  id="ext-cat"
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full h-10 px-3.5 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                >
                  <option value="">Select achievement category...</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                <AnimatePresence mode="wait">
                  {selectedCategory?.primaryVerifier && (
                    <motion.p
                      key={selectedCategory.id}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                      className="mt-1.5 text-xs text-slate-500"
                    >
                      Routes automatically to{' '}
                      <span className="font-semibold text-[#2E3FD1]">
                        {selectedCategory.primaryVerifier.fullName}
                      </span>{' '}
                      ({selectedCategory.primaryVerifier.departmentLabel})
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ext-level" className="block text-sm font-medium text-[#18191F] mb-1.5">
                    Level <span className="text-[#B42318]">*</span>
                  </label>
                  <select
                    id="ext-level"
                    value={achievementLevel}
                    onChange={(e) => setAchievementLevel(e.target.value as AchievementLevel)}
                    className="w-full h-10 px-3.5 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                  >
                    {(Object.keys(ACHIEVEMENT_LEVEL_LABELS) as AchievementLevel[]).map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {ACHIEVEMENT_LEVEL_LABELS[lvl]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ext-date" className="block text-sm font-medium text-[#18191F] mb-1.5">
                    Achievement Date <span className="text-[#B42318]">*</span>
                  </label>
                  <input
                    id="ext-date"
                    type="date"
                    required
                    value={achievementDate}
                    onChange={(e) => setAchievementDate(e.target.value)}
                    className="w-full h-10 px-3.5 text-sm font-mono border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="ext-desc" className="block text-sm font-medium text-[#18191F] mb-1.5">
                  Summary & Academic Context
                </label>
                <textarea
                  id="ext-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Briefly describe your contribution, research topic, or competition scope..."
                  className="w-full p-3.5 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                />
              </div>
            </div>

            {/* Optional Documentary Evidence Section */}
            <div className="pt-5 border-t border-[#E5E8EE] space-y-4">
              <div>
                <h2 className="font-sans text-sm font-semibold text-[#18191F]">
                  Documentary Evidence <span className="font-normal text-slate-400">(Optional)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Attach a certificate file or official results link to speed up faculty review.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="ext-file" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Upload Certificate File (PDF / JPG / PNG, optional)
                  </label>
                  <label
                    htmlFor="ext-file"
                    className="group flex items-center justify-between gap-3 px-4 h-11 border border-dashed border-[#C7D0E4] rounded-xl bg-[#F8FAFF] hover:border-[#2E3FD1] hover:bg-[#F1F5FF] cursor-pointer text-sm text-[#18191F] transition-all duration-200"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <FileUp
                        className="w-4 h-4 text-[#2E3FD1] shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {evidenceFile ? evidenceFile.name : 'Choose PDF, JPG, or PNG file'}
                      </span>
                    </span>
                    {evidenceFile && (
                      <span className="text-xs font-mono text-slate-500 shrink-0">
                        {(evidenceFile.size / 1024).toFixed(0)} KB
                      </span>
                    )}
                  </label>
                  <input
                    id="ext-file"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </div>

                <div>
                  <label htmlFor="ext-url" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Official Result or Verification URL{' '}
                    <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    id="ext-url"
                    type="url"
                    value={evidenceUrl}
                    onChange={(e) => setEvidenceUrl(e.target.value)}
                    placeholder="https://organizer.org/results/2026"
                    className="w-full h-11 px-3.5 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                disabled={submitting}
                className="h-10 px-5 crest-btn-primary text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                {submitting ? 'Submitting for Verification...' : 'Submit for Faculty Verification'}
              </motion.button>
            </div>
          </form>
        </section>
      </RevealBlock>

      {/* My Submissions Status Table */}
      <RevealBlock delay={0.14} distance={18}>
        <section className="crest-box overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5E8EE] flex items-center justify-between bg-[#F8F9FB]">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#18191F]">
                My External Submissions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Track faculty review status and respond to clarification requests.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-600 tabular-nums">
              {submissions.length} total
            </span>
          </div>

          {loadingList ? (
            <div className="p-6 space-y-2.5">
              <div className="h-10 crest-shimmer rounded-lg" />
              <div className="h-10 crest-shimmer rounded-lg" />
            </div>
          ) : submissions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              You have not submitted any external achievement claims yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E8EE] bg-[#F8F9FB] text-xs font-semibold text-slate-600">
                    <th className="py-3 px-6">Achievement</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Assigned Verifier</th>
                    <th className="py-3 px-4">Submitted</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E8EE] text-sm">
                  {submissions.map((item, idx) => {
                    const st = STATUS_STYLE[item.status];
                    return (
                      <motion.tr
                        key={item.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.3,
                          delay: Math.min(idx * 0.045, 0.3),
                          ease: EASE_OUT_EXPO,
                        }}
                        className="hover:bg-[#F5F7FF]/60 align-top transition-colors"
                      >
                        <td className="py-3.5 px-6">
                          <p className="font-medium text-[#18191F]">{item.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {item.awardPosition} · {item.organizingBody}
                          </p>
                          {item.verifierRemarks && (
                            <p className="text-xs text-[#B42318] mt-1.5">
                              Remarks: {item.verifierRemarks}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-[#2E3FD1] whitespace-nowrap">
                          {item.categoryName}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {item.assignedVerifierName}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
                          {item.submittedAt.slice(0, 10)}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                          <span className={st.color}>{st.label}</span>
                        </td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          {item.status === 'CLARIFICATION_REQUESTED' ? (
                            <motion.button
                              type="button"
                              whileHover={{ y: -1 }}
                              whileTap={{ scale: 0.97 }}
                              onClick={() => openEditModal(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2E3FD1] text-xs font-medium text-[#2E3FD1] hover:bg-[#2E3FD1] hover:text-white transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                              Edit & Resubmit
                            </motion.button>
                          ) : item.evidenceExternalUrl ? (
                            <a
                              href={item.evidenceExternalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#2E3FD1] hover:underline"
                            >
                              Source
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          ) : item.evidenceFileKey ? (
                            <span className="text-xs text-slate-400">File attached</span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </RevealBlock>

      {/* Edit & Resubmit Clarification Modal */}
      <AnimatedModal
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        ariaLabel="Edit and Resubmit Achievement"
        maxWidth="max-w-lg"
      >
        {editingItem && (
          <>
            <TopAccentLine delay={0.05} />
            <div className="px-6 py-4 bg-[#F8F9FB] border-b border-[#E5E8EE] flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#18191F]">
                  Edit & Resubmit Claim
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Routes back directly to {editingItem.assignedVerifierName}.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditingItem(null)}
                className="p-1.5 text-slate-500 hover:text-[#18191F] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {editingItem.verifierRemarks && (
                <div className="p-3 rounded-xl border border-[#B45309]/30 bg-[#FFFBEB] text-xs text-[#18191F]">
                  <span className="font-semibold text-[#B45309]">Faculty Clarification Request: </span>
                  {editingItem.verifierRemarks}
                </div>
              )}

              <AnimatedBanner
                show={Boolean(editError)}
                role="alert"
                className="p-3 rounded-xl border border-[#B42318]/30 bg-[#FEF3F2] text-xs text-[#B42318]"
              >
                {editError}
              </AnimatedBanner>

              <form onSubmit={handleResubmit} className="space-y-4">
                <div>
                  <label htmlFor="resub-title" className="block text-xs font-medium text-slate-700 mb-1">
                    Achievement Title
                  </label>
                  <input
                    id="resub-title"
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                  />
                </div>

                <div>
                  <label htmlFor="resub-award" className="block text-xs font-medium text-slate-700 mb-1">
                    Award / Position
                  </label>
                  <input
                    id="resub-award"
                    type="text"
                    required
                    value={editAward}
                    onChange={(e) => setEditAward(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                  />
                </div>

                <div>
                  <label htmlFor="resub-url" className="block text-xs font-medium text-slate-700 mb-1">
                    Updated Official Verification URL{' '}
                    <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    id="resub-url"
                    type="url"
                    value={editUrl}
                    onChange={(e) => setEditUrl(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                  />
                </div>

                <div>
                  <label htmlFor="resub-file" className="block text-xs font-medium text-slate-700 mb-1">
                    Attach Additional Certificate (Optional PDF/JPG/PNG)
                  </label>
                  <input
                    id="resub-file"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setEditFile(e.target.files?.[0] ?? null)}
                    className="w-full text-xs text-slate-600"
                  />
                </div>

                <div>
                  <label htmlFor="resub-desc" className="block text-xs font-medium text-slate-700 mb-1">
                    Additional Details
                  </label>
                  <textarea
                    id="resub-desc"
                    rows={2}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full p-2.5 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="px-4 py-2 text-xs font-medium border border-[#CFD5E0] rounded-xl text-[#18191F] hover:bg-[#F8F9FB] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resubmitting}
                    className="px-4 py-2 text-xs font-medium crest-btn-primary disabled:opacity-60 cursor-pointer"
                  >
                    {resubmitting ? 'Resubmitting...' : 'Resubmit for Review'}
                  </button>
                </div>
              </form>
            </div>
          </>
        )}
      </AnimatedModal>
    </div>
  );
}
