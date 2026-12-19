import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canVerifySubmission,
  detectOdOverlaps,
  evaluateOdSchedulerTransitions,
  formatProvenanceLabel,
  parseBulkRosterInput,
  resolveVerifierForCategory,
  sanitizeExternalUrl,
  validateExternalSubmission,
  validateVerificationDecision,
} from './rules';

test('RULE-OD-03: detectOdOverlaps catches overlapping student dates and ignores cancelled ODs', () => {
  const existing = [
    {
      odCode: 'OD #1042',
      eventTitle: 'National Olympiad',
      status: 'CONFIRMED' as const,
      studentId: 'stu-1',
      studentName: 'Aanya Sharma',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
    },
    {
      odCode: 'OD #1043',
      eventTitle: 'Cancelled Event',
      status: 'CANCELLED' as const,
      studentId: 'stu-2',
      studentName: 'Rohan Kulkarni',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
    },
  ];

  const overlap = detectOdOverlaps(existing, ['stu-1', 'stu-2'], '2026-11-12', '2026-11-14');
  assert.equal(overlap.length, 1);
  assert.equal(overlap[0].studentId, 'stu-1');
  assert.equal(overlap[0].conflictingOdCode, 'OD #1042');

  const noOverlap = detectOdOverlaps(existing, ['stu-1'], '2026-11-13', '2026-11-15');
  assert.equal(noOverlap.length, 0);
});

test('FR-EXT-04 & RULE-ACC-03: resolveVerifierForCategory routes to primary and falls back to backup on conflict', () => {
  const rules = [
    {
      categoryId: 'cat-sci',
      verifierId: 'fac-1',
      isPrimary: true,
      departmentLabel: 'Dept. of Sciences',
      verifierActive: true,
    },
    {
      categoryId: 'cat-sci',
      verifierId: 'fac-2',
      isPrimary: false,
      departmentLabel: 'Academic Dean Office',
      verifierActive: true,
    },
  ];

  const normal = resolveVerifierForCategory(rules, 'cat-sci', 'stu-1');
  assert.deepEqual(normal, {
    verifierId: 'fac-1',
    departmentLabel: 'Dept. of Sciences',
    usedBackup: false,
  });

  // If primary verifier matches submitter, must deterministically fall back to backup
  const fallback = resolveVerifierForCategory(rules, 'cat-sci', 'fac-1');
  assert.deepEqual(fallback, {
    verifierId: 'fac-2',
    departmentLabel: 'Academic Dean Office',
    usedBackup: true,
  });
});

test('RULE-ACC-02 & RULE-ACC-03: canVerifySubmission blocks students and self-verification', () => {
  const studentAttempt = canVerifySubmission('u-1', 'u-2', 'STUDENT');
  assert.equal(studentAttempt.allowed, false);
  assert.equal(studentAttempt.code, 'FACULTY_ROLE_REQUIRED');

  const selfAttempt = canVerifySubmission('u-1', 'u-1', 'TEACHER');
  assert.equal(selfAttempt.allowed, false);
  assert.equal(selfAttempt.code, 'SELF_VERIFICATION_FORBIDDEN');

  const validTeacher = canVerifySubmission('fac-1', 'stu-1', 'TEACHER');
  assert.equal(validTeacher.allowed, true);
});

test('RULE-EXT-01 & XSS protection: sanitizeExternalUrl blocks unsafe schemes while evidence is optional', () => {
  const jsUrl = sanitizeExternalUrl('javascript:alert(1)');
  assert.equal(jsUrl.valid, false);

  const dataUrl = sanitizeExternalUrl('data:text/html,<h1>x</h1>');
  assert.equal(dataUrl.valid, false);

  const okUrl = sanitizeExternalUrl('https://olympiad.org/results/2026');
  assert.equal(okUrl.valid, true);
  assert.equal(okUrl.normalized, 'https://olympiad.org/results/2026');

  const withoutEvidence = validateExternalSubmission({
    title: 'Math Olympiad',
    organizingBody: 'National Math Society',
    achievementDate: '2026-10-01',
    achievementLevel: 'NATIONAL',
    awardPosition: 'Gold Medal',
    categoryId: 'cat-1',
    hasEvidenceFile: false,
    evidenceExternalUrl: '',
  });
  assert.equal(withoutEvidence.valid, true);

  const withUnsafeUrl = validateExternalSubmission({
    title: 'Math Olympiad',
    organizingBody: 'National Math Society',
    achievementDate: '2026-10-01',
    achievementLevel: 'NATIONAL',
    awardPosition: 'Gold Medal',
    categoryId: 'cat-1',
    hasEvidenceFile: false,
    evidenceExternalUrl: 'javascript:alert(1)',
  });
  assert.equal(withUnsafeUrl.valid, false);

  const withUrl = validateExternalSubmission({
    title: 'Math Olympiad',
    organizingBody: 'National Math Society',
    achievementDate: '2026-10-01',
    achievementLevel: 'NATIONAL',
    awardPosition: 'Gold Medal',
    categoryId: 'cat-1',
    hasEvidenceFile: false,
    evidenceExternalUrl: 'https://olympiad.org/results/2026',
  });
  assert.equal(withUrl.valid, true);
});

test('RULE-AUD-02: validateVerificationDecision requires mandatory remarks for CLARIFY and REJECT', () => {
  assert.equal(validateVerificationDecision({ action: 'APPROVE' }).valid, true);
  assert.equal(validateVerificationDecision({ action: 'CLARIFY', remarks: 'short' }).valid, false);
  assert.equal(
    validateVerificationDecision({
      action: 'CLARIFY',
      remarks: 'Please upload the signed certificate from the organizer.',
    }).valid,
    true
  );
  assert.equal(validateVerificationDecision({ action: 'REJECT', remarks: '' }).valid, false);
});

test('BulkRosterSelector: parseBulkRosterInput matches roll numbers and reports unknown tokens', () => {
  const dir = [
    { userId: 'u1', rollNumber: 'CS-2026-0412', email: 'aanya@school.edu', fullName: 'Aanya' },
    { userId: 'u2', rollNumber: 'CS-2026-0415', email: 'rohan@school.edu', fullName: 'Rohan' },
  ];
  const parsed = parseBulkRosterInput('roll_number\nCS-2026-0412, cs-2026-0415\nINVALID-99', dir);
  assert.deepEqual(parsed.matchedIds, ['u1', 'u2']);
  assert.deepEqual(parsed.unmatchedTokens, ['INVALID-99']);
});

test('FR-OD-04 & FR-OD-07: evaluateOdSchedulerTransitions prompts ended events and escalates >48h overdue ODs', () => {
  const now = new Date('2026-12-03T12:00:00.000Z');
  const records = [
    {
      id: 'od-ended',
      status: 'PENDING_EVENT' as const,
      endDate: '2026-12-02',
      promptSentAt: null,
      slaEscalated: false,
    },
    {
      id: 'od-future',
      status: 'PENDING_EVENT' as const,
      endDate: '2026-12-10',
      promptSentAt: null,
      slaEscalated: false,
    },
    {
      id: 'od-overdue',
      status: 'AWAITING_CONFIRMATION' as const,
      endDate: '2026-11-29',
      promptSentAt: new Date('2026-11-30T10:00:00.000Z'),
      slaEscalated: false,
    },
    {
      id: 'od-recent-awaiting',
      status: 'AWAITING_CONFIRMATION' as const,
      endDate: '2026-12-02',
      promptSentAt: new Date('2026-12-02T18:00:00.000Z'),
      slaEscalated: false,
    },
  ];

  const result = evaluateOdSchedulerTransitions(records, now);
  assert.deepEqual(result.toAwaitConfirmationIds, ['od-ended']);
  assert.deepEqual(result.toEscalateSlaIds, ['od-overdue']);
  assert.equal(formatProvenanceLabel('SCHOOL_OD', 'OD #1042'), 'Confirmed via School OD #1042');
});
