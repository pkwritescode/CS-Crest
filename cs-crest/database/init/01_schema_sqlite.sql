-- SQLite schema for CS Crest (aligned with database/schema.ts)
PRAGMA foreign_keys = ON;

-- 9.1 users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  uid TEXT UNIQUE,
  institutional_id TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('STUDENT', 'TEACHER', 'ADMIN', 'REVIEWER')),
  avatar_url TEXT,
  portfolio_theme TEXT NOT NULL DEFAULT 'executive-obsidian',
  can_review_queue INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9.2 student_profiles
CREATE TABLE IF NOT EXISTS student_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  roll_number TEXT NOT NULL UNIQUE,
  grade TEXT NOT NULL,
  section TEXT NOT NULL,
  house TEXT,
  academic_focus TEXT,
  portrait_url TEXT,
  portfolio_bio TEXT,
  share_token TEXT UNIQUE,
  share_enabled INTEGER NOT NULL DEFAULT 0,
  enrollment_year INTEGER NOT NULL
);

-- 9.3 academic_years
CREATE TABLE IF NOT EXISTS academic_years (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  is_current INTEGER NOT NULL DEFAULT 0
);

-- 9.4 achievement_categories
CREATE TABLE IF NOT EXISTS achievement_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  icon_key TEXT NOT NULL,
  accent_color TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1
);

-- 9.5 category_routing_matrix
CREATE TABLE IF NOT EXISTS category_routing_matrix (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES achievement_categories(id) ON DELETE CASCADE,
  verifier_id TEXT NOT NULL REFERENCES users(id),
  is_primary INTEGER NOT NULL DEFAULT 1,
  department_label TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9.6 od_requests
CREATE TABLE IF NOT EXISTS od_requests (
  id TEXT PRIMARY KEY,
  od_code TEXT NOT NULL UNIQUE,
  coordinator_id TEXT NOT NULL REFERENCES users(id),
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id),
  category_id TEXT NOT NULL REFERENCES achievement_categories(id),
  event_title TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('EXTERNAL_EXAM', 'MUN', 'OLYMPIAD', 'COMPETITION', 'SPORTS', 'OTHER')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  venue TEXT NOT NULL,
  organizing_body TEXT NOT NULL,
  escorting_teachers TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING_EVENT' CHECK (status IN ('PENDING_EVENT', 'AWAITING_CONFIRMATION', 'CONFIRMED', 'CANCELLED')),
  principal_approval_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (principal_approval_status IN ('PENDING', 'APPROVED', 'CHANGES_REQUESTED', 'REJECTED')),
  principal_decision_note TEXT,
  principal_decided_by_email TEXT,
  principal_decided_at TEXT,
  principal_expires_at TEXT,
  post_event_outcome TEXT,
  prompt_sent_at TEXT,
  confirmed_at TEXT,
  sla_escalated INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_od_requests_status_end_date ON od_requests(status, end_date);

-- 9.7 od_roster_students
CREATE TABLE IF NOT EXISTS od_roster_students (
  id TEXT PRIMARY KEY,
  od_request_id TEXT NOT NULL REFERENCES od_requests(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id),
  attendance_status TEXT NOT NULL DEFAULT 'STAGED' CHECK (attendance_status IN ('STAGED', 'CONFIRMED', 'ABSENT')),
  individual_outcome TEXT,
  UNIQUE (od_request_id, student_id)
);

-- 9.8 external_achievements
CREATE TABLE IF NOT EXISTS external_achievements (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id),
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id),
  category_id TEXT NOT NULL REFERENCES achievement_categories(id),
  assigned_verifier_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  organizing_body TEXT NOT NULL,
  achievement_date TEXT NOT NULL,
  achievement_level TEXT NOT NULL CHECK (achievement_level IN ('INTERNATIONAL', 'NATIONAL', 'STATE', 'REGIONAL', 'DISTRICT', 'INTER_SCHOOL')),
  award_position TEXT NOT NULL,
  description TEXT,
  evidence_file_key TEXT,
  evidence_mime_type TEXT,
  evidence_external_url TEXT,
  gallery_urls TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION' CHECK (status IN ('PENDING_VERIFICATION', 'CLARIFICATION_REQUESTED', 'VERIFIED', 'REJECTED')),
  verifier_remarks TEXT,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_ext_ach_verifier_status_submitted ON external_achievements(assigned_verifier_id, status, submitted_at);

-- 9.9 portfolio_entries
CREATE TABLE IF NOT EXISTS portfolio_entries (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id),
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id),
  category_id TEXT NOT NULL REFERENCES achievement_categories(id),
  source_type TEXT NOT NULL CHECK (source_type IN ('SCHOOL_OD', 'EXTERNAL_VERIFIED')),
  od_request_id TEXT REFERENCES od_requests(id),
  external_achievement_id TEXT REFERENCES external_achievements(id),
  title TEXT NOT NULL,
  achievement_level TEXT NOT NULL CHECK (achievement_level IN ('INTERNATIONAL', 'NATIONAL', 'STATE', 'REGIONAL', 'DISTRICT', 'INTER_SCHOOL')),
  outcome_summary TEXT,
  event_date TEXT NOT NULL,
  verifier_id TEXT NOT NULL REFERENCES users(id),
  provenance_label TEXT NOT NULL,
  gallery_urls TEXT NOT NULL DEFAULT '[]',
  verification_timestamp TEXT NOT NULL DEFAULT (datetime('now')),
  is_revoked INTEGER NOT NULL DEFAULT 0,
  revoked_reason TEXT,
  revoked_by TEXT REFERENCES users(id),
  CHECK (verifier_id <> student_id)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_student_year_cat ON portfolio_entries(student_id, academic_year_id, category_id);

-- 9.10 notifications
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('OD_CONFIRMATION_PROMPT', 'OD_SLA_REMINDER', 'VERIFICATION_ASSIGNED', 'PORTFOLIO_UPDATED', 'CLARIFICATION_REQUESTED', 'ACHIEVEMENT_REJECTED')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  reference_type TEXT,
  reference_id TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9.11 audit_logs (Immutable Append-Only)
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  previous_state TEXT,
  new_state TEXT NOT NULL,
  reason TEXT,
  ip_address TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
