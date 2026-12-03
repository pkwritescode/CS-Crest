# CS Crest — Component-Wise Sprint Roadmap

**Execution Plan:** 4 Sprints • 17 Days  
Simplified build plan using React (Vite), FastAPI, Pure SQL, local file storage, and in-process scheduling (no Docker or PostgreSQL).

| Layer | Simplified Stack Choice |
| :--- | :--- |
| **Frontend** | React 18 + TypeScript + Vite, Tailwind CSS, React Router v6, TanStack Query, Zustand |
| **Backend & Scheduler** | FastAPI (Python 3.11+), raw parameterized SQL transactions, in-process APScheduler |
| **Database & Storage** | Pure SQL (SQLite or MySQL/MariaDB via `.sql` schema/triggers) + local disk uploads with signed download tokens |
| **PDF Export** | Client-side `@react-pdf/renderer` (or native WeasyPrint) for formal school-branded transcripts |

---

## Sprint 1: Foundation, Pure SQL & Auth (Days 1–4)

**Goal:** Set up the pure SQL database, role-based login, and the shared navigation shell.

| Day | Component Focus | Key Deliverables |
| :--- | :--- | :--- |
| **Day 1** | Project & Pure SQL Schema | Initialize frontend and FastAPI folders; write `schema.sql` for all 11 tables with composite indexes and ANSI CHECK constraints. |
| **Day 2** | Triggers, Storage & Design System | Add `triggers.sql` (immutable `audit_logs`) and `seed.sql`; build local disk upload helper with signed tokens; configure CS Crest Tailwind colors. |
| **Day 3** | Auth & RBAC Guard | Build JWT login, role checks, and `LoginPage` with `ProtectedRoute` for Student, Teacher, Admin, and Reviewer roles. |
| **Day 4** | App Shell & Basic Admin Setup | Build `TopNavBar` (role-filtered tabs) plus Admin CSV user import and Category-to-Teacher Routing Matrix setup. |

> **Sprint 1 Checkpoint:** All 4 roles can log in against the pure SQL database, and an Admin can seed users and map categories to verifiers.

---

## Sprint 2: On-Duty (OD) Pipeline & Scheduler (Days 5–8)

**Goal:** Deliver bulk OD creation, automated post-event prompts, and one-click roster confirmation.

| Day | Component Focus | Key Deliverables |
| :--- | :--- | :--- |
| **Day 5** | OD Creation & Overlap Check | Build `POST /od-requests` with SQL date-overlap detection (no duplicate ODs) and `ODPage` sub-tabs. |
| **Day 6** | Bulk Roster Selector | Build student directory search API and `CreateODModal` with Grade/Section filters and CSV/Roll-No paste. |
| **Day 7** | Post-Event Scheduler & Card | Mount APScheduler (event-day prompt + 48h SLA escalation) and build `PostEventConfirmationCard` with absentee checkboxes. |
| **Day 8** | Atomic Publish & Directory | Build `POST /od-requests/{id}/confirm` (single SQL transaction publishing `SCHOOL_OD` entries + audit log) and `DirectoryPage`. |

> **Sprint 2 Checkpoint:** Teachers can file bulk ODs, uncheck absentees post-event, attach outcomes, and automatically publish verified entries.

---

## Sprint 3: External Achievements & Verification (Days 9–12)

**Goal:** Enable student external claims, deterministic category routing, and inline faculty verification.

| Day | Component Focus | Key Deliverables |
| :--- | :--- | :--- |
| **Day 9** | Submission Form & Routing | Build `SubmitAchievementPage` with proof uploader (PDF/JPG/PNG or URL) and automatic category-to-verifier routing. |
| **Day 10** | Status & Resubmission Loop | Build `MySubmissionsStatusTable` and `PUT /achievements/external/{id}` so students can edit and resubmit when clarification is requested. |
| **Day 11** | Verification Queue UI & API | Build split-pane `VerificationQueuePage` (pending list, category filter, sort) and Approve / Clarify / Reject / Reassign endpoints. |
| **Day 12** | Evidence Viewer & Publishing | Build inline `EvidenceViewer` (PDF zoom/pan + image preview) and atomic `EXTERNAL_VERIFIED` portfolio publishing on approval. |

> **Sprint 3 Checkpoint:** Students can submit external proofs, handle clarification requests, and faculty can review certificates inline and publish verified records.

---

## Sprint 4: Portfolio, PDF Export, Admin & Launch (Days 13–17)

**Goal:** Complete the formal portfolio showcase, PDF transcripts, notifications, admin governance, and testing.

| Day | Component Focus | Key Deliverables |
| :--- | :--- | :--- |
| **Day 13** | Student Portfolio Page | Build `PortfolioPage` (profile header, year/category/source/level filters, 2-column verified cards with provenance badges, private pending drawer). |
| **Day 14** | Formal PDF Transcript | Implement `ExportPDFButton` generating a clean, school-branded PDF summary containing only verified, non-revoked entries. |
| **Day 15** | Notifications & Email | Build `NotificationBellDropdown` (polling inbox with unread badge and deep links) and SMTP dispatch for OD confirmation prompts. |
| **Day 16** | Admin Governance Console | Complete `AdminPage` tabs: SLA Monitor (overdue ODs > 48h), Institutional Analytics, Immutable Audit Log Viewer, and Record Revocation modal. |
| **Day 17** | Governance QA & Handoff | Test all 4 end-to-end workflows, verify security/immutability rules, check upload permissions, and package the final build. |

> **Sprint 4 Checkpoint:** Complete institutional platform ready for launch with verified portfolios, PDF transcripts, and full auditability.

---

## Core Governance Rules to Verify on Day 17

- **Read-Only Verified Records:** Students cannot edit or delete any published achievement; only Admins can soft-revoke with a logged reason.
- **No Self-Verification:** No account may approve its own external claim or an OD event where it appears in the student roster.
- **Strict Publication Gate:** Unconfirmed ODs and pending/rejected external claims never appear on the public portfolio or PDF export.
- **Zero Social Mechanics:** No likes, comments, follower counts, feeds, or student-to-student messaging anywhere in the interface.
