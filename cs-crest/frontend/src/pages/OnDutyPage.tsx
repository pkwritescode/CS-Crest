import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  MapPin,
  Plus,
  Search,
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

type OdTab = 'post_event' | 'active' | 'my_submissions' | 'all';

const OD_STATUS_TEXT: Record<OdRequestItem['status'], { label: string; color: string }> = {
  PENDING_EVENT: { label: 'Staged — Upcoming Event', color: 'text-[#4A5162]' },
  AWAITING_CONFIRMATION: { label: 'Awaiting Post-Event Confirmation', color: 'text-[#B45309]' },
  CONFIRMED: { label: 'Confirmed & Published', color: 'text-[#0F6E43]' },
  CANCELLED: { label: 'Cancelled', color: 'text-[#B42318]' },
};

const OD_TABS: Array<{ id: OdTab; label: string }> = [
  { id: 'post_event', label: 'Post-Event Confirmations' },
  { id: 'active', label: 'Active OD Requests' },
  { id: 'my_submissions', label: 'My Submissions' },
  { id: 'all', label: 'All OD Records' },
];

const ROSTER_MODE_TABS: Array<{ id: 'table' | 'csv'; label: string }> = [
  { id: 'table', label: 'Directory Picker' },
  { id: 'csv', label: 'CSV / Roll No Paste' },
];

export function OnDutyPage() {
  const { categories, refreshNotifications } = useAuth();
  const [activeTab, setActiveTab] = useState<OdTab>('post_event');
  const [search, setSearch] = useState('');
  const [ods, setOds] = useState<OdRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageBanner, setPageBanner] = useState<string | null>(null);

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

  useEffect(() => {
    if (!categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  const loadOds = useCallback(async () => {
    setLoading(true);
    setPageError(null);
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
      setPageError(err instanceof Error ? err.message : 'Unable to load On-Duty records.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, search]);

  useEffect(() => {
    loadOds();
  }, [loadOds]);

  const openCreateModal = async () => {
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
      const created = await apiRequest<{ odCode: string; status: string; stagedCount: number }>(
        '/od-requests',
        {
          method: 'POST',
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
        }
      );

      setCreateOpen(false);
      setEventTitle('');
      setVenue('');
      setOrganizingBody('');
      setEscortingTeachers('');
      setSelectedStudentIds(new Set());
      setCsvText('');
      setPageBanner(
        `Created ${created.odCode} with ${created.stagedCount} staged student(s). Nothing is published to portfolios until post-event attendance confirmation.`
      );
      setActiveTab(created.status === 'AWAITING_CONFIRMATION' ? 'post_event' : 'active');
      await loadOds();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create OD request.');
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
            className="crest-btn-primary h-10 px-4 rounded-[3px] text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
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
              className="w-full h-9 pl-9 pr-3 text-sm border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
            />
          </div>
        </div>
      </RevealBlock>

      <AnimatedBanner
        show={Boolean(pageError)}
        role="alert"
        className="p-3.5 rounded-[3px] border border-[#B42318]/30 bg-[#FEF3F2] text-sm text-[#B42318]"
      >
        {pageError}
      </AnimatedBanner>

      <AnimatedBanner
        show={Boolean(pageBanner)}
        role="status"
        className="p-3.5 rounded-[3px] border border-[#0F6E43]/30 bg-[#ECFDF3] text-sm text-[#0F6E43] flex items-center gap-2"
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
                const isActionable = od.status === 'AWAITING_CONFIRMATION';
                const checkedSet = checkedByOd[od.id] ?? new Set(od.roster.map((m) => m.studentId));

                return (
                  <StaggerItem key={od.id}>
                    <InteractiveBox hoverLift={false} showAccentSweep={!isActionable}>
                      {isActionable && (
                        <TopAccentLine
                          color={od.slaEscalated ? 'bg-[#B42318]' : 'bg-[#2E3FD1]'}
                          delay={0.06}
                        />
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

                          {od.slaEscalated && od.status === 'AWAITING_CONFIRMATION' && (
                            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B42318] shrink-0">
                              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                              Overdue &gt; 48h SLA
                            </div>
                          )}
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

                          <div className="divide-y divide-[#E5E8EE] border border-[#D9DDE5] rounded-[3px] overflow-hidden">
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
                                        checked={isChecked}
                                        onChange={() => toggleAttendee(od.id, member.studentId)}
                                        className="w-4 h-4 rounded-[2px] border-[#CFD5E0] accent-[#2E3FD1] cursor-pointer"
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
                                          className="sm:w-72 h-8 px-2.5 text-xs border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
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
                        {isActionable ? (
                          <div className="border-t border-[#E5E8EE] pt-4 space-y-4">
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
                                  value={outcomeByOd[od.id] || ''}
                                  onChange={(e) =>
                                    setOutcomeByOd((prev) => ({ ...prev, [od.id]: e.target.value }))
                                  }
                                  placeholder="e.g., First Place Overall — Autonomous Navigation Division"
                                  className="w-full h-10 px-3 text-sm border border-[#CFD5E0] rounded-[3px] text-[#18191F]"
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
                                  value={levelByOd[od.id] || 'INTER_SCHOOL'}
                                  onChange={(e) =>
                                    setLevelByOd((prev) => ({
                                      ...prev,
                                      [od.id]: e.target.value as AchievementLevel,
                                    }))
                                  }
                                  className="w-full h-10 px-2.5 text-sm border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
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
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.985 }}
                                type="button"
                                disabled={confirmingOdId === od.id}
                                onClick={() => handleConfirmOd(od)}
                                className="h-10 px-5 rounded-[3px] bg-[#0F6E43] hover:bg-[#0B5634] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
                              >
                                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                                {confirmingOdId === od.id
                                  ? 'Publishing Verified Records...'
                                  : `Confirm Participation & Publish (${checkedSet.size})`}
                              </motion.button>
                            </div>
                          </div>
                        ) : od.postEventOutcome ? (
                          <div className="border-t border-[#E5E8EE] pt-3 text-xs text-slate-600">
                            <span className="font-semibold text-[#18191F]">
                              Confirmed Outcome:{' '}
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
        <div className="max-h-[90vh] flex flex-col">
          <TopAccentLine delay={0.04} />
          <div className="px-6 py-4 bg-[#F8F9FB] border-b border-[#E5E8EE] flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#18191F]">
                Create On-Duty (OD) Request
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Students are staged for attendance confirmation; overlap conflicts are blocked
                automatically.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close modal"
              onClick={() => setCreateOpen(false)}
              className="w-9 h-9 rounded-[3px] border border-[#CFD5E0] bg-white flex items-center justify-center text-slate-600 hover:border-[#18191F] hover:text-[#18191F] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleCreateOd} className="flex-1 overflow-y-auto p-6 space-y-6">
            <AnimatedBanner
              show={Boolean(createError)}
              role="alert"
              className="p-3.5 rounded-[3px] border border-[#B42318]/30 bg-[#FEF3F2] text-sm text-[#B42318]"
            >
              {createError}
            </AnimatedBanner>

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
                  className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-[3px] text-[#18191F]"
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
                  className="w-full h-9 px-2.5 text-sm border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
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
                  className="w-full h-9 px-2.5 text-sm border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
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
                  className="w-full h-9 px-3 text-sm font-mono border border-[#CFD5E0] rounded-[3px] text-[#18191F]"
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
                  className="w-full h-9 px-3 text-sm font-mono border border-[#CFD5E0] rounded-[3px] text-[#18191F]"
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
                  className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-[3px] text-[#18191F]"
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
                  className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-[3px] text-[#18191F]"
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
                  className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-[3px] text-[#18191F]"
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
                        className="flex-1 h-9 px-3 text-sm border border-[#CFD5E0] rounded-[3px] text-[#18191F]"
                      />
                      <select
                        aria-label="Filter students by grade"
                        value={rosterGrade}
                        onChange={(e) => setRosterGrade(e.target.value)}
                        className="h-9 px-2.5 text-sm border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
                      >
                        <option value="">All Grades</option>
                        {uniqueGrades.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="max-h-48 overflow-y-auto border border-[#D9DDE5] rounded-[3px] divide-y divide-[#E5E8EE]">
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
                                className="w-4 h-4 rounded-[2px] border-[#CFD5E0] accent-[#2E3FD1]"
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
                      placeholder="Paste roll numbers or institutional emails separated by commas or new lines (e.g., CS-2026-0412, CS-2026-0415)"
                      className="w-full p-3 text-xs font-mono border border-[#CFD5E0] rounded-[3px] text-[#18191F]"
                    />
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={applyCsvPaste}
                        className="px-3 py-1.5 text-xs font-medium border border-[#2E3FD1] text-[#2E3FD1] rounded-[3px] hover:bg-[#2E3FD1] hover:text-white transition-colors cursor-pointer"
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

            <div className="border-t border-[#E5E8EE] pt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-9 px-4 text-xs font-medium border border-[#CFD5E0] rounded-[3px] text-[#18191F] hover:bg-[#F8F9FB] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="crest-btn-primary h-9 px-5 text-xs font-medium text-white rounded-[3px] disabled:opacity-60 cursor-pointer"
              >
                {creating ? 'Staging OD Request...' : 'Stage On-Duty Request'}
              </button>
            </div>
          </form>
        </div>
      </AnimatedModal>
    </div>
  );
}
