import crypto from 'crypto';
import { relations, sql } from 'drizzle-orm';
import {
  check,
  customType,
  index,
  integer,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core';

// ISO-8601 / SQLite datetime text column mapped to JS Date for seamless compatibility
const isoTimestamp = customType<{ data: Date; driverData: string }>({
  dataType() {
    return 'text';
  },
  toDriver(value: Date | string): string {
    return value instanceof Date ? value.toISOString() : value;
  },
  fromDriver(value: string): Date {
    // SQLite datetime('now') produces 'YYYY-MM-DD HH:MM:SS' (UTC); normalize to ISO
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
      return new Date(value.replace(' ', 'T') + 'Z');
    }
    return new Date(value);
  },
});

const uuidPrimaryKey = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const nowDefault = () => sql`(datetime('now'))`;

// 9.1 users
export const users = sqliteTable('users', {
  id: uuidPrimaryKey(),
  uid: text('uid').unique(),
  institutionalId: text('institutional_id').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  role: text('role', {
    enum: ['STUDENT', 'TEACHER', 'ADMIN', 'REVIEWER'],
  }).notNull(),
  avatarUrl: text('avatar_url'),
  portfolioTheme: text('portfolio_theme').notNull().default('executive-obsidian'),
  canReviewQueue: integer('can_review_queue', { mode: 'boolean' }).notNull().default(false),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  mfaEnabled: integer('mfa_enabled', { mode: 'boolean' }).notNull().default(false),
  createdAt: isoTimestamp('created_at').notNull().default(nowDefault()),
});

// 9.2 student_profiles
export const studentProfiles = sqliteTable('student_profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  rollNumber: text('roll_number').notNull().unique(),
  grade: text('grade').notNull(),
  section: text('section').notNull(),
  house: text('house'),
  academicFocus: text('academic_focus'),
  portraitUrl: text('portrait_url'),
  portfolioBio: text('portfolio_bio'),
  shareToken: text('share_token').unique(),
  shareEnabled: integer('share_enabled', { mode: 'boolean' }).notNull().default(false),
  enrollmentYear: integer('enrollment_year').notNull(),
});

// 9.3 academic_years
export const academicYears = sqliteTable('academic_years', {
  id: uuidPrimaryKey(),
  label: text('label').notNull().unique(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  isCurrent: integer('is_current', { mode: 'boolean' }).notNull().default(false),
});

// 9.4 achievement_categories
export const achievementCategories = sqliteTable('achievement_categories', {
  id: uuidPrimaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  iconKey: text('icon_key').notNull(),
  accentColor: text('accent_color').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
});

// 9.5 category_routing_matrix
export const categoryRoutingMatrix = sqliteTable('category_routing_matrix', {
  id: uuidPrimaryKey(),
  categoryId: text('category_id')
    .notNull()
    .references(() => achievementCategories.id, { onDelete: 'cascade' }),
  verifierId: text('verifier_id')
    .notNull()
    .references(() => users.id),
  isPrimary: integer('is_primary', { mode: 'boolean' }).notNull().default(true),
  departmentLabel: text('department_label').notNull(),
  createdAt: isoTimestamp('created_at').notNull().default(nowDefault()),
});

// 9.6 od_requests
export const odRequests = sqliteTable(
  'od_requests',
  {
    id: uuidPrimaryKey(),
    odCode: text('od_code').notNull().unique(),
    coordinatorId: text('coordinator_id')
      .notNull()
      .references(() => users.id),
    academicYearId: text('academic_year_id')
      .notNull()
      .references(() => academicYears.id),
    categoryId: text('category_id')
      .notNull()
      .references(() => achievementCategories.id),
    eventTitle: text('event_title').notNull(),
    eventType: text('event_type', {
      enum: ['EXTERNAL_EXAM', 'MUN', 'OLYMPIAD', 'COMPETITION', 'SPORTS', 'OTHER'],
    }).notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    venue: text('venue').notNull(),
    organizingBody: text('organizing_body').notNull(),
    escortingTeachers: text('escorting_teachers'),
    status: text('status', {
      enum: ['PENDING_EVENT', 'AWAITING_CONFIRMATION', 'CONFIRMED', 'CANCELLED'],
    })
      .notNull()
      .default('PENDING_EVENT'),
    principalApprovalStatus: text('principal_approval_status', {
      enum: ['PENDING', 'APPROVED', 'CHANGES_REQUESTED', 'REJECTED'],
    })
      .notNull()
      .default('PENDING'),
    principalDecisionNote: text('principal_decision_note'),
    principalDecidedByEmail: text('principal_decided_by_email'),
    principalDecidedAt: isoTimestamp('principal_decided_at'),
    principalExpiresAt: isoTimestamp('principal_expires_at'),
    postEventOutcome: text('post_event_outcome'),
    promptSentAt: isoTimestamp('prompt_sent_at'),
    confirmedAt: isoTimestamp('confirmed_at'),
    slaEscalated: integer('sla_escalated', { mode: 'boolean' }).notNull().default(false),
    createdAt: isoTimestamp('created_at').notNull().default(nowDefault()),
  },
  (table) => [index('idx_od_requests_status_end_date').on(table.status, table.endDate)]
);

// 9.7 od_roster_students
export const odRosterStudents = sqliteTable(
  'od_roster_students',
  {
    id: uuidPrimaryKey(),
    odRequestId: text('od_request_id')
      .notNull()
      .references(() => odRequests.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => users.id),
    attendanceStatus: text('attendance_status', {
      enum: ['STAGED', 'CONFIRMED', 'ABSENT'],
    })
      .notNull()
      .default('STAGED'),
    individualOutcome: text('individual_outcome'),
  },
  (table) => [
    unique('uq_od_roster_request_student').on(table.odRequestId, table.studentId),
  ]
);

// 9.8 external_achievements
export const externalAchievements = sqliteTable(
  'external_achievements',
  {
    id: uuidPrimaryKey(),
    studentId: text('student_id')
      .notNull()
      .references(() => users.id),
    academicYearId: text('academic_year_id')
      .notNull()
      .references(() => academicYears.id),
    categoryId: text('category_id')
      .notNull()
      .references(() => achievementCategories.id),
    assignedVerifierId: text('assigned_verifier_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    organizingBody: text('organizing_body').notNull(),
    achievementDate: text('achievement_date').notNull(),
    achievementLevel: text('achievement_level', {
      enum: ['INTERNATIONAL', 'NATIONAL', 'STATE', 'REGIONAL', 'DISTRICT', 'INTER_SCHOOL'],
    }).notNull(),
    awardPosition: text('award_position').notNull(),
    description: text('description'),
    evidenceFileKey: text('evidence_file_key'),
    evidenceMimeType: text('evidence_mime_type'),
    evidenceExternalUrl: text('evidence_external_url'),
    galleryUrls: text('gallery_urls', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default([]),
    status: text('status', {
      enum: ['PENDING_VERIFICATION', 'CLARIFICATION_REQUESTED', 'VERIFIED', 'REJECTED'],
    })
      .notNull()
      .default('PENDING_VERIFICATION'),
    verifierRemarks: text('verifier_remarks'),
    submittedAt: isoTimestamp('submitted_at').notNull().default(nowDefault()),
    reviewedAt: isoTimestamp('reviewed_at'),
  },
  (table) => [
    index('idx_ext_ach_verifier_status_submitted').on(
      table.assignedVerifierId,
      table.status,
      table.submittedAt
    ),
  ]
);

// 9.9 portfolio_entries
export const portfolioEntries = sqliteTable(
  'portfolio_entries',
  {
    id: uuidPrimaryKey(),
    studentId: text('student_id')
      .notNull()
      .references(() => users.id),
    academicYearId: text('academic_year_id')
      .notNull()
      .references(() => academicYears.id),
    categoryId: text('category_id')
      .notNull()
      .references(() => achievementCategories.id),
    sourceType: text('source_type', {
      enum: ['SCHOOL_OD', 'EXTERNAL_VERIFIED'],
    }).notNull(),
    odRequestId: text('od_request_id').references(() => odRequests.id),
    externalAchievementId: text('external_achievement_id').references(
      () => externalAchievements.id
    ),
    title: text('title').notNull(),
    achievementLevel: text('achievement_level', {
      enum: ['INTERNATIONAL', 'NATIONAL', 'STATE', 'REGIONAL', 'DISTRICT', 'INTER_SCHOOL'],
    }).notNull(),
    outcomeSummary: text('outcome_summary'),
    eventDate: text('event_date').notNull(),
    verifierId: text('verifier_id')
      .notNull()
      .references(() => users.id),
    provenanceLabel: text('provenance_label').notNull(),
    galleryUrls: text('gallery_urls', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default([]),
    verificationTimestamp: isoTimestamp('verification_timestamp')
      .notNull()
      .default(nowDefault()),
    isRevoked: integer('is_revoked', { mode: 'boolean' }).notNull().default(false),
    revokedReason: text('revoked_reason'),
    revokedBy: text('revoked_by').references(() => users.id),
  },
  (table) => [
    index('idx_portfolio_student_year_cat').on(
      table.studentId,
      table.academicYearId,
      table.categoryId
    ),
    check('chk_no_self_verification', sql`${table.verifierId} <> ${table.studentId}`),
  ]
);

// 9.10 notifications
export const notifications = sqliteTable('notifications', {
  id: uuidPrimaryKey(),
  recipientId: text('recipient_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  type: text('type', {
    enum: [
      'OD_CONFIRMATION_PROMPT',
      'OD_SLA_REMINDER',
      'VERIFICATION_ASSIGNED',
      'PORTFOLIO_UPDATED',
      'CLARIFICATION_REQUESTED',
      'ACHIEVEMENT_REJECTED',
    ],
  }).notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  referenceType: text('reference_type'),
  referenceId: text('reference_id'),
  isRead: integer('is_read', { mode: 'boolean' }).notNull().default(false),
  createdAt: isoTimestamp('created_at').notNull().default(nowDefault()),
});

// 9.11 audit_logs (Immutable Append-Only)
export const auditLogs = sqliteTable('audit_logs', {
  id: uuidPrimaryKey(),
  actorId: text('actor_id')
    .notNull()
    .references(() => users.id),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  previousState: text('previous_state', { mode: 'json' }).$type<unknown>(),
  newState: text('new_state', { mode: 'json' }).$type<unknown>().notNull(),
  reason: text('reason'),
  ipAddress: text('ip_address'),
  createdAt: isoTimestamp('created_at').notNull().default(nowDefault()),
});

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  studentProfile: one(studentProfiles, {
    fields: [users.id],
    references: [studentProfiles.userId],
  }),
  portfolioEntries: many(portfolioEntries),
  notifications: many(notifications),
}));

export const studentProfilesRelations = relations(studentProfiles, ({ one }) => ({
  user: one(users, {
    fields: [studentProfiles.userId],
    references: [users.id],
  }),
}));

export const odRequestsRelations = relations(odRequests, ({ one, many }) => ({
  coordinator: one(users, {
    fields: [odRequests.coordinatorId],
    references: [users.id],
  }),
  academicYear: one(academicYears, {
    fields: [odRequests.academicYearId],
    references: [academicYears.id],
  }),
  category: one(achievementCategories, {
    fields: [odRequests.categoryId],
    references: [achievementCategories.id],
  }),
  roster: many(odRosterStudents),
}));

export const odRosterStudentsRelations = relations(odRosterStudents, ({ one }) => ({
  odRequest: one(odRequests, {
    fields: [odRosterStudents.odRequestId],
    references: [odRequests.id],
  }),
  student: one(users, {
    fields: [odRosterStudents.studentId],
    references: [users.id],
  }),
}));
