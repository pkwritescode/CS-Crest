<div align="center">

<img src="./cs-crest/frontend/public/crest-logo.svg" alt="CS Crest Logo" width="84" />

# CS Crest

**Institutional Student Achievement & Verified Portfolio Registry**

*Capture → Route & Confirm → Verify → Publish → Showcase*

[![Frontend](https://img.shields.io/badge/Frontend-React_18_%2B_TypeScript-13294B?style=flat-square&logo=react&logoColor=61DAFB)](./TRD.md#3-frontend-architecture)
[![Backend](https://img.shields.io/badge/Backend-FastAPI_%2B_Python_3.11%2B-13294B?style=flat-square&logo=fastapi&logoColor=009688)](./TRD.md#4-backend-architecture-python)
[![Database](https://img.shields.io/badge/Database-Pure_SQL_(SQLite)-166534?style=flat-square&logo=sqlite&logoColor=white)](./TRD.md#6-database-architecture-pure-sql--sqlite)
[![Scheduler](https://img.shields.io/badge/Scheduler-APScheduler-B45309?style=flat-square)](#tech-stack)
[![Storage](https://img.shields.io/badge/Storage-Local_Disk_%2B_Signed_Tokens-334155?style=flat-square)](#tech-stack)

[Product Requirements (PRD)](./PRD.md) · [Technical Requirements (TRD)](./TRD.md) · [17-Day Sprint Roadmap](./SPRINT_ROADMAP.md) · [Codebase (`cs-crest/`)](./cs-crest/)

</div>

---

## Overview

**CS Crest** is a centralized, school-governed digital platform built to record, verify, and showcase the academic, co-curricular, and extracurricular accomplishments of enrolled students.

Unlike consumer networking platforms, CS Crest operates as a **formal, distraction-free institutional registry**—every displayed achievement is authenticated by school faculty or official administrative workflows, with zero social-media mechanics.

> [!IMPORTANT]
> **100% Verification Integrity:** Unconfirmed On-Duty (OD) events and pending or rejected external claims **never** appear on any student's published portfolio or formal PDF transcript.

---

## End-to-End Lifecycle

```mermaid
flowchart LR
    subgraph P1["Pipeline 1 · School-Authorized On-Duty (OD)"]
        A["Teacher Submits<br/>Bulk OD Roster"] --> B["Staged<br/>(Pending Event)"]
        B --> C["APScheduler Prompt<br/>on Event End Date"]
        C --> D["Teacher Confirms<br/>& Unchecks Absentees"]
    end

    subgraph P2["Pipeline 2 · External Achievement"]
        E["Student Submits Claim<br/>+ Mandatory Proof"] --> F["Deterministic<br/>Category Routing"]
        F --> G["Faculty Verifier<br/>Inline Review"]
    end

    D --> H["Atomic Publish<br/>Immutable Portfolio"]
    G -->|Approve| H
    G -->|Clarify| E
    H --> I["Formal Showcase<br/>& Branded PDF Export"]
```

---

## Core Workflows

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🏫 School-Authorized OD Pipeline</h3>
      <ul>
        <li><strong>Bulk Roster Creation:</strong> Filter by Grade/Section or paste CSV/Roll Numbers with SQL date-overlap detection.</li>
        <li><strong>Automated Prompts:</strong> In-process APScheduler dispatches post-event confirmation prompts and 48-hour SLA escalations.</li>
        <li><strong>Partial Attendance:</strong> Teachers uncheck absentees, attach competition outcomes, and publish verified <code>SCHOOL_OD</code> entries in one atomic SQL transaction.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🏅 External Achievement Verification</h3>
      <ul>
        <li><strong>Mandatory Evidence:</strong> Submissions require a PDF/JPG/PNG certificate or verifiable official URL.</li>
        <li><strong>Deterministic Routing:</strong> Automatically routed to the assigned departmental faculty verifier via the Category Routing Matrix.</li>
        <li><strong>Inline Review:</strong> Verifiers inspect proof in a sandboxed viewer and <em>Approve</em>, <em>Request Clarification</em>, <em>Reject</em> (with reason), or <em>Reassign Category</em>.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Roles & Governance

| Role | Primary Capabilities | Authority Boundary |
| :--- | :--- | :--- |
| **Student** | View verified portfolio, export PDF transcript, submit external claims, resubmit clarifications | **Strict Read-Only** on all published records |
| **Teacher (Coordinator)** | Create bulk OD requests, confirm post-event attendance, attach competition results | Can confirm only events they coordinate |
| **Teacher (Verifier)** | Review category-routed external claims, inspect evidence, approve/clarify/reject/reassign | Cannot self-verify or approve unrouted claims |
| **School Administrator** | Bulk CSV onboarding, Category Routing Matrix CRUD, SLA monitor, audit logs, revocations | Revocations require mandatory logged reason |
| **Authorized Reviewer** | View published student portfolios for college counseling, scholarships, or parent reviews | **Strict Read-Only** across verified portfolios |

> [!NOTE]
> **Immutable Audit Trail:** `audit_logs` is enforced at the database layer via SQL `BEFORE UPDATE` and `BEFORE DELETE` triggers (`RAISE(ABORT, ...)`), ensuring every approval, rejection, reassignment, and revocation is tamper-evident.

---

## Tech Stack

| Layer | Choice | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18 · TypeScript · Vite · Tailwind CSS | Institutional SPA (`#13294B` Navy / `#F4F6F9` Slate palette) |
| **State & Routing** | React Router v6 · TanStack Query · Zustand | RBAC route guards, server-state caching, auth store |
| **PDF & Evidence** | `@react-pdf/renderer` · `pdfjs-dist` · WeasyPrint | Sandboxed inline evidence viewer & school-branded transcripts |
| **Backend & API** | FastAPI · Python 3.11+ · Pydantic v2 | Versioned `/api/v1` REST endpoints & strict schema validation |
| **Database** | Pure SQL (SQLite · `aiosqlite`) | Raw parameterized SQL transactions, triggers, and seed scripts |
| **Scheduler & Files** | `APScheduler` · Local Disk (`uploads/`) | In-process SLA jobs & HMAC-signed short-lived download tokens |

---

## Repository Structure

```text
.
├── PRD.md                  # Product Requirements Document
├── TRD.md                  # Technical Requirements Document
├── SPRINT_ROADMAP.md       # 4-Sprint, 17-Day Implementation Plan
├── README.md
└── cs-crest/               # Application Monorepo
    ├── api/                # FastAPI v1 route controllers & OpenAPI 3.1 spec
    ├── backend/            # Core config, security, storage, domain services & scheduler
    ├── database/           # Pure SQL triggers & institutional seed scripts
    ├── frontend/           # React + TypeScript + Vite SPA
    └── .env.example        # Environment configuration template
```

---

<details>
<summary><strong>🚀 Quick Start (Local Development)</strong></summary>

1. **Configure Environment**
   ```bash
   cd cs-crest
   cp .env.example .env
   ```

2. **Initialize Pure SQL Database**
   Apply the SQL scripts in `cs-crest/database/init/` (`02_audit_triggers.sql` and `03_seed_data.sql`) after creating the schema tables.

3. **Start the FastAPI Backend**
   ```bash
   cd cs-crest/backend
   python3 -m venv .venv && source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```

4. **Start the Vite Frontend**
   ```bash
   cd cs-crest/frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173` (proxying `/api/v1` to `http://localhost:8000`).

</details>

<details>
<summary><strong>🗓️ 4-Sprint Roadmap Snapshot</strong></summary>

| Sprint | Days | Focus |
| :--- | :---: | :--- |
| **Sprint 1** | 1–4 | Pure SQL schema, audit triggers, local storage, JWT/RBAC, app shell, admin setup |
| **Sprint 2** | 5–8 | Bulk OD creation, overlap check, APScheduler prompts, atomic publishing, directory |
| **Sprint 3** | 9–12 | External submission form, category routing, inline evidence viewer, verification queue |
| **Sprint 4** | 13–17 | Student portfolio page, formal PDF transcript, notifications, admin console, QA |

See [`SPRINT_ROADMAP.md`](./SPRINT_ROADMAP.md) for day-by-day deliverables.

</details>
