import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// Enums aligned with TRD Section 9
export const userRoleEnum = pgEnum('user_role', [
  'STUDENT',
  'TEACHER',
  'ADMIN',
  'REVIEWER',
]);

export const odEventTypeEnum = pgEnum('od_event_type', [
  'EXTERNAL_EXAM',
  'MUN',
  'OLYMPIAD',
  'COMPETITION',
  'SPORTS',
  'OTHER',
]);

export const odStatusEnum = pgEnum('od_status', [
  'PENDING_EVENT',
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'CANCELLED',
]);

export const odAttendanceEnum = pgEnum('od_attendance_status', [
  'STAGED',
  'CONFIRMED',
  'ABSENT',
]);

export const achievementLevelEnum = pgEnum('achievement_level', [
  'INTERNATIONAL',
  'NATIONAL',
  'STATE',
  'REGIONAL',
  'DISTRICT',
  'INTER_SCHOOL',
]);

export const externalStatusEnum = pgEnum('external_achievement_status', [
  'PENDING_VERIFICATION',
  'CLARIFICATION_REQUESTED',
  'VERIFIED',
  'REJECTED',
]);

export const portfolioSourceEnum = pgEnum('portfolio_source_type', [
  'SCHOOL_OD',
  'EXTERNAL_VERIFIED',
]);

export const notificationTypeEnum = pgEnum('notification_type', [
  'OD_CONFIRMATION_PROMPT',
  'OD_SLA_REMINDER',
  'VERIFICATION_ASSIGNED',
  'PORTFOLIO_UPDATED',
  'CLARIFICATION_REQUESTED',
  'ACHIEVEMENT_REJECTED',
]);

// 9.1 users
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').unique(), // Firebase Auth UID linked on Google sign-in
  institutionalId: varchar('institutional_id', { length: 50 }).notNull().unique(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  fullName: varchar('full_name', { length: 150 }).notNull(),
  role: userRoleEnum('role').notNull(),
  avatarUrl: text('avatar_url'),
  portfolioTheme: varchar('portfolio_theme', { length: 50 }).notNull().default('executive-obsidian'),
  canReviewQueue: boolean('can_review_queue').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  mfaEnabled: boolean('mfa_enabled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 9.2 student_profiles
export const studentProfiles = pgTable('student_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  rollNumber: varchar('roll_number', { length: 50 }).notNull().unique(),
  grade: varchar('grade', { length: 20 }).notNull(),
  section: varchar('section', { length: 10 }).notNull(),
  house: varchar('house', { length: 50 }),
  academicFocus: varchar('academic_focus', { length: 255 }),
  portraitUrl: text('portrait_url'),
  portfolioBio: text('portfolio_bio'),
  shareToken: text('share_token').unique(),
  shareEnabled: boolean('share_enabled').notNull().default(false),
  enrollmentYear: integer('enrollment_year').notNull(),
});

// 9.3 academic_years
export const academicYears = pgTable('academic_years', {
  id: uuid('id').defaultRandom().primaryKey(),
  label: varchar('label', { length: 20 }).notNull().unique(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  isCurrent: boolean('is_current').notNull().default(false),
});

// 9.4 achievement_categories
export const achievementCategories = pgTable('achievement_categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  slug: varchar('slug', { length: 100 }).notNull().unique(),
  iconKey: varchar('icon_key', { length: 50 }).notNull(),
  accentColor: varchar('accent_color', { length: 20 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
});

// 9.5 category_routing_matrix
export const categoryRoutingMatrix = pgTable('category_routing_matrix', {
  id: uuid('id').defaultRandom().primaryKey(),
  categoryId: uuid('category_id')
    .notNull()
    .references(() => achievementCategories.id, { onDelete: 'cascade' }),
  verifierId: uuid('verifier_id')
    .notNull()
    .references(() => users.id),
  isPrimary: boolean('is_primary').notNull().default(true),
  departmentLabel: varchar('department_label', { length: 120 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 9.6 od_requests
export const odRequests = pgTable(
  'od_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    odCode: varchar('od_code', { length: 20 }).notNull().unique(),
    coordinatorId: uuid('coordinator_id')
      .notNull()
      .references(() => users.id),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => achievementCategories.id),
    eventTitle: varchar('event_title', { length: 255 }).notNull(),
    eventType: odEventTypeEnum('event_type').notNull(),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    venue: varchar('venue', { length: 255 }).notNull(),
    organizingBody: varchar('organizing_body', { length: 255 }).notNull(),
    escortingTeachers: text('escorting_teachers'),
    status: odStatusEnum('status').notNull().default('PENDING_EVENT'),
    postEventOutcome: text('post_event_outcome'),
    promptSentAt: timestamp('prompt_sent_at', { withTimezone: true }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    slaEscalated: boolean('sla_escalated').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_od_requests_status_end_date').on(table.status, table.endDate),
  ]
);

// 9.7 od_roster_students
export const odRosterStudents = pgTable(
  'od_roster_students',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    odRequestId: uuid('od_request_id')
      .notNull()
      .references(() => odRequests.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => users.id),
    attendanceStatus: odAttendanceEnum('attendance_status').notNull().default('STAGED'),
    individualOutcome: varchar('individual_outcome', { length: 255 }),
  },
  (table) => [
    unique('uq_od_roster_request_student').on(table.odRequestId, table.studentId),
  ]
);

// 9.8 external_achievements
export const externalAchievements = pgTable(
  'external_achievements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => users.id),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => achievementCategories.id),
    assignedVerifierId: uuid('assigned_verifier_id')
      .notNull()
      .references(() => users.id),
    title: varchar('title', { length: 255 }).notNull(),
    organizingBody: varchar('organizing_body', { length: 255 }).notNull(),
    achievementDate: date('achievement_date').notNull(),
    achievementLevel: achievementLevelEnum('achievement_level').notNull(),
    awardPosition: varchar('award_position', { length: 150 }).notNull(),
    description: text('description'),
    evidenceFileKey: text('evidence_file_key'),
    evidenceMimeType: varchar('evidence_mime_type', { length: 100 }),
    evidenceExternalUrl: text('evidence_external_url'),
    galleryUrls: jsonb('gallery_urls').$type<string[]>().notNull().default([]),
    status: externalStatusEnum('status').notNull().default('PENDING_VERIFICATION'),
    verifierRemarks: text('verifier_remarks'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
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
export const portfolioEntries = pgTable(
  'portfolio_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => users.id),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => achievementCategories.id),
    sourceType: portfolioSourceEnum('source_type').notNull(),
    odRequestId: uuid('od_request_id').references(() => odRequests.id),
    externalAchievementId: uuid('external_achievement_id').references(
      () => externalAchievements.id
    ),
    title: varchar('title', { length: 255 }).notNull(),
    achievementLevel: achievementLevelEnum('achievement_level').notNull(),
    outcomeSummary: text('outcome_summary'),
    eventDate: date('event_date').notNull(),
    verifierId: uuid('verifier_id')
      .notNull()
      .references(() => users.id),
    provenanceLabel: varchar('provenance_label', { length: 255 }).notNull(),
    galleryUrls: jsonb('gallery_urls').$type<string[]>().notNull().default([]),
    verificationTimestamp: timestamp('verification_timestamp', { withTimezone: true })
      .notNull()
      .defaultNow(),
    isRevoked: boolean('is_revoked').notNull().default(false),
    revokedReason: text('revoked_reason'),
    revokedBy: uuid('revoked_by').references(() => users.id),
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
export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  recipientId: uuid('recipient_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  type: notificationTypeEnum('type').notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  message: text('message').notNull(),
  referenceType: varchar('reference_type', { length: 50 }),
  referenceId: uuid('reference_id'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 9.11 audit_logs (Immutable Append-Only)
export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorId: uuid('actor_id')
    .notNull()
    .references(() => users.id),
  action: varchar('action', { length: 100 }).notNull(),
  entityType: varchar('entity_type', { length: 50 }).notNull(),
  entityId: uuid('entity_id').notNull(),
  previousState: jsonb('previous_state'),
  newState: jsonb('new_state').notNull(),
  reason: text('reason'),
  ipAddress: varchar('ip_address', { length: 64 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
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
