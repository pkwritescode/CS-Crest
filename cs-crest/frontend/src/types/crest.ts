export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN' | 'REVIEWER';

export type OdEventType =
  | 'EXTERNAL_EXAM'
  | 'MUN'
  | 'OLYMPIAD'
  | 'COMPETITION'
  | 'SPORTS'
  | 'OTHER';

export type OdStatus =
  | 'PENDING_EVENT'
  | 'AWAITING_CONFIRMATION'
  | 'CONFIRMED'
  | 'CANCELLED';

export type PrincipalApprovalStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'CHANGES_REQUESTED'
  | 'REJECTED';

export type OdAttendanceStatus = 'STAGED' | 'CONFIRMED' | 'ABSENT';

export type AchievementLevel =
  | 'INTERNATIONAL'
  | 'NATIONAL'
  | 'STATE'
  | 'REGIONAL'
  | 'DISTRICT'
  | 'INTER_SCHOOL';

export type ExternalAchievementStatus =
  | 'PENDING_VERIFICATION'
  | 'CLARIFICATION_REQUESTED'
  | 'VERIFIED'
  | 'REJECTED';

export type PortfolioSourceType = 'SCHOOL_OD' | 'EXTERNAL_VERIFIED';

export type NotificationType =
  | 'OD_CONFIRMATION_PROMPT'
  | 'OD_SLA_REMINDER'
  | 'VERIFICATION_ASSIGNED'
  | 'PORTFOLIO_UPDATED'
  | 'CLARIFICATION_REQUESTED'
  | 'ACHIEVEMENT_REJECTED';

export interface AuthUser {
  id: string;
  institutionalId: string;
  email: string;
  fullName: string;
  role: UserRole;
  avatarUrl: string | null;
  portfolioTheme: string;
  canReviewQueue: boolean;
  mfaEnabled: boolean;
  studentProfile?: {
    rollNumber: string;
    grade: string;
    section: string;
    house: string | null;
    academicFocus: string | null;
    portraitUrl: string | null;
    portfolioBio: string | null;
    enrollmentYear: number;
  } | null;
}

export interface AcademicYearItem {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  iconKey: string;
  accentColor: string;
  isActive: boolean;
  primaryVerifier?: {
    id: string;
    fullName: string;
    departmentLabel: string;
  } | null;
}

export interface StudentPortfolioHeader {
  userId: string;
  fullName: string;
  email: string;
  institutionalId: string;
  rollNumber: string;
  grade: string;
  section: string;
  house: string | null;
  academicFocus: string | null;
  portraitUrl: string | null;
  portfolioBio: string | null;
  portfolioTheme: string;
  enrollmentYear: number;
  verifiedCount: number;
  schoolOdCount: number;
  externalVerifiedCount: number;
  pendingCount?: number;
  shareToken?: string | null;
  shareEnabled?: boolean;
}

export interface PortfolioEntryItem {
  id: string;
  studentId: string;
  academicYearId: string;
  academicYearLabel: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  categoryAccent: string;
  sourceType: PortfolioSourceType;
  odRequestId: string | null;
  externalAchievementId: string | null;
  title: string;
  achievementLevel: AchievementLevel;
  outcomeSummary: string | null;
  eventDate: string;
  verifierId: string;
  verifierName: string;
  provenanceLabel: string;
  verificationTimestamp: string;
  isRevoked: boolean;
  revokedReason: string | null;
  galleryUrls: string[];
}

export interface PublicPortfolioPayload {
  header: {
    fullName: string;
    rollNumber: string;
    grade: string;
    section: string;
    house: string | null;
    academicFocus: string | null;
    portraitUrl: string | null;
    portfolioBio: string | null;
    portfolioTheme: string;
    enrollmentYear: number;
    verifiedCount: number;
    schoolOdCount: number;
    externalVerifiedCount: number;
  };
  entries: Array<{
    id: string;
    academicYearLabel: string;
    categoryId: string;
    categoryName: string;
    categorySlug: string;
    categoryAccent: string;
    sourceType: PortfolioSourceType;
    title: string;
    achievementLevel: AchievementLevel;
    outcomeSummary: string | null;
    eventDate: string;
    verifierName: string;
    provenanceLabel: string;
    verificationTimestamp: string;
    galleryUrls: string[];
  }>;
}

export interface ExternalSubmissionItem {
  id: string;
  studentId: string;
  studentName?: string;
  studentRollNumber?: string;
  studentGrade?: string;
  studentSection?: string;
  academicYearId: string;
  academicYearLabel?: string;
  categoryId: string;
  categoryName: string;
  assignedVerifierId: string;
  assignedVerifierName: string;
  title: string;
  organizingBody: string;
  achievementDate: string;
  achievementLevel: AchievementLevel;
  awardPosition: string;
  description: string | null;
  evidenceFileKey: string | null;
  evidenceMimeType: string | null;
  evidenceExternalUrl: string | null;
  status: ExternalAchievementStatus;
  verifierRemarks: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}

export interface OdRosterMember {
  id: string;
  studentId: string;
  fullName: string;
  rollNumber: string;
  grade: string;
  section: string;
  attendanceStatus: OdAttendanceStatus;
  individualOutcome: string | null;
}

export interface OdRequestItem {
  id: string;
  odCode: string;
  coordinatorId: string;
  coordinatorName: string;
  academicYearId: string;
  academicYearLabel: string;
  categoryId: string;
  categoryName: string;
  eventTitle: string;
  eventType: OdEventType;
  startDate: string;
  endDate: string;
  venue: string;
  organizingBody: string;
  escortingTeachers: string | null;
  status: OdStatus;
  principalApprovalStatus: PrincipalApprovalStatus;
  principalDecisionNote: string | null;
  principalDecidedByEmail: string | null;
  principalDecidedAt: string | null;
  principalExpiresAt: string | null;
  postEventOutcome: string | null;
  promptSentAt: string | null;
  confirmedAt: string | null;
  slaEscalated: boolean;
  createdAt: string;
  roster: OdRosterMember[];
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  referenceType: string | null;
  referenceId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface DirectoryStudentItem {
  userId: string;
  fullName: string;
  email: string;
  rollNumber: string;
  grade: string;
  section: string;
  house: string | null;
  academicFocus: string | null;
  enrollmentYear: number;
  verifiedCount: number;
}

export interface AuditLogItem {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  previousState: Record<string, unknown> | null;
  newState: Record<string, unknown>;
  reason: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface RoutingMatrixRow {
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  primaryVerifierId: string | null;
  primaryVerifierName: string | null;
  departmentLabel: string;
  backupVerifierIds: string[];
  backupVerifiers: Array<{ id: string; fullName: string }>;
}

export interface AdminAnalyticsPayload {
  summary: {
    totalStudents: number;
    totalVerifiedEntries: number;
    pendingVerifications: number;
    awaitingOdConfirmations: number;
    overdueOdSlaCount: number;
    revokedEntriesCount: number;
  };
  overdueOds: Array<{
    id: string;
    odCode: string;
    eventTitle: string;
    coordinatorName: string;
    endDate: string;
    promptSentAt: string | null;
    hoursOverdue: number;
    studentCount: number;
  }>;
  categoryBreakdown: Array<{
    categoryId: string;
    categoryName: string;
    verifiedCount: number;
    pendingCount: number;
  }>;
  gradeBreakdown: Array<{
    grade: string;
    studentCount: number;
    verifiedCount: number;
  }>;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
  };
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}
