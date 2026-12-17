import type {
  AchievementLevel,
  OdStatus,
  PortfolioSourceType,
  UserRole,
} from '../types/crest.ts';

export const ACHIEVEMENT_LEVEL_LABELS: Record<AchievementLevel, string> = {
  INTERNATIONAL: 'International',
  NATIONAL: 'National',
  STATE: 'State',
  REGIONAL: 'Regional',
  DISTRICT: 'District',
  INTER_SCHOOL: 'Inter-School',
};

export const OD_EVENT_TYPE_LABELS: Record<string, string> = {
  EXTERNAL_EXAM: 'External Exam',
  MUN: 'Model UN',
  OLYMPIAD: 'Olympiad',
  COMPETITION: 'Competition',
  SPORTS: 'Sports',
  OTHER: 'Other Institutional Event',
};

export interface ExistingOdAssignment {
  odCode: string;
  eventTitle: string;
  status: OdStatus;
  studentId: string;
  studentName?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export interface OdOverlapConflict {
  studentId: string;
  studentName?: string;
  conflictingOdCode: string;
  conflictingEventTitle: string;
  conflictingStartDate: string;
  conflictingEndDate: string;
}

/**
 * RULE-OD-03: Detect overlapping date ranges for any student across non-cancelled OD requests.
 */
export function detectOdOverlaps(
  existingAssignments: ExistingOdAssignment[],
  candidateStudentIds: string[],
  startDate: string,
  endDate: string
): OdOverlapConflict[] {
  if (!startDate || !endDate || startDate > endDate) {
    return [];
  }
  const candidateSet = new Set(candidateStudentIds);
  const conflicts: OdOverlapConflict[] = [];

  for (const row of existingAssignments) {
    if (row.status === 'CANCELLED') continue;
    if (!candidateSet.has(row.studentId)) continue;
    // Closed interval overlap: A.start <= B.end && B.start <= A.end
    if (row.startDate <= endDate && startDate <= row.endDate) {
      conflicts.push({
        studentId: row.studentId,
        studentName: row.studentName,
        conflictingOdCode: row.odCode,
        conflictingEventTitle: row.eventTitle,
        conflictingStartDate: row.startDate,
        conflictingEndDate: row.endDate,
      });
    }
  }
  return conflicts;
}

export interface RoutingRule {
  categoryId: string;
  verifierId: string;
  isPrimary: boolean;
  departmentLabel: string;
  verifierActive?: boolean;
}

/**
 * FR-EXT-04, RULE-EXT-02, RULE-ACC-03:
 * Deterministically assign primary verifier for category, falling back to backup
 * if primary is inactive or matches submitterUserId.
 */
export function resolveVerifierForCategory(
  routingRules: RoutingRule[],
  categoryId: string,
  submitterUserId: string
): { verifierId: string; departmentLabel: string; usedBackup: boolean } | null {
  const matching = routingRules.filter(
    (r) =>
      r.categoryId === categoryId &&
      r.verifierId !== submitterUserId &&
      r.verifierActive !== false
  );

  const primary = matching.find((r) => r.isPrimary);
  if (primary) {
    return {
      verifierId: primary.verifierId,
      departmentLabel: primary.departmentLabel,
      usedBackup: false,
    };
  }

  const backup = matching.find((r) => !r.isPrimary);
  if (backup) {
    return {
      verifierId: backup.verifierId,
      departmentLabel: backup.departmentLabel,
      usedBackup: true,
    };
  }

  return null;
}

/**
 * RULE-ACC-02 & RULE-ACC-03: Only Faculty (TEACHER) or ADMIN may verify,
 * and self-verification is strictly forbidden.
 */
export function canVerifySubmission(
  verifierId: string,
  studentId: string,
  verifierRole: UserRole
): { allowed: boolean; code?: string; reason?: string } {
  if (verifierRole !== 'TEACHER' && verifierRole !== 'ADMIN') {
    return {
      allowed: false,
      code: 'FACULTY_ROLE_REQUIRED',
      reason: 'Only faculty verifiers or school administrators can verify achievements.',
    };
  }
  if (verifierId === studentId) {
    return {
      allowed: false,
      code: 'SELF_VERIFICATION_FORBIDDEN',
      reason: 'Self-verification is prohibited by institutional governance policy.',
    };
  }
  return { allowed: true };
}

/**
 * Validates and sanitizes an external documentary evidence URL.
 * Blocks javascript:, data:, file:, vbscript: and malformed URLs.
 */
export function sanitizeExternalUrl(rawUrl: string | null | undefined): {
  valid: boolean;
  normalized: string | null;
  error?: string;
} {
  if (!rawUrl || !rawUrl.trim()) {
    return { valid: true, normalized: null };
  }
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        normalized: null,
        error: 'Evidence URL must use https:// or http:// protocol.',
      };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return {
        valid: false,
        normalized: null,
        error: 'Evidence URL must point to a valid public domain.',
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return {
      valid: false,
      normalized: null,
      error: 'Please enter a valid official result URL (e.g., https://organization.org/results).',
    };
  }
}

export interface ExternalSubmissionValidationInput {
  title: string;
  organizingBody: string;
  achievementDate: string;
  achievementLevel: string;
  awardPosition: string;
  categoryId: string;
  hasEvidenceFile: boolean;
  evidenceExternalUrl?: string | null;
}

const VALID_LEVELS = new Set<string>([
  'INTERNATIONAL',
  'NATIONAL',
  'STATE',
  'REGIONAL',
  'DISTRICT',
  'INTER_SCHOOL',
]);

/**
 * RULE-EXT-01: Validates all mandatory fields and ensures documentary proof
 * (uploaded file OR valid external URL) is present.
 */
export function validateExternalSubmission(
  input: ExternalSubmissionValidationInput
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!input.title || input.title.trim().length < 3) {
    errors.push('Achievement title must be at least 3 characters.');
  }
  if (!input.organizingBody || input.organizingBody.trim().length < 2) {
    errors.push('Organizing body is required.');
  }
  if (!input.achievementDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.achievementDate)) {
    errors.push('Achievement date must be in YYYY-MM-DD format.');
  }
  if (!VALID_LEVELS.has(input.achievementLevel)) {
    errors.push('Please select a valid achievement level.');
  }
  if (!input.awardPosition || input.awardPosition.trim().length < 2) {
    errors.push('Award or position earned is required.');
  }
  if (!input.categoryId || !input.categoryId.trim()) {
    errors.push('Achievement category is required for faculty routing.');
  }

  const urlCheck = sanitizeExternalUrl(input.evidenceExternalUrl);
  if (!urlCheck.valid && urlCheck.error) {
    errors.push(urlCheck.error);
  }

  if (!input.hasEvidenceFile && !urlCheck.normalized) {
    errors.push(
      'Documentary evidence is mandatory: upload a PDF/JPG/PNG certificate or provide an official result URL.'
    );
  }

  return { valid: errors.length === 0, errors };
}

/**
 * RULE-AUD-02: Clarification requests and rejections require mandatory remarks.
 */
export function validateVerificationDecision(input: {
  action: 'APPROVE' | 'CLARIFY' | 'REJECT';
  remarks?: string | null;
}): { valid: boolean; error?: string } {
  if (input.action === 'CLARIFY' || input.action === 'REJECT') {
    const trimmed = (input.remarks ?? '').trim();
    if (trimmed.length < 10) {
      return {
        valid: false,
        error:
          input.action === 'CLARIFY'
            ? 'Clarification remarks are mandatory (minimum 10 characters) so the student knows what to update.'
            : 'A formal rejection reason is mandatory (minimum 10 characters) for the institutional audit log.',
      };
    }
  }
  return { valid: true };
}

export interface RosterStudentLookup {
  userId: string;
  rollNumber: string;
  email: string;
  fullName: string;
}

/**
 * BulkRosterSelector CSV / Roll Number paste parser.
 * Splits by comma, newline, semicolon, or tab and matches by rollNumber or email (case-insensitive).
 */
export function parseBulkRosterInput(
  rawText: string,
  directory: RosterStudentLookup[]
): { matchedIds: string[]; unmatchedTokens: string[] } {
  const tokens = rawText
    .split(/[\n,;\t]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const byRoll = new Map<string, string>();
  const byEmail = new Map<string, string>();
  for (const student of directory) {
    byRoll.set(student.rollNumber.toLowerCase(), student.userId);
    byEmail.set(student.email.toLowerCase(), student.userId);
  }

  const matchedSet = new Set<string>();
  const unmatchedTokens: string[] = [];

  for (const token of tokens) {
    const normalized = token.toLowerCase();
    // Skip obvious CSV header tokens
    if (normalized === 'roll_number' || normalized === 'roll no' || normalized === 'email') {
      continue;
    }
    const found = byRoll.get(normalized) ?? byEmail.get(normalized);
    if (found) {
      matchedSet.add(found);
    } else {
      unmatchedTokens.push(token);
    }
  }

  return {
    matchedIds: Array.from(matchedSet),
    unmatchedTokens,
  };
}

export interface SchedulableOdRecord {
  id: string;
  status: OdStatus;
  endDate: string; // YYYY-MM-DD
  promptSentAt: Date | null;
  slaEscalated: boolean;
}

/**
 * FR-OD-04 & FR-OD-07: Pure scheduler transition evaluator.
 * - PENDING_EVENT with endDate <= currentDate -> transition to AWAITING_CONFIRMATION
 * - AWAITING_CONFIRMATION where elapsed time since promptSentAt (or endDate end-of-day) > 48h -> flag slaEscalated
 */
export function evaluateOdSchedulerTransitions(
  records: SchedulableOdRecord[],
  now: Date
): {
  toAwaitConfirmationIds: string[];
  toEscalateSlaIds: string[];
} {
  const todayIso = now.toISOString().slice(0, 10);
  const toAwaitConfirmationIds: string[] = [];
  const toEscalateSlaIds: string[] = [];
  const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

  for (const rec of records) {
    if (rec.status === 'PENDING_EVENT' && rec.endDate <= todayIso) {
      toAwaitConfirmationIds.push(rec.id);
    } else if (rec.status === 'AWAITING_CONFIRMATION' && !rec.slaEscalated) {
      const referenceTime =
        rec.promptSentAt ?? new Date(`${rec.endDate}T23:59:59.000Z`);
      if (now.getTime() - referenceTime.getTime() >= FORTY_EIGHT_HOURS_MS) {
        toEscalateSlaIds.push(rec.id);
      }
    }
  }

  return { toAwaitConfirmationIds, toEscalateSlaIds };
}

export function formatProvenanceLabel(
  sourceType: PortfolioSourceType,
  detail: string
): string {
  if (sourceType === 'SCHOOL_OD') {
    return `Confirmed via School ${detail}`;
  }
  return `Verified by ${detail}`;
}
