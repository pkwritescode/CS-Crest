# Technical Requirements Document (TRD): CS Crest

**Document Version:** 1.0  
**Date:** November 28, 2026  
**Source Reference:** `Product Requirements Document_ CS Crest (1).pdf` & UI Reference Mockups  
**Domain:** `cscrest.institutional.edu`

---

## 1. Technology Stack & Architecture

### 1.1 Core Technology Stack
- **Frontend (React):** React 18+ with TypeScript, Vite (build tool), Tailwind CSS (styling), React Router v6 (client-side routing), TanStack Query (server state & caching), Zustand (lightweight UI/auth state), `@react-pdf/renderer` or Puppeteer-backed PDF export for formal institutional transcripts, and `pdfjs-dist` for inline Evidence Viewer rendering.
- **Backend (Python):** Python 3.11+ modular domain service layer, raw parameterized SQL transactions (`sqlite3` / `aiosqlite`), in-process APScheduler (scheduled post-event OD confirmation prompts & 48-hour SLA escalation jobs), and WeasyPrint (server-side institutional PDF portfolio export).
- **API (FastAPI):** FastAPI async REST API framework (versioned `api/v1/` routers), Pydantic v2 (strict request/response schema validation), OpenAPI 3.1 automated specification, and FastAPI dependency injection for Auth/RBAC security policies.
- **Database (Pure SQL — SQLite / ANSI SQL):** Relational SQL database engine (SQLite via `.sql` schema, triggers, and seeds) with strict ACID transactions, ANSI SQL compliance, foreign keys, check constraints, composite B-Tree indexes, and append-only audit triggers.
- **Supporting Infrastructure — File & Evidence Storage:** Local disk file storage (`uploads/` directory) for uploaded certificates (PDF/JPG/PNG) and generated PDF transcripts, accessed exclusively via short-lived HMAC-signed download tokens (no public directory access).
- **Supporting Infrastructure — Auth & Notifications:** Institutional SSO (OAuth 2.0 / OIDC / Google Workspace for Education) + JWT (short-lived access tokens + HTTP-only refresh tokens) with optional TOTP MFA for School Administrators; in-app notification inbox persisted in SQL + WebSocket/SSE or polling, plus SMTP/Transactional Email for automated post-event OD confirmation prompts.

### 1.2 High-Level Architecture Pattern
- **Layered Architecture Pattern:** React Frontend (SPA) → FastAPI API Layer (REST Gateway, Auth/RBAC dependencies, Pydantic v2 validation, rate limiting) → Python Backend Services (Domain Services: OD Pipeline, External Verification, Routing Engine, Portfolio Service, Audit Service, Notification Dispatcher, In-Process Scheduler & PDF Workers) → Pure SQL Database (SQLite) + Local File Storage.

---

## 2. App Flow (End-to-End Lifecycle & State Machines)

The platform enforces a strict **Capture → Route & Confirm → Verify → Publish → Showcase** lifecycle with zero unverified records permitted in any published portfolio view (`RULE-EXT-03`, `RULE-OD-01`).

### 2.1 Pipeline 1: School-Authorized On-Duty (OD) Conversion Flow
1. **Capture:** Teacher (Event Coordinator) logs in → opens **On-Duty (OD)** → clicks **+ Create On-Duty (OD) Request** → enters Event Title, Event Type (External Exam, MUN, Olympiad, Competition), Category, Start/End Date, Venue, Organizing Body, Escorting Teacher(s), and selects bulk student roster (by Grade/Section/Search or CSV/Roll No paste).
2. **Duplicate & Overlap Check (`RULE-OD-03`):** Backend checks `od_roster_students` joined with `od_requests` for overlapping `student_id` + `event_date` ranges. If overlap exists, returns a warning/conflict error to prevent duplicate portfolio entries.
3. **Staging (`FR-OD-03`):** System creates `od_requests` record (`status = PENDING_EVENT`) and `od_roster_students` records (`attendance_status = STAGED`). Nothing is published to student portfolios yet.
4. **Scheduled Event-Day Prompt (`FR-OD-04`):** Background scheduler runs daily/hourly, detects `od_requests` where `end_date <= CURRENT_DATE` and `status = PENDING_EVENT`, transitions status to `AWAITING_CONFIRMATION`, and dispatches an automated confirmation prompt to the submitting teacher (In-App + Email).
5. **Post-Event Confirmation (`FR-OD-05`, `FR-OD-06`):** Teacher opens **Post-Event Confirmations** tab → unchecks any absent students (`attendance_status = ABSENT`) → enters Post-Competition Outcome / Awards (and optional certificates) → clicks **Confirm Participation & Publish**.
6. **Atomic Publish & Notify:** Backend runs a single DB transaction: updates `od_requests.status = CONFIRMED`, marks confirmed students `CONFIRMED`, inserts immutable `portfolio_entries` (`source_type = SCHOOL_OD`, `verifier_id = teacher_id`, `od_request_id`), writes `audit_logs`, and dispatches `PORTFOLIO_UPDATED` notifications to confirmed students.
7. **SLA Escalation (`FR-OD-07`):** If `AWAITING_CONFIRMATION` exceeds 48 hours without response, scheduler dispatches a follow-up reminder and sets `sla_escalated = true` for the Admin SLA dashboard.

### 2.2 Pipeline 2: External Achievement Submission & Verification Flow
1. **Capture (`FR-EXT-01..03`):** Student logs in → opens **Submit Achievement** → fills Title, Organizing Body, Achievement Date, Achievement Level (International, National, State, Regional, District, Inter-School), Award/Position, Description, selects mandatory Category (e.g., Science & Math, Debate & MUN, Robotics & Tech, Athletics & Sports, Performing Arts, Community Service), and uploads mandatory documentary proof (PDF/JPG/PNG) or verifiable official URL.
2. **Deterministic Category Routing (`FR-EXT-04`, `RULE-EXT-02`):** Backend queries `category_routing_matrix` for `category_id` → assigns `assigned_verifier_id` (primary verifier, with backup fallback) → sets `status = PENDING_VERIFICATION` → notifies the assigned Faculty Verifier.
3. **Faculty Review (`FR-VER-01..05`):** Verifier opens **Verification Queue** → filters/sorts pending items → inspects metadata + inline Evidence Viewer → executes one of four actions:
   - **Approve & Publish:** Transitions to `VERIFIED`, creates immutable `portfolio_entries` (`source_type = EXTERNAL_VERIFIED`, `verifier_id`, `verified_at`), logs to `audit_logs`, notifies student.
   - **Request Clarification (`FR-EXT-06`):** Requires mandatory remarks → sets `status = CLARIFICATION_REQUESTED` → notifies student → student edits & resubmits to the same verifier.
   - **Reject (`RULE-AUD-02`):** Requires mandatory `rejection_reason` → sets `status = REJECTED` → archived in `audit_logs` → notifies student (never shown on public portfolio).
   - **Reassign Category (`FR-VER-05`):** Updates `category_id`, re-queries `category_routing_matrix` for new `assigned_verifier_id`, logs reassignment in `audit_logs`.

### 2.3 Pipeline 3: Student Portfolio Showcase & Export Flow
1. **Showcase (`FR-PROF-01..04`, `RULE-UI-01..02`):** Student, Faculty, or Authorized Reviewer views standardized portfolio (`cscrest.institutional.edu`). Zero social mechanics (no likes, comments, followers, or feeds). Filters by Academic Year, Category, Source (School OD vs. External), and Achievement Level.
2. **Export PDF (`FR-PROF-05`):** Clicking **Export PDF** triggers server-side generation of a formal, school-branded PDF transcript containing only `VERIFIED` records with provenance badges.

### 2.4 Pipeline 4: Admin Governance Flow
- Admin logs in (with optional MFA) → manages users (CSV/directory bulk onboarding), configures `category_routing_matrix` (Primary & Backup verifiers), monitors SLA/overdue OD & verification queues, views immutable `audit_logs`, and executes justified post-publication corrections/revocations (`FR-ADM-05`).

---

## 3. Frontend Architecture

### 3.1 Core Modules & Responsibilities
- **App Shell & RBAC Guard (`ProtectedRoute`):** Reads JWT claims (`role: STUDENT, TEACHER_COORDINATOR, TEACHER_VERIFIER, ADMIN, REVIEWER`). Dynamically renders top navigation tabs (Portfolio, Submit Achievement, On-Duty (OD), Verification Queue, Directory, Admin) and blocks unauthorized routes.
- **State Management:** TanStack Query for server state (`portfolios`, `odRequests`, `verificationQueue`, `notifications`) with automatic cache invalidation on mutations; Zustand for `authStore` (user profile, role, active academic year).
- **Evidence Viewer Component:** Uses `pdfjs-dist` for PDFs and secure signed-URL `<img>` rendering for JPG/PNG with zoom (`+`, `-`, `fit-to-width`) and pan/scroll controls inside an isolated sandboxed container (preventing raw untrusted downloads).
- **Bulk Roster Selector:** Multi-select table with Grade/Section filters, live search, and CSV/Roll-Number paste parser with client-side validation before API submission.
- **Formal Design System (`RULE-UI-02`):** Clean institutional palette (Navy `#13294B`, Slate `#F4F6F9`, Emerald `#166534` for Verified, Amber `#B45309` for Pending, Crimson `#991B1B` for Clarification/Rejected), zero social widgets.

---

## 4. Backend Architecture (Python)

### 4.1 Service Layer Breakdown
- **Auth & RBAC Service:** Validates institutional OIDC/credentials, issues JWTs, enforces `RULE-ACC-01` (student read-only on verified items), `RULE-ACC-02` (faculty-only verification), and `RULE-ACC-03` (blocks self-verification if `verifier_id == student_id` or `verifier_id IN od_roster`).
- **OD Pipeline Service:** Handles bulk roster creation, overlap detection (`RULE-OD-03`), staging, post-event partial attendance confirmation (`RULE-OD-02`), and atomic portfolio publishing.
- **Verification & Routing Engine:** Evaluates `category_routing_matrix` deterministically on external submission and reassignment; enforces mandatory documentary evidence (`RULE-EXT-01`) and mandatory remarks on rejection/clarification (`RULE-AUD-02`).
- **Scheduler Worker (In-Process APScheduler):**
  - `od_confirmation_dispatch_job`: Runs every 15 minutes; triggers confirmation prompts when `event_end_date <= NOW()`.
  - `od_sla_escalation_job`: Runs hourly; flags unconfirmed ODs > 48 hours and sends escalation reminders.
- **Audit Service:** Append-only writer to `audit_logs` capturing `actor_id`, `action`, `entity_type`, `entity_id`, `previous_state`, `new_state`, `reason`, and `ip_address`.
- **PDF Transcript Generator:** Renders HTML/CSS institutional template via WeasyPrint into a downloadable PDF stream.

---

## 5. API Architecture (FastAPI)

- **Protocol:** RESTful JSON over HTTPS (`https://cscrest.institutional.edu/api/v1`).
- **Authentication:** `Authorization: Bearer <JWT>` header on all protected routes; HTTP-only `SameSite=Strict` cookie for refresh token.
- **Multipart Uploads:** `multipart/form-data` for `POST /api/v1/achievements/external` (max 10 MB, MIME whitelist: `application/pdf`, `image/jpeg`, `image/png`).
- **Standard Response Envelope:** `{ "success": true, "data": ..., "meta": { "page": 1, "limit": 20, "total": 45 } }` and RFC 7807 error format `{ "success": false, "error": { "code": "SELF_VERIFICATION_FORBIDDEN", "message": "..." } }`.
- **Pagination & Filtering:** Cursor/page-based pagination on queues, directory, and audit logs; query params for `academic_year`, `category_id`, `source_type`, `level`, `sort_by`.

---

## 6. Database Architecture (Pure SQL — SQLite)

- **Relational SQL Engine:** Pure SQL (SQLite / ANSI SQL) with UUID string primary keys, `COLLATE NOCASE` for case-insensitive institutional emails, and strict relational foreign keys (`PRAGMA foreign_keys = ON`).
- **SQL Immutability, Constraints & Integrity:**
  - `portfolio_entries` has `is_revoked` (boolean) and `revoked_reason` rather than hard deletes; students have zero `UPDATE`/`DELETE` privileges at the application & RBAC layer.
  - `audit_logs` is protected by SQL triggers (`BEFORE UPDATE` and `BEFORE DELETE ON audit_logs -> RAISE(ABORT, ...)`) ensuring tamper-evident immutability (`FR-ADM-03`).
- **Indexing Strategy:** Composite B-Tree indexes on `(student_id, academic_year_id, category_id)` for fast portfolio filtering, `(assigned_verifier_id, status, submitted_at)` for Verification Queue sorting, and `(status, end_date)` for OD scheduler polling.

---

## 7. Pagewise Components

| Page / Route | Target Role(s) | Core UI Components |
| :--- | :--- | :--- |
| **Global App Shell (`/`)** | All Authenticated Users | `TopNavBar` (Logo, Role-filtered Tabs: Portfolio, Submit Achievement, On-Duty (OD), Verification Queue, Directory, Admin), `NotificationBellDropdown` (unread badge + inbox), `UserProfilePill` (Avatar, Name, Role/Grade) |
| **1. Portfolio Page (`/portfolio/:studentId?`)** | Student (own), Teacher, Admin, Reviewer | `StudentProfileHeaderCard` (Name, Roll No, Grade/Section, House, Academic Focus, `ExportPDFButton`), `PortfolioFilterBar` (Academic Year, Category, Source, Level, Sort), `AchievementCardGrid` (2-col grid of `AchievementCard` with Category icon/badge, Title, Level pill, Provenance footer, accent border), `MyPendingSubmissionsDrawer` (private to student only) |
| **2. Submit Achievement Page (`/submit`)** | Student | `ExternalAchievementForm` (Title, Organizing Body, Date, Level, Award/Position, Description), `CategorySelectDropdown`, `EvidenceUploader` (Drag-and-drop PDF/JPG/PNG + Official Result URL input), `MySubmissionsStatusTable` (Pending, Clarification Requested with remarks + Edit/Resubmit button, Verified, Rejected) |
| **3. On-Duty (OD) Page (`/od`)** | Teacher (Coordinator), Admin | `ODToolbar` (Search input, + Create On-Duty (OD) Request button), `ODFilterAndSubTabs` (Post-Event Confirmations, Active OD Requests, My Submissions), `CreateODModal` (Event Metadata form + `BulkRosterSelector` with Grade/Section/CSV paste), `PostEventConfirmationCard` (Event Title + OD ID, Status badge, Date/Venue, `StudentAttendanceChecklist` checkboxes, `PostCompetitionOutcomeInput`, `ConfirmParticipationButton`), `RecentExternalSubmissionsTable` |
| **4. Verification Queue Page (`/verification-queue`)** | Teacher (Verifier), Admin | Split-pane layout: `QueueSidebar` (Header with pending count badge, `CategoryFilter`, `SortDropdown`, `PendingSubmissionCardList`), `SubmissionDetailPane` (Student/Grade header, Category badge, Event/Award title, Organizing Body, Date, `EvidenceViewer` with PDF/Image zoom controls, `VerificationActionBar`: Approve & Publish, Request Clarification modal, Reject modal, Reassign Category dropdown) |
| **5. Directory Page (`/directory`)** | Teacher, Admin, Reviewer | `DirectorySearchBar`, `CohortFilterBar` (Grade, Section, House, Academic Year), `StudentDirectoryTable` (Roll No, Name, Grade, Verified Count, View Portfolio link) |
| **6. Admin Console (`/admin`)** | School Administrator | `AdminTabs`: `UserOnboardingPanel` (CSV bulk import + role assignment), `CategoryRoutingMatrixTable` (Category ↔ Primary & Backup Verifiers CRUD), `SLAComplianceMonitor` (Overdue ODs > 48h, Pending Verification backlog), `InstitutionalAnalyticsCharts` (Participation by Category, Top Grades), `ImmutableAuditLogViewer` & `RecordRevocationModal` |
| **7. Login & Recovery (`/login`)** | Unauthenticated | `InstitutionalSSOLoginButton`, `CredentialLoginForm`, `MFAChallengeModal` (Admin), `PasswordRecoveryModal` |

---

## 8. Component-Wise API Mapping

| UI Component | Trigger / Action | API Endpoint |
| :--- | :--- | :--- |
| `LoginForm` / `SSOLogin` | Initial app load / session check | `POST /api/v1/auth/login` |
| `StudentProfileHeaderCard` | Load student header / export transcript | `GET /api/v1/portfolios/{studentId}` |
| `AchievementCardGrid` | Filter/sort verified achievements | `GET /api/v1/portfolios/{studentId}/achievements` |
| `ExportPDFButton` | Export portfolio PDF | `GET /api/v1/portfolios/{studentId}/export-pdf` |
| `ExternalAchievementForm` | Submit new external claim | `POST /api/v1/achievements/external` |
| `MySubmissionsStatusTable` | View status / resubmit after clarification | `PUT /api/v1/achievements/external/{id}` |
| `CreateODModal` (`BulkRosterSelector`) | Search students / submit bulk OD request | `POST /api/v1/od-requests` |
| `ODFilterAndSubTabs` | Switch between Post-Event, Active, My Submissions | `GET /api/v1/od-requests` |
| `PostEventConfirmationCard` | Uncheck absentees, add outcomes & publish | `POST /api/v1/od-requests/{id}/confirm` |
| `QueueSidebar` | Load & filter pending verification queue | `GET /api/v1/verifications/queue` |
| `EvidenceViewer` | Fetch short-lived signed URL for certificate | `GET /api/v1/verifications/{id}/evidence-url` |
| `VerificationActionBar` | Approve / Clarify / Reject | `POST /api/v1/verifications/{id}/decision` |
| `VerificationActionBar` | Reassign Category | `PATCH /api/v1/verifications/{id}/reassign` |
| `StudentDirectoryTable` | Search & filter student cohorts | `GET /api/v1/directory/students` |
| `CategoryRoutingMatrixTable` | Create/update category-to-verifier mapping | `PUT /api/v1/admin/categories/{id}/routing` |
| `UserOnboardingPanel` | Bulk CSV import of students/faculty | `POST /api/v1/admin/users/bulk-import` |
| `SLAComplianceMonitor` & Analytics | Load admin metrics & overdue ODs | `GET /api/v1/admin/analytics` |
| `ImmutableAuditLogViewer` & Revoke | View audit trail / revoke published entry | `POST /api/v1/admin/portfolios/{entryId}/revoke` |

---

## 9. Database Design (SQL Database Tables, Columns, Datatypes)

### 9.1 `users`
- `id` (UUID, PK)
- `institutional_id` (VARCHAR(50), UNIQUE, NOT NULL) — e.g., `CS-2026-0412` or Faculty ID
- `email` (TEXT COLLATE NOCASE, UNIQUE, NOT NULL)
- `password_hash` (VARCHAR(255), NULLABLE) — null if SSO-only
- `full_name` (VARCHAR(150), NOT NULL)
- `role` (ENUM(`'STUDENT'`, `'TEACHER'`, `'ADMIN'`, `'REVIEWER'`), NOT NULL)
- `avatar_url` (TEXT, NULLABLE)
- `is_active` (BOOLEAN, DEFAULT TRUE)
- `mfa_enabled` (BOOLEAN, DEFAULT FALSE)
- `created_at` (TIMESTAMPTZ, DEFAULT NOW())

### 9.2 `student_profiles`
- `user_id` (UUID, PK, FK → `users.id`)
- `roll_number` (VARCHAR(50), UNIQUE, NOT NULL)
- `grade` (VARCHAR(20), NOT NULL) — e.g., Grade 11
- `section` (VARCHAR(10), NOT NULL) — e.g., A
- `house` (VARCHAR(50), NULLABLE) — e.g., Orion House
- `academic_focus` (VARCHAR(255), NULLABLE) — e.g., Computer Science & Mathematics
- `enrollment_year` (INTEGER, NOT NULL)

### 9.3 `academic_years`
- `id` (UUID, PK)
- `label` (VARCHAR(20), UNIQUE, NOT NULL) — e.g., `2026-27`
- `start_date` (DATE, NOT NULL)
- `end_date` (DATE, NOT NULL)
- `is_current` (BOOLEAN, DEFAULT FALSE)

### 9.4 `achievement_categories`
- `id` (UUID, PK)
- `name` (VARCHAR(100), UNIQUE, NOT NULL) — e.g., Science & Math, Debate & MUN, Robotics & Tech, Athletics & Sports
- `slug` (VARCHAR(100), UNIQUE, NOT NULL)
- `icon_key` (VARCHAR(50), NOT NULL)
- `accent_color` (VARCHAR(20), NOT NULL)
- `is_active` (BOOLEAN, DEFAULT TRUE)

### 9.5 `category_routing_matrix`
- `id` (UUID, PK)
- `category_id` (UUID, FK → `achievement_categories.id`, NOT NULL)
- `verifier_id` (UUID, FK → `users.id`, NOT NULL)
- `is_primary` (BOOLEAN, DEFAULT TRUE)
- `department_label` (VARCHAR(120), NOT NULL) — e.g., Dept. of Mathematics
- `created_at` (TIMESTAMPTZ, DEFAULT NOW())

### 9.6 `od_requests`
- `id` (UUID, PK)
- `od_code` (VARCHAR(20), UNIQUE, NOT NULL) — e.g., `OD #1042`
- `coordinator_id` (UUID, FK → `users.id`, NOT NULL)
- `academic_year_id` (UUID, FK → `academic_years.id`, NOT NULL)
- `category_id` (UUID, FK → `achievement_categories.id`, NOT NULL)
- `event_title` (VARCHAR(255), NOT NULL)
- `event_type` (ENUM(`'EXTERNAL_EXAM'`, `'MUN'`, `'OLYMPIAD'`, `'COMPETITION'`, `'SPORTS'`, `'OTHER'`), NOT NULL)
- `start_date` (DATE, NOT NULL)
- `end_date` (DATE, NOT NULL)
- `venue` (VARCHAR(255), NOT NULL)
- `organizing_body` (VARCHAR(255), NOT NULL)
- `escorting_teachers` (TEXT, NULLABLE)
- `status` (ENUM(`'PENDING_EVENT'`, `'AWAITING_CONFIRMATION'`, `'CONFIRMED'`, `'CANCELLED'`), DEFAULT `'PENDING_EVENT'`)
- `post_event_outcome` (TEXT, NULLABLE)
- `prompt_sent_at` (TIMESTAMPTZ, NULLABLE)
- `confirmed_at` (TIMESTAMPTZ, NULLABLE)
- `sla_escalated` (BOOLEAN, DEFAULT FALSE)
- `created_at` (TIMESTAMPTZ, DEFAULT NOW())

### 9.7 `od_roster_students`
- `id` (UUID, PK)
- `od_request_id` (UUID, FK → `od_requests.id`, ON DELETE CASCADE, NOT NULL)
- `student_id` (UUID, FK → `users.id`, NOT NULL)
- `attendance_status` (ENUM(`'STAGED'`, `'CONFIRMED'`, `'ABSENT'`), DEFAULT `'STAGED'`)
- `individual_outcome` (VARCHAR(255), NULLABLE)
- `UNIQUE (od_request_id, student_id)`

### 9.8 `external_achievements`
- `id` (UUID, PK)
- `student_id` (UUID, FK → `users.id`, NOT NULL)
- `academic_year_id` (UUID, FK → `academic_years.id`, NOT NULL)
- `category_id` (UUID, FK → `achievement_categories.id`, NOT NULL)
- `assigned_verifier_id` (UUID, FK → `users.id`, NOT NULL)
- `title` (VARCHAR(255), NOT NULL)
- `organizing_body` (VARCHAR(255), NOT NULL)
- `achievement_date` (DATE, NOT NULL)
- `achievement_level` (ENUM(`'INTERNATIONAL'`, `'NATIONAL'`, `'STATE'`, `'REGIONAL'`, `'DISTRICT'`, `'INTER_SCHOOL'`), NOT NULL)
- `award_position` (VARCHAR(150), NOT NULL)
- `description` (TEXT, NULLABLE)
- `evidence_file_key` (TEXT, NULLABLE) — Local storage file key
- `evidence_mime_type` (VARCHAR(100), NULLABLE)
- `evidence_external_url` (TEXT, NULLABLE)
- `status` (ENUM(`'PENDING_VERIFICATION'`, `'CLARIFICATION_REQUESTED'`, `'VERIFIED'`, `'REJECTED'`), DEFAULT `'PENDING_VERIFICATION'`)
- `verifier_remarks` (TEXT, NULLABLE)
- `submitted_at` (TIMESTAMPTZ, DEFAULT NOW())
- `reviewed_at` (TIMESTAMPTZ, NULLABLE)
- `CHECK (evidence_file_key IS NOT NULL OR evidence_external_url IS NOT NULL)` (`RULE-EXT-01`)

### 9.9 `portfolio_entries`
- `id` (UUID, PK)
- `student_id` (UUID, FK → `users.id`, NOT NULL)
- `academic_year_id` (UUID, FK → `academic_years.id`, NOT NULL)
- `category_id` (UUID, FK → `achievement_categories.id`, NOT NULL)
- `source_type` (ENUM(`'SCHOOL_OD'`, `'EXTERNAL_VERIFIED'`), NOT NULL)
- `od_request_id` (UUID, FK → `od_requests.id`, NULLABLE)
- `external_achievement_id` (UUID, FK → `external_achievements.id`, NULLABLE)
- `title` (VARCHAR(255), NOT NULL)
- `achievement_level` (ENUM(`'INTERNATIONAL'`, `'NATIONAL'`, `'STATE'`, `'REGIONAL'`, `'DISTRICT'`, `'INTER_SCHOOL'`), NOT NULL)
- `outcome_summary` (TEXT, NULLABLE)
- `event_date` (DATE, NOT NULL)
- `verifier_id` (UUID, FK → `users.id`, NOT NULL)
- `provenance_label` (VARCHAR(255), NOT NULL) — e.g., `Confirmed via School OD #1042` or `Verified by Dept. of Humanities`
- `verification_timestamp` (TIMESTAMPTZ, NOT NULL DEFAULT NOW())
- `is_revoked` (BOOLEAN, DEFAULT FALSE)
- `revoked_reason` (TEXT, NULLABLE)
- `revoked_by` (UUID, FK → `users.id`, NULLABLE)
- `CHECK (verifier_id <> student_id)` (`RULE-ACC-03`)

### 9.10 `notifications`
- `id` (UUID, PK)
- `recipient_id` (UUID, FK → `users.id`, NOT NULL)
- `type` (ENUM(`'OD_CONFIRMATION_PROMPT'`, `'OD_SLA_REMINDER'`, `'VERIFICATION_ASSIGNED'`, `'PORTFOLIO_UPDATED'`, `'CLARIFICATION_REQUESTED'`, `'ACHIEVEMENT_REJECTED'`), NOT NULL)
- `title` (VARCHAR(255), NOT NULL)
- `message` (TEXT, NOT NULL)
- `reference_type` (VARCHAR(50), NULLABLE)
- `reference_id` (UUID, NULLABLE)
- `is_read` (BOOLEAN, DEFAULT FALSE)
- `created_at` (TIMESTAMPTZ, DEFAULT NOW())

### 9.11 `audit_logs` (Immutable Append-Only)
- `id` (UUID, PK)
- `actor_id` (UUID, FK → `users.id`, NOT NULL)
- `action` (VARCHAR(100), NOT NULL) — e.g., `OD_CREATED`, `OD_CONFIRMED`, `EXT_APPROVED`, `EXT_REJECTED`, `EXT_REASSIGNED`, `PORTFOLIO_REVOKED`
- `entity_type` (VARCHAR(50), NOT NULL)
- `entity_id` (UUID, NOT NULL)
- `previous_state` (JSONB, NULLABLE)
- `new_state` (JSONB, NOT NULL)
- `reason` (TEXT, NULLABLE)
- `ip_address` (INET, NULLABLE)
- `created_at` (TIMESTAMPTZ, DEFAULT NOW())

---

## 10. API Contracts (Component, API Method, Database)

| Component | API Method & Endpoint | Request / Key Parameters | Response Payload (200/201) | Database Tables & Operations |
| :--- | :--- | :--- | :--- | :--- |
| `LoginForm` / `SSOLogin` | `POST /api/v1/auth/login` | `{ email, password }` or `{ oidc_token }` | `{ access_token, user: { id, role, full_name } }` | READ `users`, READ `student_profiles` |
| `StudentProfileHeaderCard` | `GET /api/v1/portfolios/{studentId}` | Path: `studentId` (or `me`) | `{ full_name, roll_no, grade, section, house, academic_focus }` | READ `users`, READ `student_profiles` |
| `AchievementCardGrid` | `GET /api/v1/portfolios/{studentId}/achievements` | Query: `year`, `category_id`, `source_type`, `level`, `sort` | `{ items: [{ id, title, category, level, source_type, provenance_label, event_date }] }` | READ `portfolio_entries` |
| `ExportPDFButton` | `GET /api/v1/portfolios/{studentId}/export-pdf` | Query: `year` (optional) | `application/pdf` binary stream | READ `users`, `student_profiles`, `portfolio_entries` |
| `ExternalAchievementForm` | `POST /api/v1/achievements/external` | `multipart/form-data`: `title`, `organizing_body`, `achievement_date`, `level`, `award_position`, `category_id`, `evidence_file` or `evidence_url` | `{ id, status: "PENDING_VERIFICATION", assigned_verifier }` | READ `category_routing_matrix`, INSERT `external_achievements` |
| `MySubmissionsStatusTable` | `PUT /api/v1/achievements/external/{id}` | Updated fields / new `evidence_file` (only if `CLARIFICATION_REQUESTED`) | `{ id, status: "PENDING_VERIFICATION" }` | UPDATE `external_achievements` |
| `CreateODModal` | `POST /api/v1/od-requests` | `{ event_title, event_type, category_id, start_date, end_date, venue, organizing_body, student_ids[] }` | `{ id, od_code, status: "PENDING_EVENT", staged_count }` | READ `od_roster_students`, INSERT `od_requests`, `od_roster_students` |
| `PostEventConfirmationCard` | `POST /api/v1/od-requests/{id}/confirm` | `{ confirmed_student_ids[], post_event_outcome }` | `{ id, status: "CONFIRMED", published_count }` | UPDATE `od_requests`, UPDATE `od_roster_students`, INSERT `portfolio_entries`, `audit_logs` |
| `QueueSidebar` | `GET /api/v1/verifications/queue` | Query: `category_id`, `sort=oldest_first` | `{ total_pending, items: [{ id, student_name, grade, title, category, submitted_at }] }` | READ `external_achievements` |
| `EvidenceViewer` | `GET /api/v1/verifications/{id}/evidence-url` | Path: `id` | `{ signed_url, mime_type, expires_in_sec: 300 }` | READ `external_achievements` |
| `VerificationActionBar` | `POST /api/v1/verifications/{id}/decision` | `{ action: "APPROVE" \| "CLARIFY" \| "REJECT", remarks }` | Decision result / updated status | UPDATE `external_achievements`, INSERT `portfolio_entries`, `audit_logs` |
| `VerificationActionBar` | `PATCH /api/v1/verifications/{id}/reassign` | `{ new_category_id }` | `{ id, new_category_id, assigned_verifier_id }` | READ `category_routing_matrix`, UPDATE `external_achievements`, INSERT `audit_logs` |
| `CategoryRoutingMatrixTable` | `PUT /api/v1/admin/categories/{id}/routing` | `{ primary_verifier_id, backup_verifier_ids[], department_label }` | `{ category_id, routing_updated: true }` | UPDATE/INSERT `category_routing_matrix` |
| `RecordRevocationModal` | `POST /api/v1/admin/portfolios/{entryId}/revoke` | `{ reason }` (mandatory) | `{ entry_id, is_revoked: true }` | UPDATE `portfolio_entries`, INSERT `audit_logs` |

---

## 11. Project Setup & Folder Structure

### 11.1 Monorepo Directory Layout
```text
cs-crest/
├── frontend/ # React + TypeScript + Vite SPA
│   ├── public/
│   │   └── crest-logo.svg
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── common/       # TopNavBar, UserProfilePill, NotificationBell, Modal
│   │   │   ├── portfolio/    # StudentProfileHeaderCard, AchievementCard, FilterBar
│   │   │   ├── od/           # CreateODModal, BulkRosterSelector, PostEventConfirmationCard
│   │   │   ├── verification/ # QueueSidebar, EvidenceViewer, VerificationActionBar
│   │   │   └── admin/        # RoutingMatrixTable, AuditLogViewer, SLACharts
│   │   ├── pages/            # PortfolioPage, SubmitAchievementPage, ODPage, VerificationQueuePage, DirectoryPage, AdminPage, LoginPage
│   │   ├── hooks/            # useAuth, useNotifications, useDebounce
│   │   ├── services/         # Typed API client wrappers (axios/fetch)
│   │   ├── store/            # Zustand authStore & uiStore
│   │   ├── types/            # TypeScript interfaces matching API contracts
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   └── vite.config.ts
│
├── backend/ # FastAPI Core Application & Services
│   ├── app/
│   │   ├── core/             # config.py, security.py (JWT/RBAC), storage.py (local disk + signed tokens)
│   │   ├── models/           # Domain models (users, od, achievements, portfolio, audit)
│   │   ├── schemas/          # Pydantic v2 request/response schemas
│   │   ├── services/         # od_service.py, verification_service.py, routing_engine.py, portfolio_service.py, pdf_service.py, audit_service.py, notification_service.py
│   │   ├── workers/          # scheduler.py (in-process APScheduler: OD event-day prompt & 48h SLA escalation jobs)
│   │   └── main.py           # FastAPI app entrypoint & middleware
│   └── requirements.txt
│
├── api/ # API Route Controllers & OpenAPI Spec
│   ├── v1/
│   │   ├── auth.py
│   │   ├── portfolios.py
│   │   ├── od_requests.py
│   │   ├── external_achievements.py
│   │   ├── verifications.py
│   │   ├── directory.py
│   │   ├── notifications.py
│   │   └── admin.py
│   ├── dependencies.py       # get_current_user, require_role, prevent_self_verification
│   └── openapi.yaml          # Exported OpenAPI 3.1 contract
│
├── database/ # Pure SQL Schema, Triggers & Seeds
│   └── init/
│       ├── 01_schema.sql         # Core 11-table Pure SQL schema
│       ├── 02_audit_triggers.sql # Immutable audit_logs triggers
│       └── 03_seed_data.sql      # Default academic year, categories, sample admin
│
└── .env.example       # DATABASE_URL, JWT_SECRET, UPLOAD_DIR, OIDC_CLIENT_ID
```

### 11.2 Local Development Setup Steps
1. **Database:** Initialize the SQLite database using the Pure SQL scripts in `database/init/` (`01_schema.sql`, `02_audit_triggers.sql`, and `03_seed_data.sql`).
2. **Backend & API:** Navigate to `backend/`, create a Python 3.11 virtual environment, run `pip install -r requirements.txt`, configure `.env`, and start the server with `uvicorn app.main:app --reload --port 8000` (which mounts `api/v1` routers and starts the in-process APScheduler).
3. **Frontend:** Navigate to `frontend/`, run `npm install` and `npm run dev` to launch the Vite dev server on `http://localhost:5173` proxying `/api/v1` to `http://localhost:8000`.
