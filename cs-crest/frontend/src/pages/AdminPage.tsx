import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileWarning,
  Save,
  ShieldAlert,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../services/apiClient.ts';
import type {
  AdminAnalyticsPayload,
  AuditLogItem,
  RoutingMatrixRow,
  UserRole,
} from '../types/crest.ts';
import {
  AnimatedBanner,
  AnimatedCounter,
  AnimatedModal,
  AnimatedProgressBar,
  EASE_OUT_EXPO,
  PageTransition,
  RevealBlock,
  SlidingTabBar,
  TopAccentLine,
} from '../components/motion/MotionPrimitives.tsx';

type AdminTab = 'analytics' | 'routing' | 'users' | 'revocation' | 'audit';

const ADMIN_TABS: Array<{ id: AdminTab; label: string }> = [
  { id: 'analytics', label: 'SLA & Analytics' },
  { id: 'routing', label: 'Category Routing Matrix' },
  { id: 'users', label: 'User Onboarding' },
  { id: 'revocation', label: 'Published Records' },
  { id: 'audit', label: 'Immutable Audit Log' },
];

interface AdminUserRow {
  id: string;
  institutionalId: string;
  email: string;
  fullName: string;
  role: UserRole;
  canReviewQueue: boolean;
  isActive: boolean;
  mfaEnabled: boolean;
  rollNumber: string | null;
  grade: string | null;
  section: string | null;
  house: string | null;
  createdAt: string;
}

interface AdminPortfolioEntryRow {
  id: string;
  title: string;
  studentId: string;
  studentName: string;
  studentRollNumber: string;
  categoryName: string;
  sourceType: 'SCHOOL_OD' | 'EXTERNAL_VERIFIED';
  provenanceLabel: string;
  eventDate: string;
  isRevoked: boolean;
  revokedReason: string | null;
  verificationTimestamp: string;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseBulkCsvRecords(raw: string): Array<{
  institutional_id: string;
  email: string;
  full_name: string;
  role: 'STUDENT' | 'TEACHER' | 'ADMIN';
  can_review_queue?: boolean;
  grade?: string;
  section?: string;
  house?: string;
  academic_focus?: string;
}> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const records: Array<{
    institutional_id: string;
    email: string;
    full_name: string;
    role: 'STUDENT' | 'TEACHER' | 'ADMIN';
    can_review_queue?: boolean;
    grade?: string;
    section?: string;
    house?: string;
    academic_focus?: string;
  }> = [];

  for (const line of lines) {
    const cols = parseCsvLine(line);
    if (cols[0]?.toLowerCase() === 'institutional_id') continue;
    if (cols.length < 4) continue;
    const roleRaw = cols[3].toUpperCase();
    const role: 'STUDENT' | 'TEACHER' | 'ADMIN' =
      roleRaw === 'TEACHER' || roleRaw === 'FACULTY'
        ? 'TEACHER'
        : roleRaw === 'ADMIN'
          ? 'ADMIN'
          : 'STUDENT';

    const rec: (typeof records)[number] = {
      institutional_id: cols[0],
      email: cols[1],
      full_name: cols[2],
      role,
    };
    if (role === 'STUDENT') {
      rec.grade = cols[4] || 'Grade 11';
      rec.section = cols[5] || 'A';
      // Support both 7-col (no house) and legacy 8-col CSV formats
      if (cols.length >= 8) {
        rec.academic_focus = cols[7] || 'General Studies';
      } else {
        rec.academic_focus = cols[6] || 'General Studies';
      }
    } else if (role === 'TEACHER' && cols[4]) {
      rec.can_review_queue = ['true', 'yes', '1', 'verifier'].includes(cols[4].toLowerCase());
    }
    records.push(rec);
  }
  return records;
}

const CSV_TEMPLATE = [
  'institutional_id,email,full_name,role,grade,section,academic_focus',
  '11525,erd_s1401728@csacademy.in,Pranav Keerti J G,STUDENT,Grade 11,E,"Group II A | Eng, CS, Phy, Che, Math"',
  'FAC-XII-A-CT,kannan@csacademy.in,Mr. Kannan,TEACHER,true',
].join('\n');

export function AdminPage() {
  const { faculty, refreshMeta } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const validTab: AdminTab =
    initialTab === 'routing' ||
    initialTab === 'users' ||
    initialTab === 'revocation' ||
    initialTab === 'audit'
      ? initialTab
      : 'analytics';
  const [activeTab, setActiveTab] = useState<AdminTab>(validTab);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  // Analytics
  const [analytics, setAnalytics] = useState<AdminAnalyticsPayload | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);

  // Routing Matrix
  const [routingRows, setRoutingRows] = useState<RoutingMatrixRow[]>([]);
  const [routingDrafts, setRoutingDrafts] = useState<
    Record<
      string,
      { primaryVerifierId: string; backupVerifierId: string; departmentLabel: string }
    >
  >({});
  const [savingCategoryId, setSavingCategoryId] = useState<string | null>(null);

  // Users, Single Add & CSV Import
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
  const [csvBulkText, setCsvBulkText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);
  const [togglingQueueId, setTogglingQueueId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [newRole, setNewRole] = useState<'STUDENT' | 'TEACHER' | 'ADMIN'>('STUDENT');
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newInstitutionalId, setNewInstitutionalId] = useState('');
  const [newGrade, setNewGrade] = useState('Grade 11');
  const [newSection, setNewSection] = useState('A');
  const [newFocus, setNewFocus] = useState('');
  const [newCanReviewQueue, setNewCanReviewQueue] = useState(false);
  const [addingUser, setAddingUser] = useState(false);

  // Portfolio Entries & Revocation
  const [publishedEntries, setPublishedEntries] = useState<AdminPortfolioEntryRow[]>([]);
  const [revokeTarget, setRevokeTarget] = useState<AdminPortfolioEntryRow | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const loadAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const data = await apiRequest<AdminAnalyticsPayload>('/admin/analytics');
      setAnalytics(data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load analytics.',
      });
    } finally {
      setLoadingAnalytics(false);
    }
  }, []);

  const loadRouting = useCallback(async () => {
    try {
      const data = await apiRequest<{ items: RoutingMatrixRow[] }>('/admin/routing');
      setRoutingRows(data.items);
      const drafts: typeof routingDrafts = {};
      for (const row of data.items) {
        drafts[row.categoryId] = {
          primaryVerifierId: row.primaryVerifierId || faculty[0]?.id || '',
          backupVerifierId: row.backupVerifierIds[0] || '',
          departmentLabel: row.departmentLabel,
        };
      }
      setRoutingDrafts(drafts);
    } catch (err) {
      console.error('Routing load error:', err);
    }
  }, [faculty]);

  const loadUsers = useCallback(async () => {
    try {
      const data = await apiRequest<{ items: AdminUserRow[] }>('/admin/users');
      setAdminUsers(data.items);
    } catch (err) {
      console.error('Users load error:', err);
    }
  }, []);

  const loadPublishedEntries = useCallback(async () => {
    try {
      const data = await apiRequest<{ items: AdminPortfolioEntryRow[] }>(
        '/admin/portfolio-entries'
      );
      setPublishedEntries(data.items);
    } catch (err) {
      console.error('Published entries load error:', err);
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    try {
      const data = await apiRequest<{ items: AuditLogItem[] }>('/admin/audit-logs?limit=60');
      setAuditLogs(data.items);
    } catch (err) {
      console.error('Audit logs load error:', err);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (activeTab === 'routing') loadRouting();
    if (activeTab === 'users') loadUsers();
    if (activeTab === 'revocation') loadPublishedEntries();
    if (activeTab === 'audit') loadAuditLogs();
  }, [activeTab, loadRouting, loadUsers, loadPublishedEntries, loadAuditLogs]);

  const handleSaveRouting = async (categoryId: string) => {
    const draft = routingDrafts[categoryId];
    if (!draft || !draft.primaryVerifierId) return;
    setSavingCategoryId(categoryId);
    setFeedback(null);
    try {
      await apiRequest(`/admin/categories/${categoryId}/routing`, {
        method: 'PUT',
        body: JSON.stringify({
          primary_verifier_id: draft.primaryVerifierId,
          backup_verifier_ids: draft.backupVerifierId ? [draft.backupVerifierId] : [],
          department_label: draft.departmentLabel.trim() || 'Academic Department',
        }),
      });
      setFeedback({
        type: 'success',
        text: 'Category routing matrix updated and recorded in the immutable audit log.',
      });
      await Promise.all([loadRouting(), refreshMeta()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save routing rule.',
      });
    } finally {
      setSavingCategoryId(null);
    }
  };

  const handleToggleReviewQueue = async (target: AdminUserRow) => {
    setTogglingQueueId(target.id);
    setFeedback(null);
    try {
      const nextValue = !target.canReviewQueue;
      await apiRequest(`/admin/users/${target.id}/review-access`, {
        method: 'PATCH',
        body: JSON.stringify({ canReviewQueue: nextValue }),
      });
      setAdminUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, canReviewQueue: nextValue } : u))
      );
      setFeedback({
        type: 'success',
        text: `${target.fullName} ${
          nextValue ? 'granted' : 'removed from'
        } review queue access.`,
      });
      await refreshMeta();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update review queue access.',
      });
    } finally {
      setTogglingQueueId(null);
    }
  };

  const handleAddSingleUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const fullName = newFullName.trim();
    const email = newEmail.trim().toLowerCase();
    const institutionalId = newInstitutionalId.trim();

    if (fullName.length < 2 || !email || institutionalId.length < 2) {
      setFeedback({
        type: 'error',
        text: 'Please provide full name, valid email, and institutional ID.',
      });
      return;
    }

    const record: Record<string, unknown> = {
      institutional_id: institutionalId,
      email,
      full_name: fullName,
      role: newRole,
    };
    if (newRole === 'STUDENT') {
      if (!/^\d{5}$/.test(institutionalId)) {
        setFeedback({
          type: 'error',
          text: 'Student roll number must be exactly 5 digits (e.g., 11525).',
        });
        return;
      }
      record.grade = newGrade.trim() || 'Grade 11';
      record.section = newSection.trim() || 'A';
      record.academic_focus = newFocus.trim() || 'General Studies';
    } else if (newRole === 'TEACHER') {
      record.can_review_queue = newCanReviewQueue;
    }

    setAddingUser(true);
    try {
      await apiRequest<{ importedCount: number }>('/admin/users/bulk-import', {
        method: 'POST',
        body: JSON.stringify({ records: [record] }),
      });
      setNewFullName('');
      setNewEmail('');
      setNewInstitutionalId('');
      setNewFocus('');
      setNewCanReviewQueue(false);
      setFeedback({
        type: 'success',
        text: `Added ${newRole === 'TEACHER' ? 'teacher' : newRole === 'ADMIN' ? 'admin' : 'student'} ${fullName} (${institutionalId}).`,
      });
      await Promise.all([loadUsers(), loadAnalytics(), refreshMeta()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to add user.',
      });
    } finally {
      setAddingUser(false);
    }
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      setCsvBulkText(content);
      const parsedCount = parseBulkCsvRecords(content).length;
      setFeedback({
        type: parsedCount > 0 ? 'success' : 'error',
        text:
          parsedCount > 0
            ? `Loaded ${parsedCount} record(s) from ${file.name}. Review below and click Import Institutional Users.`
            : `No valid rows found in ${file.name}. Expected: institutional_id,email,full_name,role,...`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Unable to read the selected CSV file.' });
    }
  };

  const handleDownloadCsvTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cs-crest-users-template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const records = parseBulkCsvRecords(csvBulkText);

    if (records.length === 0) {
      setFeedback({
        type: 'error',
        text: 'Provide at least one CSV row: institutional_id,email,full_name,role,grade,section,academic_focus',
      });
      return;
    }

    setImportingCsv(true);
    try {
      const res = await apiRequest<{ importedCount: number }>('/admin/users/bulk-import', {
        method: 'POST',
        body: JSON.stringify({ records }),
      });
      setCsvBulkText('');
      setFeedback({
        type: 'success',
        text: `Successfully onboarded or updated ${res.importedCount} institutional user(s).`,
      });
      await Promise.all([loadUsers(), loadAnalytics(), refreshMeta()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Bulk CSV import failed.',
      });
    } finally {
      setImportingCsv(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    if (revokeReason.trim().length < 10) {
      setFeedback({
        type: 'error',
        text: 'Please provide a formal revocation justification of at least 10 characters.',
      });
      return;
    }
    setRevoking(true);
    setFeedback(null);
    try {
      await apiRequest(`/admin/portfolios/${revokeTarget.id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: revokeReason.trim() }),
      });
      setRevokeTarget(null);
      setRevokeReason('');
      setFeedback({
        type: 'success',
        text: 'Published portfolio entry revoked cleanly, audit-logged, and student notified.',
      });
      await Promise.all([loadPublishedEntries(), loadAnalytics()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Revocation failed.',
      });
    } finally {
      setRevoking(false);
    }
  };

  const maxCategoryCount = Math.max(
    1,
    ...(analytics?.categoryBreakdown.map((c) => c.verifiedCount) ?? [1])
  );

  return (
    <div className="space-y-6">
      <RevealBlock direction="up" distance={14}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={handleCsvFileUpload}
        />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18191F] tracking-tight">
              Institutional Governance Console
            </h1>
            <p className="text-sm text-[#4A5162] mt-1">
              Configure deterministic category routing, monitor 48-hour OD SLA compliance, onboard
              users, and audit permanent registry transitions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => {
                setActiveTab('users');
                setSearchParams({ tab: 'users' });
                setFeedback(null);
              }}
              className="crest-btn-primary h-10 px-4 rounded-xl text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              Add Teacher / Student
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('users');
                setSearchParams({ tab: 'users' });
                setFeedback(null);
                fileInputRef.current?.click();
              }}
              className="h-10 px-4 rounded-xl border border-[#CFD5E0] bg-white hover:bg-[#F8F9FB] text-[#18191F] text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#2E3FD1]" aria-hidden="true" />
              Mass Import CSV
            </button>
          </div>
        </div>
      </RevealBlock>

      {/* Admin Tabs */}
      <RevealBlock delay={0.05} direction="up" distance={12}>
        <SlidingTabBar
          tabs={ADMIN_TABS}
          activeTab={activeTab}
          onChange={(tab) => {
            setActiveTab(tab);
            setSearchParams(tab === 'analytics' ? {} : { tab });
            setFeedback(null);
          }}
          layoutId="admin-active-tab"
          className="w-fit"
        />
      </RevealBlock>

      <AnimatedBanner
        show={Boolean(feedback)}
        role={feedback?.type === 'error' ? 'alert' : 'status'}
        className={`p-3.5 rounded-xl border text-sm flex items-center gap-2 ${
          feedback?.type === 'error'
            ? 'border-[#B42318]/30 bg-[#FEF3F2] text-[#B42318]'
            : 'border-[#0F6E43]/30 bg-[#ECFDF3] text-[#0F6E43]'
        }`}
      >
        {feedback?.type === 'error' ? (
          <ShieldAlert className="w-4 h-4 shrink-0" />
        ) : (
          <CheckCircle2 className="w-4 h-4 shrink-0" />
        )}
        <span>{feedback?.text}</span>
      </AnimatedBanner>

      <AnimatePresence mode="wait">
        {/* TAB 1: SLA COMPLIANCE & ANALYTICS */}
        {activeTab === 'analytics' && (
          <PageTransition key="tab-analytics" className="space-y-6">
            {loadingAnalytics || !analytics ? (
              <div className="space-y-5">
                <div className="h-28 crest-box crest-shimmer" />
                <div className="h-44 crest-box crest-shimmer" />
              </div>
            ) : (
              <>
                {/* KPI Strip */}
                <section className="crest-box overflow-hidden">
                  <TopAccentLine delay={0.05} />
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E8EE]">
                    {[
                      {
                        label: 'Enrolled Students',
                        value: analytics.summary.totalStudents,
                        color: 'text-[#18191F]',
                      },
                      {
                        label: 'Verified Records',
                        value: analytics.summary.totalVerifiedEntries,
                        color: 'text-[#0F6E43]',
                      },
                      {
                        label: 'Pending Verifications',
                        value: analytics.summary.pendingVerifications,
                        color: 'text-[#B45309]',
                      },
                      {
                        label: 'Awaiting OD Confirm',
                        value: analytics.summary.awaitingOdConfirmations,
                        color: 'text-[#B45309]',
                      },
                      {
                        label: 'Overdue ODs (>48h)',
                        value: analytics.summary.overdueOdSlaCount,
                        color:
                          analytics.summary.overdueOdSlaCount > 0
                            ? 'text-[#B42318]'
                            : 'text-[#18191F]',
                      },
                      {
                        label: 'Revoked Entries',
                        value: analytics.summary.revokedEntriesCount,
                        color: 'text-slate-700',
                      },
                    ].map((metric, idx) => (
                      <motion.div
                        key={metric.label}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.36,
                          delay: 0.04 + idx * 0.04,
                          ease: EASE_OUT_EXPO,
                        }}
                        className="p-5 hover:bg-[#F8F9FB]/80 transition-colors"
                      >
                        <p className="text-xs text-slate-500">{metric.label}</p>
                        <p className={`mt-1.5 text-2xl font-mono font-semibold ${metric.color}`}>
                          <AnimatedCounter value={metric.value} duration={0.75} />
                        </p>
                      </motion.div>
                    ))}
                  </div>
                </section>

                {/* Overdue OD SLA Monitor */}
                <RevealBlock delay={0.1} direction="up" distance={14}>
                  <section className="crest-box overflow-hidden">
                    <div className="px-6 py-4 bg-[#F8F9FB] border-b border-[#E5E8EE] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#B42318]" aria-hidden="true" />
                        <h2 className="font-display text-lg font-semibold text-[#18191F]">
                          48-Hour Post-Event OD SLA Compliance Monitor
                        </h2>
                      </div>
                      <span className="text-xs font-mono text-slate-600 tabular-nums">
                        <AnimatedCounter value={analytics.overdueOds.length} /> escalated
                      </span>
                    </div>

                    {analytics.overdueOds.length === 0 ? (
                      <p className="px-6 py-6 text-sm text-[#0F6E43]">
                        All post-event On-Duty confirmations are within the 48-hour institutional
                        SLA.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-[#E5E8EE] bg-[#F8F9FB] text-xs font-semibold text-slate-600">
                              <th className="py-3 px-6">OD Code</th>
                              <th className="py-3 px-4">Event</th>
                              <th className="py-3 px-4">Coordinator</th>
                              <th className="py-3 px-4">Event Ended</th>
                              <th className="py-3 px-4 text-right">Students</th>
                              <th className="py-3 px-6 text-right">Elapsed</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5E8EE] text-sm">
                            {analytics.overdueOds.map((od, idx) => (
                              <motion.tr
                                key={od.id}
                                initial={{ opacity: 0, x: -8 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{
                                  duration: 0.3,
                                  delay: idx * 0.045,
                                  ease: EASE_OUT_EXPO,
                                }}
                                className="hover:bg-[#FEF3F2]/40 transition-colors"
                              >
                                <td className="py-3 px-6 font-mono text-xs font-semibold text-[#2E3FD1]">
                                  {od.odCode}
                                </td>
                                <td className="py-3 px-4 font-medium text-[#18191F]">
                                  {od.eventTitle}
                                </td>
                                <td className="py-3 px-4 text-xs text-slate-700">
                                  {od.coordinatorName}
                                </td>
                                <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                                  {od.endDate}
                                </td>
                                <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                                  {od.studentCount}
                                </td>
                                <td className="py-3 px-6 text-right font-mono text-xs font-semibold text-[#B42318] tabular-nums">
                                  {od.hoursOverdue}h overdue
                                </td>
                              </motion.tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </RevealBlock>

                {/* Participation by Category & Grade */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <RevealBlock delay={0.14} direction="up" distance={16}>
                    <section className="crest-box p-6 space-y-4 h-full">
                      <h2 className="font-display text-lg font-semibold text-[#18191F]">
                        Verified Participation by Category
                      </h2>
                      <div className="space-y-3.5">
                        {analytics.categoryBreakdown.map((cat, idx) => {
                          const pct = Math.round((cat.verifiedCount / maxCategoryCount) * 100);
                          return (
                            <div key={cat.categoryId} className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-[#18191F]">
                                  {cat.categoryName}
                                </span>
                                <span className="font-mono text-slate-600 tabular-nums">
                                  {cat.verifiedCount} verified · {cat.pendingCount} pending
                                </span>
                              </div>
                              <AnimatedProgressBar
                                percent={Math.max(pct, cat.verifiedCount > 0 ? 6 : 0)}
                                delay={0.1 + idx * 0.06}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  </RevealBlock>

                  <RevealBlock delay={0.18} direction="up" distance={16}>
                    <section className="crest-box p-6 space-y-4 h-full">
                      <h2 className="font-display text-lg font-semibold text-[#18191F]">
                        Cohort Distribution by Grade
                      </h2>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-[#E5E8EE] text-xs font-semibold text-slate-600">
                              <th className="py-2.5">Grade</th>
                              <th className="py-2.5 text-right">Students</th>
                              <th className="py-2.5 text-right">Verified Achievements</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5E8EE] text-sm">
                            {analytics.gradeBreakdown.map((g, idx) => (
                              <motion.tr
                                key={g.grade}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  duration: 0.3,
                                  delay: 0.1 + idx * 0.045,
                                  ease: EASE_OUT_EXPO,
                                }}
                                className="hover:bg-[#F8F9FB] transition-colors"
                              >
                                <td className="py-2.5 font-medium text-[#18191F]">{g.grade}</td>
                                <td className="py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                                  {g.studentCount}
                                </td>
                                <td className="py-2.5 text-right font-mono text-xs font-semibold text-[#2E3FD1] tabular-nums">
                                  {g.verifiedCount}
                                </td>
                              </motion.tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </RevealBlock>
                </div>
              </>
            )}
          </PageTransition>
        )}

        {/* TAB 2: CATEGORY ROUTING MATRIX */}
        {activeTab === 'routing' && (
          <PageTransition key="tab-routing">
            <section className="crest-box overflow-hidden">
              <TopAccentLine delay={0.04} />
              <div className="px-6 py-4 bg-[#F8F9FB] border-b border-[#E5E8EE]">
                <h2 className="font-display text-lg font-semibold text-[#18191F]">
                  Deterministic Category Routing Matrix
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Student external submissions route automatically to the Primary Verifier (falling
                  back to Backup Verifier when unavailable).
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E8EE] bg-[#F8F9FB] text-xs font-semibold text-slate-600">
                      <th className="py-3 px-6">Category</th>
                      <th className="py-3 px-4">Department Provenance Label</th>
                      <th className="py-3 px-4">Primary Verifier</th>
                      <th className="py-3 px-4">Backup Verifier</th>
                      <th className="py-3 px-6 text-right">Save</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E8EE] text-sm">
                    {routingRows.map((row, idx) => {
                      const draft = routingDrafts[row.categoryId] || {
                        primaryVerifierId: row.primaryVerifierId || '',
                        backupVerifierId: row.backupVerifierIds[0] || '',
                        departmentLabel: row.departmentLabel,
                      };
                      return (
                        <motion.tr
                          key={row.categoryId}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.3,
                            delay: Math.min(idx * 0.04, 0.3),
                            ease: EASE_OUT_EXPO,
                          }}
                          className="hover:bg-[#F5F7FF]/60 transition-colors"
                        >
                          <td className="py-3 px-6 font-medium text-[#18191F] whitespace-nowrap">
                            {row.categoryName}
                          </td>
                          <td className="py-3 px-4">
                            <input
                              type="text"
                              aria-label={`Department label for ${row.categoryName}`}
                              value={draft.departmentLabel}
                              onChange={(e) =>
                                setRoutingDrafts((prev) => ({
                                  ...prev,
                                  [row.categoryId]: { ...draft, departmentLabel: e.target.value },
                                }))
                              }
                              className="w-full min-w-[200px] h-9 px-2.5 text-xs border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                            />
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`Primary verifier for ${row.categoryName}`}
                              value={draft.primaryVerifierId}
                              onChange={(e) =>
                                setRoutingDrafts((prev) => ({
                                  ...prev,
                                  [row.categoryId]: {
                                    ...draft,
                                    primaryVerifierId: e.target.value,
                                  },
                                }))
                              }
                              className="h-9 px-2.5 text-xs border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                            >
                              {faculty.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.fullName}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`Backup verifier for ${row.categoryName}`}
                              value={draft.backupVerifierId}
                              onChange={(e) =>
                                setRoutingDrafts((prev) => ({
                                  ...prev,
                                  [row.categoryId]: { ...draft, backupVerifierId: e.target.value },
                                }))
                              }
                              className="h-9 px-2.5 text-xs border border-[#CFD5E0] rounded-xl bg-white text-[#18191F]"
                            >
                              <option value="">None</option>
                              {faculty
                                .filter((f) => f.id !== draft.primaryVerifierId)
                                .map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.fullName}
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td className="py-3 px-6 text-right">
                            <button
                              type="button"
                              disabled={savingCategoryId === row.categoryId}
                              onClick={() => handleSaveRouting(row.categoryId)}
                              className="crest-btn-primary h-9 px-3.5 rounded-xl text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60 cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" aria-hidden="true" />
                              {savingCategoryId === row.categoryId ? 'Saving...' : 'Save'}
                            </button>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </PageTransition>
        )}

        {/* TAB 3: USER ONBOARDING */}
        {activeTab === 'users' && (
          <PageTransition key="tab-users" className="space-y-6">
            {/* Add Single Teacher / Student / Admin */}
            <section className="crest-box overflow-hidden">
              <TopAccentLine delay={0.04} />
              <form onSubmit={handleAddSingleUser} className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#18191F]">
                      Add Teacher, Student, or Admin
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pre-onboard an individual account so they can sign in with Google SSO immediately.
                    </p>
                  </div>
                  <div className="inline-flex p-1 rounded-xl bg-[#F1F4FA] border border-[#E5E8EE] gap-1">
                    {(
                      [
                        { id: 'STUDENT', label: 'Student' },
                        { id: 'TEACHER', label: 'Teacher' },
                        { id: 'ADMIN', label: 'Admin' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setNewRole(opt.id)}
                        className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          newRole === opt.id
                            ? 'bg-white text-[#18191F] shadow-xs'
                            : 'text-slate-600 hover:text-[#18191F]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="add-fullname" className="block text-xs font-medium text-slate-700 mb-1">
                      Full Name <span className="text-[#B42318]">*</span>
                    </label>
                    <input
                      id="add-fullname"
                      type="text"
                      required
                      value={newFullName}
                      onChange={(e) => setNewFullName(e.target.value)}
                      placeholder={newRole === 'STUDENT' ? 'e.g., Neha Verma' : 'e.g., Dr. Anita Rao'}
                      className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                    />
                  </div>
                  <div>
                    <label htmlFor="add-email" className="block text-xs font-medium text-slate-700 mb-1">
                      Institutional Email <span className="text-[#B42318]">*</span>
                    </label>
                    <input
                      id="add-email"
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder={
                        newRole === 'STUDENT'
                          ? 'erd_s1401728@csacademy.in'
                          : 'anita.rao@csacademy.in'
                      }
                      className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                    />
                  </div>
                  <div>
                    <label htmlFor="add-inst-id" className="block text-xs font-medium text-slate-700 mb-1">
                      {newRole === 'STUDENT' ? 'Roll Number (5 digits)' : 'Faculty ID'}{' '}
                      <span className="text-[#B42318]">*</span>
                    </label>
                    <input
                      id="add-inst-id"
                      type="text"
                      required
                      value={newInstitutionalId}
                      onChange={(e) => setNewInstitutionalId(e.target.value)}
                      placeholder={newRole === 'STUDENT' ? '11525' : 'FAC-XII-A-CT'}
                      className="w-full h-9 px-3 text-sm font-mono border border-[#CFD5E0] rounded-xl text-[#18191F]"
                    />
                  </div>
                </div>

                {newRole === 'STUDENT' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="add-grade" className="block text-xs font-medium text-slate-700 mb-1">
                        Grade
                      </label>
                      <input
                        id="add-grade"
                        type="text"
                        value={newGrade}
                        onChange={(e) => setNewGrade(e.target.value)}
                        placeholder="Grade 11"
                        className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                      />
                    </div>
                    <div>
                      <label htmlFor="add-section" className="block text-xs font-medium text-slate-700 mb-1">
                        Section
                      </label>
                      <input
                        id="add-section"
                        type="text"
                        value={newSection}
                        onChange={(e) => setNewSection(e.target.value)}
                        placeholder="A"
                        className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                      />
                    </div>
                    <div>
                      <label htmlFor="add-focus" className="block text-xs font-medium text-slate-700 mb-1">
                        Group / Subjects
                      </label>
                      <input
                        id="add-focus"
                        type="text"
                        value={newFocus}
                        onChange={(e) => setNewFocus(e.target.value)}
                        placeholder="e.g., Group II A | Eng, CS, Phy, Che, Math"
                        className="w-full h-9 px-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                      />
                    </div>
                  </div>
                )}

                {newRole === 'TEACHER' && (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newCanReviewQueue}
                      onChange={(e) => setNewCanReviewQueue(e.target.checked)}
                      className="w-4 h-4 rounded-md border-[#CFD5E0] accent-[#2E3FD1]"
                    />
                    <span>Grant Verification Queue access (designated reviewer)</span>
                  </label>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingUser}
                    className="crest-btn-primary h-9 px-4 rounded-xl text-white text-xs font-medium inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    {addingUser
                      ? 'Adding...'
                      : `Add ${newRole === 'TEACHER' ? 'Teacher' : newRole === 'ADMIN' ? 'Admin' : 'Student'}`}
                  </button>
                </div>
              </form>
            </section>

            {/* CSV Mass Import */}
            <section className="crest-box overflow-hidden">
              <div className="p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#18191F]">
                      CSV Bulk User Onboarding
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Upload a <code className="font-mono text-[#18191F]">.csv</code> file or paste rows:{' '}
                      <code className="font-mono text-[#18191F]">
                        institutional_id,email,full_name,role,grade,section,academic_focus
                      </code>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleDownloadCsvTemplate}
                      className="h-8 px-3 rounded-lg border border-[#CFD5E0] bg-white hover:bg-[#F8F9FB] text-xs font-medium text-[#18191F] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Template
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-8 px-3 rounded-lg border border-[#2E3FD1]/40 bg-[#EEF2FF] hover:bg-[#E0E7FF] text-xs font-medium text-[#2E3FD1] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      Upload CSV File
                    </button>
                  </div>
                </div>
                <form onSubmit={handleBulkImport} className="space-y-3">
                  <textarea
                    rows={4}
                    aria-label="CSV user records to import"
                    value={csvBulkText}
                    onChange={(e) => setCsvBulkText(e.target.value)}
                    placeholder={
                      '11525,erd_s1401728@csacademy.in,Pranav Keerti J G,STUDENT,Grade 11,E,"Group II A | Eng, CS, Phy, Che, Math"\nFAC-XII-A-CT,kannan@csacademy.in,Mr. Kannan,TEACHER,true'
                    }
                    className="w-full p-3 text-xs font-mono border border-[#CFD5E0] rounded-xl text-[#18191F]"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500">
                      {csvBulkText.trim()
                        ? `${parseBulkCsvRecords(csvBulkText).length} valid row(s) detected`
                        : 'For TEACHER rows, column 5 is optional queue access (true/false).'}
                    </span>
                    <button
                      type="submit"
                      disabled={importingCsv}
                      className="crest-btn-primary h-9 px-4 rounded-xl text-white text-xs font-medium inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      {importingCsv ? 'Importing...' : 'Import Institutional Users'}
                    </button>
                  </div>
                </form>
              </div>
            </section>

            <section className="crest-box overflow-hidden">
              <div className="px-6 py-4 bg-[#F8F9FB] border-b border-[#E5E8EE] flex items-center justify-between">
                <h2 className="font-sans text-sm font-semibold text-[#18191F]">
                  Registered Accounts (<AnimatedCounter value={adminUsers.length} />)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E8EE] bg-[#F8F9FB] text-xs font-semibold text-slate-600">
                      <th className="py-3 px-6">Institutional ID</th>
                      <th className="py-3 px-4">Full Name</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Review Queue</th>
                      <th className="py-3 px-6">Cohort</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E8EE] text-sm">
                    {adminUsers.map((u, idx) => (
                      <motion.tr
                        key={u.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.24,
                          delay: Math.min(idx * 0.025, 0.24),
                          ease: EASE_OUT_EXPO,
                        }}
                        className="hover:bg-[#F5F7FF]/60 transition-colors"
                      >
                        <td className="py-3 px-6 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {u.institutionalId}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#18191F] whitespace-nowrap">
                          {u.fullName}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{u.email}</td>
                        <td className="py-3 px-4 text-xs font-semibold text-[#2E3FD1] whitespace-nowrap">
                          {u.role === 'TEACHER'
                            ? 'Faculty'
                            : u.role === 'ADMIN'
                              ? 'Admin'
                              : 'Student'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {u.role === 'TEACHER' ? (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.95 }}
                              disabled={togglingQueueId === u.id}
                              onClick={() => handleToggleReviewQueue(u)}
                              className={`h-7 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                                u.canReviewQueue
                                  ? 'bg-[#EEF2FF] border-[#2E3FD1]/40 text-[#2E3FD1] hover:bg-[#E0E7FF]'
                                  : 'bg-[#F8F9FB] border-[#CFD5E0] text-slate-600 hover:border-[#9FB0DE] hover:text-[#18191F]'
                              }`}
                            >
                              {togglingQueueId === u.id
                                ? 'Saving...'
                                : u.canReviewQueue
                                  ? 'Queue access on'
                                  : 'On-Duty only'}
                            </motion.button>
                          ) : u.role === 'ADMIN' ? (
                            <span className="text-xs text-slate-500">Always on</span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-6 text-xs text-slate-600 whitespace-nowrap">
                          {u.grade ? `${u.grade}-${u.section}` : 'Faculty / Governance'}
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </PageTransition>
        )}

        {/* TAB 4: PUBLISHED RECORDS & REVOCATION */}
        {activeTab === 'revocation' && (
          <PageTransition key="tab-revocation">
            <section className="crest-box overflow-hidden">
              <TopAccentLine delay={0.04} />
              <div className="px-6 py-4 bg-[#F8F9FB] border-b border-[#E5E8EE]">
                <h2 className="font-display text-lg font-semibold text-[#18191F]">
                  Published Portfolio Records & Justified Revocation
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Records are never hard-deleted. Revoking removes a record from public portfolios
                  and PDF exports while preserving permanent audit history.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E8EE] bg-[#F8F9FB] text-xs font-semibold text-slate-600">
                      <th className="py-3 px-6">Student</th>
                      <th className="py-3 px-4">Achievement & Provenance</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-6 text-right">Governance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E8EE] text-sm">
                    {publishedEntries.map((entry, idx) => (
                      <motion.tr
                        key={entry.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.28,
                          delay: Math.min(idx * 0.03, 0.3),
                          ease: EASE_OUT_EXPO,
                        }}
                        className="hover:bg-[#F5F7FF]/60 transition-colors"
                      >
                        <td className="py-3 px-6 whitespace-nowrap">
                          <p className="font-medium text-[#18191F]">{entry.studentName}</p>
                          <p className="font-mono text-xs text-slate-500">
                            {entry.studentRollNumber}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#18191F]">{entry.title}</p>
                          <p className="text-xs text-slate-500">
                            {entry.categoryName} · {entry.provenanceLabel}
                          </p>
                          {entry.revokedReason && (
                            <p className="text-xs text-[#B42318] mt-1">
                              Revoked: {entry.revokedReason}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {entry.eventDate}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                          {entry.isRevoked ? (
                            <span className="text-[#B42318]">Revoked</span>
                          ) : (
                            <span className="text-[#0F6E43]">Published</span>
                          )}
                        </td>
                        <td className="py-3 px-6 text-right whitespace-nowrap">
                          {!entry.isRevoked && (
                            <button
                              type="button"
                              onClick={() => {
                                setRevokeTarget(entry);
                                setRevokeReason('');
                              }}
                              className="px-3 py-1.5 rounded-xl border border-[#B42318] text-xs font-medium text-[#B42318] hover:bg-[#FEF3F2] inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <FileWarning className="w-3.5 h-3.5" aria-hidden="true" />
                              Revoke
                            </button>
                          )}
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </PageTransition>
        )}

        {/* TAB 5: IMMUTABLE AUDIT LOG */}
        {activeTab === 'audit' && (
          <PageTransition key="tab-audit">
            <section className="crest-box overflow-hidden">
              <TopAccentLine delay={0.04} />
              <div className="px-6 py-4 bg-[#F8F9FB] border-b border-[#E5E8EE] flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#18191F]">
                    Immutable Append-Only Audit Log
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Every OD confirmation, verification decision, reassignment, routing update, and
                    revocation is permanently recorded.
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-600 tabular-nums">
                  <AnimatedCounter value={auditLogs.length} /> events
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E8EE] bg-[#F8F9FB] text-xs font-semibold text-slate-600">
                      <th className="py-3 px-6">Timestamp</th>
                      <th className="py-3 px-4">Actor</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Entity</th>
                      <th className="py-3 px-6">Reason / State Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E8EE] text-xs">
                    {auditLogs.map((log, idx) => (
                      <motion.tr
                        key={log.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.28,
                          delay: Math.min(idx * 0.025, 0.3),
                          ease: EASE_OUT_EXPO,
                        }}
                        className="align-top hover:bg-[#F5F7FF]/60 transition-colors"
                      >
                        <td className="py-3 px-6 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                          {log.createdAt.replace('T', ' ').slice(0, 19)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-medium text-[#18191F]">{log.actorName}</span>
                          <span className="ml-1.5 text-slate-500">({log.actorRole})</span>
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-[#2E3FD1] whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                          {log.entityType}
                        </td>
                        <td className="py-3 px-6 text-slate-700 max-w-md">
                          {log.reason && <p className="font-medium text-[#18191F]">{log.reason}</p>}
                          <p className="font-mono text-[11px] text-slate-500 mt-0.5 break-all">
                            {JSON.stringify(log.newState)}
                          </p>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </PageTransition>
        )}
      </AnimatePresence>

      {/* Revocation Justification Modal */}
      <AnimatedModal
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        ariaLabel="Revoke Published Portfolio Record"
        maxWidth="max-w-md"
      >
        {revokeTarget && (
          <div>
            <TopAccentLine color="bg-[#B42318]" delay={0.04} />
            <div className="px-6 py-4 bg-[#F8F9FB] border-b border-[#E5E8EE] flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#18191F]">
                  Revoke Published Record
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {revokeTarget.studentName} · {revokeTarget.title}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setRevokeTarget(null)}
                className="p-1 text-slate-500 hover:text-[#18191F] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label
                  htmlFor="revoke-reason"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Mandatory Formal Revocation Reason (min. 10 characters)
                </label>
                <textarea
                  id="revoke-reason"
                  rows={4}
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="Document the administrative basis for revoking this published entry..."
                  className="w-full p-3 text-sm border border-[#CFD5E0] rounded-xl text-[#18191F]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRevokeTarget(null)}
                  className="px-4 py-2 text-xs font-medium border border-[#CFD5E0] rounded-xl text-[#18191F] hover:bg-[#F8F9FB] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={revoking}
                  onClick={handleRevoke}
                  className="px-4 py-2 text-xs font-medium bg-[#B42318] hover:bg-[#912018] text-white rounded-xl disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {revoking ? 'Revoking...' : 'Confirm Revocation'}
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatedModal>
    </div>
  );
}
