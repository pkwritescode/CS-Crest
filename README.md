# CS Crest

> **A centralized, school-governed digital registry to record, verify, and showcase student academic, co-curricular, and extracurricular achievements.**

Unlike open consumer networking platforms, **CS Crest** operates as a formal, distraction-free institutional portfolio where **every published achievement is authenticated** by school faculty or official administrative workflows.

---

## Documentation

- [**Product Requirements Document (PRD)**](./PRD.md) — Vision, problem statement, roles, workflows, functional requirements, and governance rules.
- [**Technical Requirements Document (TRD)**](./TRD.md) — System architecture, API contracts, Pure SQL database design, and pagewise UI components.
- [**Component-Wise Sprint Roadmap**](./SPRINT_ROADMAP.md) — 4-sprint, 17-day implementation plan.

---

## Core Pipelines

CS Crest enforces a strict **Capture → Route & Confirm → Verify → Publish → Showcase** lifecycle with zero unverified records permitted on any public portfolio:

1. **School-Authorized On-Duty (OD) Conversion Pipeline**
   - Teachers submit bulk On-Duty requests for students representing the school at external exams, MUNs, Olympiads, or competitions (with SQL date-overlap detection).
   - Records are staged until the event concludes, when an in-process scheduler prompts the initiating teacher for confirmation.
   - Confirming attendance (and unchecking any absentees) atomically publishes verified `SCHOOL_OD` entries and post-competition outcomes to each participating student's portfolio.

2. **Category-Routed External Achievement Verification Pipeline**
   - Students submit achievements earned outside school-authorized events along with mandatory documentary proof (PDF/JPG/PNG or official URL).
   - Submissions are deterministically routed to the designated departmental verifier via the **Category-to-Teacher Routing Matrix**.
   - Faculty reviewers inspect evidence inline and **Approve & Publish**, **Request Clarification**, **Reject** (with mandatory remarks), or **Reassign Category**.

---

## Roles & Governance

| Role | Responsibilities & Access |
| :--- | :--- |
| **Student** | View personal verified portfolio, export formal PDF transcripts, submit external achievements, and respond to clarification requests. **Read-only** on all verified records. |
| **Teacher (Event Coordinator)** | Create bulk OD requests, confirm post-event attendance rosters, and attach competition outcomes. |
| **Teacher (Category Verifier)** | Review external achievement submissions routed to assigned categories, inspect evidence inline, and approve/clarify/reject/reassign. |
| **School Administrator** | Manage user onboarding (CSV bulk import), configure the Category-to-Teacher Routing Matrix, monitor OD/verification SLAs, view immutable audit logs, and revoke records with logged justification. |
| **Authorized Reviewers** | Strict read-only access to published, verified student portfolios (counselors, leadership, parents). |

### Non-Negotiable Governance Rules
- **Read-Only Verified Records:** Students cannot edit, backdate, or delete published entries.
- **No Self-Verification:** No account can verify its own external submission or an OD event in which it appears in the student roster.
- **Strict Publication Gate:** Unconfirmed ODs and pending/rejected external claims never appear on published portfolios or PDF exports.
- **Zero Social Mechanics:** No likes, comments, follower counts, algorithmic feeds, or student-to-student messaging.
- **Immutable Audit Trail:** `audit_logs` is protected by SQL `BEFORE UPDATE` and `BEFORE DELETE` triggers.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, React Router v6, TanStack Query, Zustand, `pdfjs-dist`, `@react-pdf/renderer` |
| **Backend & Scheduler** | FastAPI (Python 3.11+), Pydantic v2, raw parameterized SQL (`sqlite3` / `aiosqlite`), in-process `APScheduler`, WeasyPrint |
| **Database** | Pure SQL (SQLite / ANSI SQL) via `.sql` schema, triggers, and seed scripts |
| **File Storage** | Local disk storage (`uploads/`) with HMAC-signed short-lived download tokens |

---

## Repository Structure

```text
.
├── PRD.md                  # Product Requirements Document
├── TRD.md                  # Technical Requirements Document
├── SPRINT_ROADMAP.md       # 17-Day Component-Wise Sprint Roadmap
├── README.md
└── cs-crest/               # Application codebase
    ├── api/                # FastAPI v1 route controllers & OpenAPI 3.1 spec
    ├── backend/            # FastAPI core, domain services, & APScheduler workers
    ├── database/           # Pure SQL triggers & seed scripts
    ├── frontend/           # React + TypeScript + Vite SPA
    └── .env.example        # Environment variable template
```

---

## Quick Start (Local Development)

1. **Configure Environment:**
   ```bash
   cd cs-crest
   cp .env.example .env
   ```
2. **Initialize Database:**
   Apply the Pure SQL scripts in `cs-crest/database/init/` (`02_audit_triggers.sql` and `03_seed_data.sql` once schema tables are created).
3. **Run Backend:**
   ```bash
   cd cs-crest/backend
   python3 -m venv .venv && source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
4. **Run Frontend:**
   ```bash
   cd cs-crest/frontend
   npm install
   npm run dev
   ```
   The Vite dev server runs on `http://localhost:5173` and proxies `/api/v1` to `http://localhost:8000`.
