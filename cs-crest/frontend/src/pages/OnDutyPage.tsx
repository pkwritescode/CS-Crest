import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../services/apiClient.ts';
import {
  ACHIEVEMENT_LEVEL_LABELS,
  OD_EVENT_TYPE_LABELS,
  parseBulkRosterInput,
} from '../domain/rules.ts';
import type {
  AchievementLevel,
  DirectoryStudentItem,
  OdEventType,
  OdRequestItem,
} from '../types/crest.ts';
import {
  AnimatedBanner,
  AnimatedModal,
  EASE_OUT_EXPO,
  InteractiveBox,
  RevealBlock,
  SlidingTabBar,
  StaggerContainer,
  StaggerItem,
  TopAccentLine,
} from '../components/motion/MotionPrimitives.tsx';

type OdTab = 'post_event' | 'active' | 'rejected' | 'my_submissions' | 'all';

const OD_STATUS_TEXT: Record<OdRequestItem['status'], { label: string; color: string }> = {
  PENDING_EVENT: { label: 'Staged — Upcoming Event', color: 'text-[#4A5162]' },
  AWAITING_CONFIRMATION: { label: 'Awaiting Post-Event Confirmation', color: 'text-[#B45309]' },
  CONFIRMED: { label: 'Confirmed & Published', color: 'text-[#0F6E43]' },
  CANCELLED: { label: 'Rejected / Cancelled', color: 'text-[#B42318]' },
};

const PRINCIPAL_APPROVAL_BADGE: Record<
  OdRequestItem['principalApprovalStatus'],
  { label: string; className: string }
> = {
  PENDING: {
    label: 'Awaiting Principal Approval',
    className: 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]',
  },
  APPROVED: {
    label: 'Principal Approved',
    className: 'bg-[#ECFDF3] text-[#067647] border-[#ABEFC6]',
  },
  CHANGES_REQUESTED: {
    label: 'Changes Suggested',
    className: 'bg-[#FFF6ED] text-[#C4320A] border-[#FDDCAB]',
  },
  REJECTED: {
    label: 'Principal Rejected',
    className: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
  },
};

const OD_TABS: Array<{ id: OdTab; label: string }> = [
  { id: 'post_event', label: 'Post-Event Confirmations' },
  { id: 'active', label: 'Active OD Requests' },
  { id: 'rejected', label: 'Returned / Rejected' },
  { id: 'my_submissions', label: 'My Submissions' },
  { id: 'all', label: 'All OD Records' },
];

function getDaysUntilExpiry(iso: string | null): number | null {
  if (!iso) return null;
  const diffMs = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
}

const ROSTER_MODE_TABS: Array<{ id: 'table' | 'csv'; label: string }> = [
  { id: 'table', label: 'Directory Picker' },
  { id: 'csv', label: 'CSV / Roll No Paste' },
];

export function OnDutyPage() {
  const { user, categories, refreshNotifications } = useAuth();
  const [activeTab, setActiveTab] = useState<OdTab>('all');
  const [search, setSearch] = useState('');
  const [ods, setOds] = useState<OdRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageBanner, setPageBanner] = useState<string | null>(null);
  const [deletingOdId, setDeletingOdId] = useState<string | null>(null);

  // Per-OD confirmation draft state
  const [checkedByOd, setCheckedByOd] = useState<Record<string, Set<string>>>({});
  const [outcomeByOd, setOutcomeByOd] = useState<Record<string, string>>({});
  const [levelByOd, setLevelByOd] = useState<Record<string, AchievementLevel>>({});
  const [indivOutcomeByOd, setIndivOutcomeByOd] = useState<
    Record<string, Record<string, string>>
  >({});
  const [confirmingOdId, setConfirmingOdId] = useState<string | null>(null);

  // Create OD Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [students, setStudents] = useState<DirectoryStudentItem[]>([]);
  const [rosterMode, setRosterMode] = useState<'table' | 'csv'>('table');
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterGrade, setRosterGrade] = useState('');
  const [csvText, setCsvText] = useState('');
  const [unmatchedCsv, setUnmatchedCsv] = useState<string[]>([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());

  const [eventTitle, setEventTitle] = useState('');
  const [eventType, setEventType] = useState<OdEventType>('COMPETITION');
  const [categoryId, setCategoryId] = useState('');
  const [startDate, setStartDate] = useState('2026-12-18');
  const [endDate, setEndDate] = useState('2026-12-19');
  const [venue, setVenue] = useState('');
  const [organizingBody, setOrganizingBody] = useState('');
  const [escortingTeachers, setEscortingTeachers] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editingOdId, setEditingOdId] = useState<string | null>(null);
  const [editingOdCode, setEditingOdCode] = useState<string | null>(null);

  useEffect(() => {
    if (!categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  const loadOds = useCallback(
    async (opts?: { silent?: boolean }) => {
      const silent = Boolean(opts?.silent);
      if (!silent) {
        setLoading(true);
        setPageError(null);
      }
      try {
        const qs = new URLSearchParams();
        if (activeTab !== 'all') qs.set('tab', activeTab);
        if (search.trim()) qs.set('search', search.trim());
        const data = await apiRequest<{ items: OdRequestItem[] }>(
          `/od-requests?${qs.toString()}`
        );
        setOds(data.items);

        // Initialize attendance checklists for AWAITING_CONFIRMATION ODs
        setCheckedByOd((prev) => {
          const next = { ...prev };
          for (const od of data.items) {
            if (!next[od.id]) {
              next[od.id] = new Set(od.roster.map((m) => m.studentId));
            }
          }
          return next;
        });
      } catch (err) {
        if (!silent) {
          setPageError(err instanceof Error ? err.message : 'Unable to load On-Duty records.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [activeTab, search]
  );

  useEffect(() => {
    loadOds();
  }, [loadOds]);

  // Keep OD statuses live when the Principal acts from email in another tab
  useEffect(() => {
    const refreshLive = () => {
      if (document.visibilityState === 'visible') {
        void loadOds({ silent: true });
        void refreshNotifications();
      }
    };
    const interval = window.setInterval(refreshLive, 10_000);
    window.addEventListener('focus', refreshLive);
    document.addEventListener('visibilitychange', refreshLive);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshLive);
      document.removeEventListener('visibilitychange', refreshLive);
    };
  }, [loadOds, refreshNotifications]);

  const openCreateModal = async () => {
    setEditingOdId(null);
    setEditingOdCode(null);
    setEventTitle('');
    setVenue('');
    setOrganizingBody('');
    setEscortingTeachers('');
    setSelectedStudentIds(new Set());
    setCsvText('');
    setCreateOpen(true);
    setCreateError(null);
    setUnmatchedCsv([]);
    if (students.length === 0) {
      try {
        const data = await apiRequest<{ items: DirectoryStudentItem[] }>(
          '/directory/students'
        );
        setStudents(data.items);
      } catch (err) {
        console.error('Failed to load students for roster:', err);
      }
    }
  };

  const openReapplyModal = async (od: OdRequestItem) => {
    setEditingOdId(od.id);
    setEditingOdCode(od.odCode);
    setEventTitle(od.eventTitle);
    setEventType(od.eventType);
    setCategoryId(od.categoryId);
    setStartDate(od.startDate);
    setEndDate(od.endDate);
    setVenue(od.venue);
    setOrganizingBody(od.organizingBody);
    setEscortingTeachers(od.escortingTeachers || '');
    setSelectedStudentIds(new Set(od.roster.map((m) => m.studentId)));
    setRosterMode('table');
    setCsvText('');
    setUnmatchedCsv([]);
    setCreateError(null);
    setCreateOpen(true);
    if (students.length === 0) {
      try {
        const data = await apiRequest<{ items: DirectoryStudentItem[] }>(
          '/directory/students'
        );
        setStudents(data.items);
      } catch (err) {
        console.error('Failed to load students for roster:', err);
      }
    }
  };

  const toggleStudentInNewOd = (id: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyCsvPaste = () => {
    const parsed = parseBulkRosterInput(csvText, students);
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      for (const id of parsed.matchedIds) next.add(id);
      return next;
    });
    setUnmatchedCsv(parsed.unmatchedTokens);
  };

  const handleCreateOd = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (selectedStudentIds.size === 0) {
      setCreateError('Please select at least one student for the On-Duty roster.');
      return;
    }

    setCreating(true);
    try {
      const isReapply = Boolean(editingOdId);
      const endpoint = isReapply ? `/od-requests/${editingOdId}/reapply` : '/od-requests';
      const created = await apiRequest<{
        odCode: string;
        status: string;
        stagedCount: number;
        emailNotification?: { sent: boolean; recipient: string; reason?: string };
      }>(endpoint, {
        method: isReapply ? 'PATCH' : 'POST',
        body: JSON.stringify({
          event_title: eventTitle.trim(),
          event_type: eventType,
          category_id: categoryId,
          start_date: startDate,
          end_date: endDate,
          venue: venue.trim(),
          organizing_body: organizingBody.trim(),
          escorting_teachers: escortingTeachers.trim() || undefined,
          student_ids: Array.from(selectedStudentIds),
        }),
      });

      setCreateOpen(false);
      setEditingOdId(null);
      setEditingOdCode(null);
      setEventTitle('');
      setVenue('');
      setOrganizingBody('');
      setEscortingTeachers('');
      setSelectedStudentIds(new Set());
      setCsvText('');
      const emailStatus = created.emailNotification?.sent
        ? ` Approval email sent to ${created.emailNotification.recipient}.`
        : created.emailNotification?.recipient
          ? ` Approval email could not be sent to ${created.emailNotification.recipient} (${created.emailNotification.reason || 'SMTP error'}).`
          : '';
      setPageBanner(
        isReapply
          ? `Updated & re-applied ${created.odCode} for Principal review.${emailStatus}`
          : `Created ${created.odCode} with ${created.stagedCount} staged student(s).${emailStatus}`
      );
      setActiveTab(created.status === 'AWAITING_CONFIRMATION' ? 'post_event' : 'active');
      await loadOds();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to save OD request.');
    } finally {
      setCreating(false);
    }
  };

  const toggleAttendee = (odId: string, studentId: string) => {
    setCheckedByOd((prev) => {
      const current = new Set(prev[odId] ?? []);
      if (current.has(studentId)) current.delete(studentId);
      else current.add(studentId);
      return { ...prev, [odId]: current };
    });
  };

  const handleConfirmOd = async (od: OdRequestItem) => {
    const outcome = (outcomeByOd[od.id] || '').trim();
    if (outcome.length < 3) {
      setPageError(`Please enter a post-competition outcome summary for ${od.odCode}.`);
      return;
    }

    setPageError(null);
    setPageBanner(null);
    setConfirmingOdId(od.id);
    try {
      const confirmedIds = Array.from(checkedByOd[od.id] ?? []);
      const res = await apiRequest<{ publishedCount: number }>(
        `/od-requests/${od.id}/confirm`,
        {
          method: 'POST',
          body: JSON.stringify({
            confirmed_student_ids: confirmedIds,
            post_event_outcome: outcome,
            achievement_level: levelByOd[od.id] || 'INTER_SCHOOL',
            individual_outcomes: indivOutcomeByOd[od.id] || {},
          }),
        }
      );

      setPageBanner(
        `${od.odCode} confirmed atomically: published verified School OD records to ${res.publishedCount} student portfolio(s) and notified participants.`
      );
      await Promise.all([loadOds(), refreshNotifications()]);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to confirm OD participation.');
    } finally {
      setConfirmingOdId(null);
    }
  };

  const handleDeleteOd = async (od: OdRequestItem) => {
    const isConfirmed = od.status === 'CONFIRMED';
    const message = isConfirmed
      ? `Delete ${od.odCode} (${od.eventTitle})? This will also remove any published portfolio entries linked to it.`
      : `Delete ${od.odCode} (${od.eventTitle}) permanently?`;
    if (!window.confirm(message)) return;

    setPageError(null);
    setPageBanner(null);
    setDeletingOdId(od.id);
    try {
      const qs = isConfirmed ? '?include_entries=true' : '';
      const res = await apiRequest<{ odCode: string; removedPortfolioEntries: number }>(
        `/od-requests/${od.id}${qs}`,
        { method: 'DELETE' }
      );
      setPageBanner(
        res.removedPortfolioEntries > 0
          ? `Deleted ${res.odCode} and removed ${res.removedPortfolioEntries} linked portfolio entry(ies).`
          : `Deleted ${res.odCode}.`
      );
      await loadOds();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to delete OD request.');
    } finally {
      setDeletingOdId(null);
    }
  };

  const filteredModalStudents = students.filter((s) => {
    if (rosterGrade && s.grade !== rosterGrade) return false;
    if (
      rosterSearch.trim() &&
      !s.fullName.toLowerCase().includes(rosterSearch.toLowerCase()) &&
      !s.rollNumber.toLowerCase().includes(rosterSearch.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const uniqueGrades = Array.from(new Set(students.map((s) => s.grade))).sort();

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <RevealBlock direction="up" distance={14}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18191F] tracking-tight">
              On-Duty (OD) Lifecycle
            </h1>
            <p className="text-sm text-[#4A5162] mt-1">
              Stage school-authorized delegations with overlap protection and confirm attendance
              post-event to publish verified portfolio entries.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="crest-btn-primary h-10 px-4 rounded-xl text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Create On-Duty (OD) Request
          </button>
        </div>
      </RevealBlock>

      {/* Sub-tabs & Search */}
      <RevealBlock delay={0.05} direction="up" distance={12}>
        <div className="crest-box p-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <SlidingTabBar
            tabs={OD_TABS}
            activeTab={activeTab}
            onChange={(tab) => setActiveTab(tab)}
            layoutId="od-active-tab"
          />

          <div className="relative w-full lg:w-72">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search On-Duty requests"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search OD code, event, venue..."
              className="w-full h-9 pl-9 pr-3 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
            />
          </div>
        </div>
      </RevealBlock>

      <AnimatedBanner
        show={Boolean(pageError)}
        role="alert"
        className="p-3.5 rounded-xl border border-[#B42318]/30 bg-[#FEF3F2] text-sm text-[#B42318]"
      >
        {pageError}
      </AnimatedBanner>

      <AnimatedBanner
        show={Boolean(pageBanner)}
        role="status"
        className="p-3.5 rounded-xl border border-[#0F6E43]/30 bg-[#ECFDF3] text-sm text-[#0F6E43] flex items-center gap-2"
      >
        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{pageBanner}</span>
      </AnimatedBanner>

      {/* OD List with smooth tab transitions */}
      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div
            key="od-loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.16 }}
            className="space-y-4"
          >
            <div className="h-44 crest-box crest-shimmer" />
            <div className="h-44 crest-box crest-shimmer" />
          </motion.div>
        ) : ods.length === 0 ? (
          <motion.div
            key={`od-empty-${activeTab}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className="crest-box p-10 text-center space-y-2"
          >
            <p className="text-sm font-semibold text-[#18191F]">
              No On-Duty records in this view.
            </p>
            <p className="text-sm text-[#4A5162]">
              Create a new school-authorized OD delegation or switch sub-tabs to inspect other
              stages.
            </p>
          </motion.div>
        ) : (
          <motion.div
            key={`od-list-${activeTab}-${search}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
          >
            <StaggerContainer className="space-y-5" staggerDelay={0.06}>
              {ods.map((od) => {
                const st = OD_STATUS_TEXT[od.status];
                const principalStatus = od.principalApprovalStatus || 'PENDING';
                const principalBadge = PRINCIPAL_APPROVAL_BADGE[principalStatus];
                const isPrincipalApproved = principalStatus === 'APPROVED';
                const isReturnedOrRejected =
                  principalStatus === 'REJECTED' || principalStatus === 'CHANGES_REQUESTED';
                const daysLeft = getDaysUntilExpiry(od.principalExpiresAt);
                const isActionable =
                  od.status === 'AWAITING_CONFIRMATION' && !isReturnedOrRejected;
                const checkedSet = checkedByOd[od.id] ?? new Set(od.roster.map((m) => m.studentId));
                const accentColor =
                  principalStatus === 'REJECTED' || od.status === 'CANCELLED'
                    ? 'bg-[#B42318]'
                    : principalStatus === 'CHANGES_REQUESTED'
                      ? 'bg-[#D97706]'
                      : principalStatus === 'APPROVED'
                        ? 'bg-[#0F6E43]'
                        : od.slaEscalated
                          ? 'bg-[#B42318]'
                          : 'bg-[#2E3FD1]';

                return (
                  <StaggerItem key={od.id}>
                    <InteractiveBox hoverLift={false} showAccentSweep={!isActionable && principalStatus === 'PENDING'}>
                      {(isActionable || principalStatus !== 'PENDING') && (
                        <TopAccentLine color={accentColor} delay={0.06} />
                      )}
                      <article className="p-6 space-y-5">
                        {/* Header Metadata */}
                        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                              <span className="font-mono font-semibold text-[#2E3FD1] tabular-nums">
                                {od.odCode}
                              </span>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-slate-600 font-medium">{od.categoryName}</span>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-slate-600">
                                {OD_EVENT_TYPE_LABELS[od.eventType] ?? od.eventType}
                              </span>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className={`font-semibold ${st.color}`}>{st.label}</span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${principalBadge.className}`}
                              >
                                {principalBadge.label}
                              </span>
                            </div>

                            <h2 className="font-display text-xl font-semibold text-[#18191F]">
                              {od.eventTitle}
                            </h2>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                                <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                {od.startDate} to {od.endDate}
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                {od.venue} ({od.organizingBody})
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                Coordinator: {od.coordinatorName}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            {od.slaEscalated && od.status === 'AWAITING_CONFIRMATION' && (
                              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B42318]">
                                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                                Overdue &gt; 48h SLA
                              </div>
                            )}
                            {(user?.role === 'ADMIN' || user?.id === od.coordinatorId) && (
                              <button
                                type="button"
                                disabled={deletingOdId === od.id}
                                onClick={() => handleDeleteOd(od)}
                                aria-label={`Delete ${od.odCode}`}
                                title={`Delete ${od.odCode}`}
                                className="h-8 px-2.5 rounded-lg border border-[#E5E8EE] bg-white hover:border-[#FECDCA] hover:bg-[#FEF3F2] hover:text-[#B42318] text-slate-500 text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                {deletingOdId === od.id ? 'Deleting...' : 'Delete'}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Roster Attendance Checklist (Interactive when AWAITING_CONFIRMATION) */}
                        <div className="border-t border-[#E5E8EE] pt-4">
                          <div className="flex items-center justify-between mb-3">
                            <h3 className="font-sans text-xs font-semibold text-[#18191F]">
                              {isActionable
                                ? `Confirm Student Attendance (${checkedSet.size} of ${od.roster.length} attending — uncheck absentees)`
                                : `Delegation Roster (${od.roster.length} students)`}
                            </h3>
                          </div>

                          <div className="divide-y divide-[#E5E8EE] border border-[#D9DDE5] rounded-xl overflow-hidden">
                            {od.roster.map((member) => {
                              const isChecked = checkedSet.has(member.studentId);
                              return (
                                <div
                                  key={member.id}
                                  className={`px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm transition-colors duration-200 ${
                                    isActionable && !isChecked
                                      ? 'bg-[#FEF3F2]/40'
                                      : 'bg-white hover:bg-[#F8F9FB]'
                                  }`}
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    {isActionable && (
                                      <input
                                        id={`att-${od.id}-${member.studentId}`}
                                        type="checkbox"
                                        disabled={!isPrincipalApproved}
                                        checked={isChecked}
                                        onChange={() => toggleAttendee(od.id, member.studentId)}
                                        className="w-4 h-4 rounded-md border-[#CFD5E0] accent-[#2E3FD1] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                      />
                                    )}
                                    <label
                                      htmlFor={
                                        isActionable ? `att-${od.id}-${member.studentId}` : undefined
                                      }
                                      className={`min-w-0 ${isActionable ? 'cursor-pointer' : ''}`}
                                    >
                                      <span
                                        className={`font-medium transition-colors ${
                                          isActionable && !isChecked
                                            ? 'text-slate-400 line-through'
                                            : 'text-[#18191F]'
                                        }`}
                                      >
                                        {member.fullName}
                                      </span>
                                      <span className="ml-2 text-xs font-mono text-slate-500 tabular-nums">
                                        {member.rollNumber} · {member.grade}-{member.section}
                                      </span>
                                    </label>
                                  </div>

                                  {isActionable ? (
                                    <AnimatePresence mode="wait" initial={false}>
                                      {isChecked ? (
                                        <motion.input
                                          key="present-input"
                                          initial={{ opacity: 0, x: 8 }}
                                          animate={{ opacity: 1, x: 0 }}
                                          exit={{ opacity: 0, x: -8 }}
                                          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                                          type="text"
                                          disabled={!isPrincipalApproved}
                                          aria-label={`Individual award or distinction for ${member.fullName}`}
                                          value={indivOutcomeByOd[od.id]?.[member.studentId] || ''}
                                          onChange={(e) =>
                                            setIndivOutcomeByOd((prev) => ({
                                              ...prev,
                                              [od.id]: {
                                                ...(prev[od.id] || {}),
                                                [member.studentId]: e.target.value,
                                              },
                                            }))
                                          }
                                          placeholder="Optional individual award (e.g., Best Delegate)"
                                          className="sm:w-72 h-8 px-2.5 text-xs border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                                        />
                                      ) : (
                                        <motion.span
                                          key="absent-label"
                                          initial={{ opacity: 0, x: 8 }}
                                          animate={{ opacity: 1, x: 0 }}
                                          exit={{ opacity: 0, x: -8 }}
                                          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                                          className="text-xs font-medium text-[#B42318]"
                                        >
                                          Marked Absent (excluded from portfolio)
                                        </motion.span>
                                      )}
                                    </AnimatePresence>
                                  ) : (
                                    <div className="text-xs flex items-center gap-3">
                                      {member.individualOutcome && (
                                        <span className="text-slate-600">
                                          {member.individualOutcome}
                                        </span>
                                      )}
                                      <span
                                        className={`font-semibold ${
                                          member.attendanceStatus === 'CONFIRMED'
                                            ? 'text-[#0F6E43]'
                                            : member.attendanceStatus === 'ABSENT'
                                              ? 'text-[#B42318]'
                                              : 'text-slate-500'
                                        }`}
                                      >
                                        {member.attendanceStatus}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Action Footer for Post-Event Confirmation */}
                        {isReturnedOrRejected ? (
                          <div
                            className={`rounded-xl border p-4 text-xs space-y-2.5 ${
                              principalStatus === 'CHANGES_REQUESTED'
                                ? 'border-[#FDDCAB] bg-[#FFF6ED] text-[#93370D]'
                                : 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold">
                                {principalStatus === 'CHANGES_REQUESTED'
                                  ? "Principal's Suggested Changes"
                                  : "Rejected by Principal"}
                                {od.principalDecidedByEmail ? ` (${od.principalDecidedByEmail})` : ''}
                              </span>
                              {daysLeft !== null && (
                                <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-white/70 border border-current/20">
                                  Auto-removes in {daysLeft} day{daysLeft === 1 ? '' : 's'}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-[#18191F]">
                              {od.principalDecisionNote ||
                                od.postEventOutcome ||
                                'No note provided.'}
                            </p>
                            <div className="flex justify-end pt-1">
                              <button
                                type="button"
                                onClick={() => openReapplyModal(od)}
                                className="h-9 px-4 rounded-xl bg-[#18191F] hover:bg-[#2C3040] text-white text-xs font-semibold transition-colors cursor-pointer"
                              >
                                Edit &amp; Re-apply
                              </button>
                            </div>
                          </div>
                        ) : isActionable ? (
                          <div className="border-t border-[#E5E8EE] pt-4 space-y-4">
                            {!isPrincipalApproved && (
                              <div className="rounded-xl border border-[#FEDF89] bg-[#FFFAEB] px-3.5 py-2.5 text-xs font-medium text-[#B54708]">
                                Principal approval is required before participation can be confirmed.
                              </div>
                            )}
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                              <div className="md:col-span-3">
                                <label
                                  htmlFor={`outcome-${od.id}`}
                                  className="block text-xs font-medium text-slate-700 mb-1"
                                >
                                  Post-Competition Outcome & Awards Summary{' '}
                                  <span className="text-[#B42318]">*</span>
                                </label>
                                <input
                                  id={`outcome-${od.id}`}
                                  type="text"
                                  disabled={!isPrincipalApproved}
                                  value={outcomeByOd[od.id] || ''}
                                  onChange={(e) =>
                                    setOutcomeByOd((prev) => ({ ...prev, [od.id]: e.target.value }))
                                  }
                                  placeholder="e.g., First Place Overall — Autonomous Navigation Division"
                                  className="w-full h-10 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F] disabled:bg-slate-50 disabled:text-slate-400"
                                />
                              </div>
                              <div>
                                <label
                                  htmlFor={`level-${od.id}`}
                                  className="block text-xs font-medium text-slate-700 mb-1"
                                >
                                  Event Level
                                </label>
                                <select
                                  id={`level-${od.id}`}
                                  disabled={!isPrincipalApproved}
                                  value={levelByOd[od.id] || 'INTER_SCHOOL'}
                                  onChange={(e) =>
                                    setLevelByOd((prev) => ({
                                      ...prev,
                                      [od.id]: e.target.value as AchievementLevel,
                                    }))
                                  }
                                  className="w-full h-10 px-2.5 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F] disabled:bg-slate-50 disabled:text-slate-400"
                                >
                                  {(Object.keys(ACHIEVEMENT_LEVEL_LABELS) as AchievementLevel[]).map(
                                    (lvl) => (
                                      <option key={lvl} value={lvl}>
                                        {ACHIEVEMENT_LEVEL_LABELS[lvl]}
                                      </option>
                                    )
                                  )}
                                </select>
                              </div>
                            </div>

                            <div className="flex justify-end">
                              <motion.button
                                whileHover={isPrincipalApproved ? { y: -1 } : undefined}
                                whileTap={isPrincipalApproved ? { scale: 0.985 } : undefined}
                                type="button"
                                disabled={!isPrincipalApproved || confirmingOdId === od.id}
                                onClick={() => handleConfirmOd(od)}
                                className="h-10 px-5 rounded-xl bg-[#0F6E43] hover:bg-[#0B5634] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                              >
                                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                                {!isPrincipalApproved
                                  ? 'Waiting for Principal Approval'
                                  : confirmingOdId === od.id
                                    ? 'Publishing Verified Records...'
                                    : `Confirm Participation & Publish (${checkedSet.size})`}
                              </motion.button>
                            </div>
                          </div>
                        ) : od.postEventOutcome ? (
                          <div
                            className={`border-t border-[#E5E8EE] pt-3 text-xs ${
                              principalStatus === 'APPROVED' ? 'text-[#0F6E43]' : 'text-slate-600'
                            }`}
                          >
                            <span className="font-semibold text-[#18191F]">
                              {principalStatus === 'APPROVED'
                                ? 'Principal Approval: '
                                : 'Confirmed Outcome: '}
                            </span>
                            {od.postEventOutcome}
                          </div>
                        ) : null}
                      </article>
                    </InteractiveBox>
                  </StaggerItem>
                );
              })}
            </StaggerContainer>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Create OD Modal with BulkRosterSelector */}
      <AnimatedModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        ariaLabel="Create On-Duty Request"
        maxWidth="max-w-3xl"
      >
        <div className="max-h-[calc(100dvh-3rem)] flex flex-col">
          <TopAccentLine delay={0.04} />
          <div className="px-6 py-4 bg-[#F8F9FB] border-b border-[#E5E8EE] flex items-center justify-between shrink-0">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#18191F]">
                {editingOdId
                  ? `Edit & Re-apply ${editingOdCode || 'OD Request'}`
                  : 'Create On-Duty (OD) Request'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {editingOdId
                  ? 'Submitting sends an updated approval email to the Principal and resets the 30-day removal timer.'
                  : 'Students are staged for attendance confirmation; overlap conflicts are blocked automatically.'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close modal"
              onClick={() => setCreateOpen(false)}
              className="w-9 h-9 rounded-xl border border-[#CFD5E0] bg-white flex items-center justify-center text-slate-600 hover:border-[#18191F] hover:text-[#18191F] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleCreateOd} className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="od-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Event Title <span className="text-[#B42318]">*</span>
                </label>
                <input
                  id="od-title"
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="e.g., National Physics Olympiad Semifinals"
                  className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                />
              </div>

              <div>
                <label htmlFor="od-type" className="block text-xs font-medium text-slate-700 mb-1">
                  Event Type
                </label>
                <select
                  id="od-type"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as OdEventType)}
                  className="w-full h-9 px-2.5 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                >
                  {Object.entries(OD_EVENT_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="od-cat" className="block text-xs font-medium text-slate-700 mb-1">
                  Category
                </label>
                <select
                  id="od-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="od-start" className="block text-xs font-medium text-slate-700 mb-1">
                  Start Date <span className="text-[#B42318]">*</span>
                </label>
                <input
                  id="od-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono border border-[#CFD5E0] rounded-xl text-[#18191F]"
                />
              </div>

              <div>
                <label htmlFor="od-end" className="block text-xs font-medium text-slate-700 mb-1">
                  End Date <span className="text-[#B42318]">*</span>
                </label>
                <input
                  id="od-end"
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono border border-[#CFD5E0] rounded-xl text-[#18191F]"
                />
              </div>

              <div>
                <label htmlFor="od-venue" className="block text-xs font-medium text-slate-700 mb-1">
                  Venue <span className="text-[#B42318]">*</span>
                </label>
                <input
                  id="od-venue"
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="e.g., Central Science Auditorium"
                  className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                />
              </div>

              <div>
                <label htmlFor="od-org" className="block text-xs font-medium text-slate-700 mb-1">
                  Organizing Body <span className="text-[#B42318]">*</span>
                </label>
                <input
                  id="od-org"
                  type="text"
                  required
                  value={organizingBody}
                  onChange={(e) => setOrganizingBody(e.target.value)}
                  placeholder="e.g., National Physics Society"
                  className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="od-escort"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Escorting Teacher(s)
                </label>
                <input
                  id="od-escort"
                  type="text"
                  value={escortingTeachers}
                  onChange={(e) => setEscortingTeachers(e.target.value)}
                  placeholder="Defaults to submitting coordinator"
                  className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                />
              </div>
            </div>

            {/* Bulk Roster Selector */}
            <div className="border-t border-[#E5E8EE] pt-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-sans text-sm font-semibold text-[#18191F]">
                    Bulk Student Roster ({selectedStudentIds.size} selected)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Select from directory or paste roll numbers / CSV list.
                  </p>
                </div>
                <SlidingTabBar
                  tabs={ROSTER_MODE_TABS}
                  activeTab={rosterMode}
                  onChange={setRosterMode}
                  layoutId="od-roster-mode"
                  compact
                />
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {rosterMode === 'table' ? (
                  <motion.div
                    key="roster-table"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                    className="space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="search"
                        aria-label="Filter students by name or roll number"
                        value={rosterSearch}
                        onChange={(e) => setRosterSearch(e.target.value)}
                        placeholder="Search student name or roll no..."
                        className="w-full sm:flex-1 h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                      />
                      <select
                        aria-label="Filter students by grade"
                        value={rosterGrade}
                        onChange={(e) => setRosterGrade(e.target.value)}
                        className="h-9 px-2.5 text-sm border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                      >
                        <option value="">All Grades</option>
                        {uniqueGrades.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="max-h-48 overflow-y-auto border border-[#D9DDE5] rounded-xl divide-y divide-[#E5E8EE]">
                      {filteredModalStudents.map((s) => {
                        const checked = selectedStudentIds.has(s.userId);
                        return (
                          <label
                            key={s.userId}
                            className={`flex items-center justify-between px-3 py-2 cursor-pointer text-xs transition-colors ${
                              checked ? 'bg-[#EEF1FF]/70' : 'hover:bg-[#F8F9FB]'
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleStudentInNewOd(s.userId)}
                                className="w-4 h-4 rounded-md border-[#CFD5E0] accent-[#2E3FD1]"
                              />
                              <span className="font-medium text-[#18191F]">{s.fullName}</span>
                              <span className="font-mono text-slate-500">{s.rollNumber}</span>
                            </span>
                            <span className="text-slate-500">
                              {s.grade} - {s.section}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="roster-csv"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                    className="space-y-2.5"
                  >
                    <textarea
                      rows={4}
                      aria-label="Paste student roll numbers or emails"
                      value={csvText}
                      onChange={(e) => setCsvText(e.target.value)}
                      placeholder="Paste 5-digit roll numbers or erd_s<7digits>@csacademy.in emails separated by commas or new lines (e.g., 11525, erd_s1401728@csacademy.in)"
                      className="w-full p-3 text-xs font-mono border border-[#CFD5E0] rounded-xl text-[#18191F]"
                    />
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={applyCsvPaste}
                        className="px-3 py-1.5 text-xs font-medium border border-[#2E3FD1] text-[#2E3FD1] rounded-xl hover:bg-[#2E3FD1] hover:text-white transition-colors cursor-pointer"
                      >
                        Match & Add to Roster
                      </button>
                      {unmatchedCsv.length > 0 && (
                        <span className="text-xs text-[#B42318]">
                          Unmatched: {unmatchedCsv.join(', ')}
                        </span>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="border-t border-[#E5E8EE] pt-4 space-y-3">
              <AnimatedBanner
                show={Boolean(createError)}
                role="alert"
                className="p-3.5 rounded-xl border border-[#B42318]/30 bg-[#FEF3F2] text-sm text-[#B42318]"
              >
                {createError}
              </AnimatedBanner>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 px-4 text-xs font-medium border border-[#CFD5E0] rounded-xl text-[#18191F] hover:bg-[#F8F9FB] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="crest-btn-primary h-9 px-5 text-xs font-medium text-white rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {creating
                    ? editingOdId
                      ? 'Re-applying...'
                      : 'Staging OD Request...'
                    : editingOdId
                      ? 'Save & Re-apply to Principal'
                      : 'Stage On-Duty Request'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </AnimatedModal>
    </div>
  );
}
