# Product Requirements Document (PRD): CS Crest

**Date:** November 27, 2026  
**Document Owner:** Product Management  
**Target Audience:** School Leadership, Academic Coordinators, Faculty Advisors, IT Administration, and Engineering Stakeholders

---

## 1. Project Name, Executive Summary, and Product Flow

### 1.1 Project Name
**CS Crest**

### 1.2 Executive Summary
**CS Crest** is a centralized, school-governed digital platform designed to record, verify, and showcase the academic, co-curricular, and extracurricular accomplishments of enrolled students. Unlike open, consumer-facing networking platforms, CS Crest operates as a formal, distraction-free institutional registry where every displayed achievement is authenticated by school faculty or official administrative workflows.

The system eliminates manual record-keeping gaps through two primary automated pipelines:
1. **School-Authorized On-Duty (OD) Conversion Pipeline:** When teachers submit bulk On-Duty requests for students representing the school at external examinations, Model United Nations (MUN) conferences, Olympiads, or inter-school competitions, the system tracks the event and automatically prompts the escorting teacher on or after the event date to confirm student participation. A simple confirmation ("Yes") automatically publishes the verified participation record to each participating student's portfolio.
2. **Category-Routed External Achievement Verification Pipeline:** Students may submit achievements earned independently outside school-authorized events. Based on the achievement category selected by the student, the system automatically routes the verification request and supporting evidence to the designated subject-matter or departmental teacher. Upon faculty approval, the achievement is formally published to the student's structured portfolio.

### 1.3 High-Level Product Flow
The end-to-end operational flow of CS Crest follows a strict **Capture → Verify → Publish → Showcase** lifecycle:
1. **Capture:** Achievement data enters the system either via a **Teacher-Submitted On-Duty (OD) Request** (bulk roster for school-sponsored events) or a **Student-Submitted External Achievement Form** (individual claim with documentary proof).
2. **Route & Confirm:**
   - For **OD Requests**, the system holds the roster in a *Pending Event Confirmation* state until the event date/conclusion, then dispatches an automated confirmation message to the submitting teacher.
   - For **External Achievements**, the system inspects the chosen category (e.g., STEM, Debate/MUN, Athletics, Visual/Performing Arts) and routes the request to the assigned departmental verifier's queue.
3. **Verify:** Only authorized faculty members can transition a record from *Pending* to *Verified* (via an affirmative confirmation reply for OD events, or an explicit approval action in the verification queue for external claims).
4. **Publish & Showcase:** Once verified, the record is immutably appended to the student's formal portfolio, organized cleanly by academic year, category, and verification tier for viewing by students, faculty, and authorized school stakeholders.

---

## 2. Problem Statement

Schools routinely sponsor, coordinate, and witness high volumes of student achievement across academic Olympiads, external examinations, debate circuits, cultural festivals, and athletic tournaments. However, the current institutional workflow suffers from four critical deficiencies:
1. **Disconnected On-Duty (OD) and Portfolio Lifecycles:** When teachers file On-Duty requests for large cohorts of students attending school-authorized events (e.g., external exams or MUNs), those records are used solely for attendance reconciliation. Once the event concludes, no automated mechanism exists to convert confirmed attendance into permanent, structured portfolio entries for the participating students.
2. **Unverified and Decentralized External Achievements:** Students frequently earn accolades in external competitions not directly organized by the school. Without a standardized submission and faculty-verification workflow, these accomplishments remain scattered across physical certificates, emails, or informal spreadsheets, making it impossible for the school to vouch for their authenticity.
3. **High Administrative and Faculty Overhead:** Manually collecting student certificates at the end of an academic year for annual reports, scholarship nominations, college recommendations, and institutional awards requires repetitive follow-ups by teachers and administrative staff, resulting in incomplete data and missed recognition.
4. **Absence of a Formal, Non-Distracting Institutional Showcase:** Existing digital platforms that allow profile building are either informal consumer networks ill-suited for a K–12 institutional environment—introducing social distractions, unverified self-reporting, and privacy concerns—or static internal databases that fail to present student growth in a clean, structured, and presentable format.

---

## 3. Users, Stakeholders, and Role Definitions

| Role in CS Crest | Primary Classification | Core Responsibilities | Access & Authority Level |
| :--- | :--- | :--- | :--- |
| **Student** | Primary End User (Profile Owner) | Views personal verified portfolio; submits external (non-school-authorized) achievement claims with documentary proof; tracks verification status. | **Read-Only** on verified portfolio items; **Create/Edit (Pre-Verification)** on own external achievement drafts. Cannot verify or alter published records. |
| **Teacher — Event Coordinator (OD Initiator)** | Primary Faculty User | Submits bulk On-Duty (OD) requests for school-authorized events; responds to post-event automated confirmation messages to validate actual student participation. | **Create** OD requests; **Confirm/Update** attendance rosters for events they initiated. |
| **Teacher — Category Verifier** | Departmental Faculty Reviewer | Receives external achievement verification requests routed by category; audits uploaded certificates/proof; approves, rejects (with reason), or requests clarification. | **Read/Review/Approve/Reject** external achievement submissions within assigned categories. |
| **School Administrator / Academic Coordinator** | System & Governance Owner | Configures academic years, achievement categories, and category-to-teacher routing matrices; manages user provisioning; audits OD and verification logs; generates institutional reports. | **Full Administrative & Audit Access** across all modules, rules, and institutional analytics. |
| **Authorized Reviewers (Counselors / Principal / Parents)** | Controlled Read-Only Stakeholders | Reviews verified student portfolios for college counseling, scholarship nominations, award committees, or parent-teacher reviews. | **Strict Read-Only** access to published, verified portfolios per institutional visibility policies. |

---

## 4. Goals and Success Criteria

### 4.1 Strategic Goals (Solution Mapping)
1. **Zero-Friction OD-to-Portfolio Conversion:** Eliminate duplicate data entry by transforming existing teacher On-Duty workflows into the primary source of verified school-authorized achievement records.
2. **100% Institutional Verification Integrity:** Ensure every achievement displayed on a student's public/institutional profile is backed by either a teacher-confirmed OD record or a category-verified external submission.
3. **Structured, Neat, and Formal Presentation:** Provide a clean, standardized, chronological, and categorized portfolio layout suitable for academic reviews, college counseling, and school showcases—completely free of social-media mechanics.
4. **Streamlined Faculty Workload:** Minimize teacher effort through one-click/single-reply OD confirmations and deterministic category routing that sends external requests only to the relevant subject-matter teacher.

### 4.2 Measurable Success Criteria & KPIs

| Objective | Success Criterion / KPI | Target Benchmark | Measurement Method |
| :--- | :--- | :--- | :--- |
| **OD Pipeline Efficiency** | Percentage of approved school-authorized OD events converted into verified student portfolio entries within 48 hours of event completion. | ≥ 95% conversion rate | System audit comparing total submitted OD events vs. confirmed & published portfolio records. |
| **External Verification SLA** | Average turnaround time from student external achievement submission to teacher verification decision. | ≤ 5 business days | Timestamp delta between `submitted_at` and `verified_at` / `rejected_at` in audit logs. |
| **Profile Completeness & Adoption** | Percentage of enrolled students with active, populated portfolios containing at least one verified record per academic term. | ≥ 85% active student coverage | Active student portfolio count divided by total enrolled student count. |
| **Data Integrity & Auditability** | Percentage of displayed portfolio entries possessing a traceable verifier ID, timestamp, and source reference (OD ID or proof document). | 100% traceability | Automated database integrity check; zero unverified records permitted in published view. |
| **Faculty Confirmation Friction** | Teacher response rate to the first automated post-event OD confirmation prompt. | ≥ 90% within 24 hours | Notification delivery logs vs. teacher confirmation response timestamps. |

---

## 5. User Workflows (Flowchart Specifications)

### 5.1 Workflow 1: Teacher — School-Authorized On-Duty (OD) to Portfolio Pipeline
- **Step 1:** Teacher Login
- **Step 2:** Select "Create On-Duty (OD) Request"
- **Step 3:** Enter Event Details (*Title, Category, Date(s), Venue, Organizing Body*)
- **Step 4:** Select Bulk Student Roster (*by Grade/Section/Search*)
- **Step 5:** Submit OD Form
  - *System Action:* Generates OD Request ID; Records marked "Pending Event"
- **Step 6:** Wait Until Event Date / Event Conclusion Trigger
- **Step 7:** System Sends Automated Confirmation Message to Submitting Teacher
  - *Prompt:* "Confirm participation for [Event Name] with listed student roster, and attach post-competition results (e.g., certificates, qualification to next levels, victories, and rounds reached)?"
- **Branch A — Teacher Replies "YES" (All Participated):**
  - Teacher inputs post-competition outcome details (e.g., awards won, highest round reached, or certificates) and confirms attendance roster
  - System automatically updates all listed students' portfolios with participation and achievement metadata
  - Status set to *Verified (School-Authorized)* and students are notified
  - Process Complete
- **Branch B — Teacher Selects "Modify Roster / Partial Attendance":**
  - Teacher unchecks absent students / marks no-shows
  - Teacher confirms updated roster
  - System updates only confirmed attendees' portfolios
  - Process Complete

### 5.2 Workflow 2: Student — External Achievement Submission & Portfolio Viewing
- **Step 1:** Student Login
- **Path A: View Portfolio**
  - Display neat, categorized profile (*Filter by Year / Category / School-Authorized vs. External*)
  - View verified entries (Read-Only) & pending submission status
  - Process Complete
- **Path B: Add External Achievement (Non-School-Authorized)**
  - Select "Add External Achievement"
  - Fill Form (*Title, Organizer, Date, Level/Award, Description*)
  - Select Achievement Category (*e.g., STEM, MUN/Debate, Sports, Arts*)
  - Upload Mandatory Proof (*Certificate PDF/Image, Official Result Link*)
  - Submit for Verification
  - System Auto-Routes query to designated category teacher (*Status on Student View = "Pending Verification"*)
  - Await Teacher Decision:
    - **If Approved:** Auto-published to student profile → Process Complete
    - **If Rejected / Clarification Needed:** Student notified with teacher remarks → Student edits & resubmits (if clarification) → Process Complete

### 5.3 Workflow 3: Category Verifier (Teacher) — External Achievement Verification
- **Step 1:** Teacher Login
- **Step 2:** Receive Notification: New External Achievement Assigned to Category Queue
- **Step 3:** Open "Verification Queue" Dashboard
- **Step 4:** Select Pending Student Submission
- **Step 5:** Inspect Details (*Student Name/Grade, Category, Event, Award, Uploaded Proof*)
- **Step 6:** Execute Decision:
  - **Option A: APPROVE**
    - System logs Verifier ID & Timestamp
    - Achievement automatically published to student portfolio
    - Student receives approval notification → Process Complete
  - **Option B: REQUEST CLARIFICATION**
    - Enter specific feedback (*e.g., "Certificate illegible"*)
    - Status set to *Action Required* and student notified to resubmit → Process Complete
  - **Option C: REJECT**
    - Enter mandatory rejection reason
    - Status set to *Rejected*, archived in audit log, and student notified → Process Complete

### 5.4 Workflow 4: School Administrator — Governance & Configuration
- **Start:** Admin Login
- **Module 1: Manage Users & Roles**
  - Provision Student, Teacher, and Admin Accounts
- **Module 2: Configure Category Routing Matrix**
  - Map Achievement Categories to Primary & Backup Verifier Teachers
- **Module 3: Monitor OD & Verification SLAs**
  - View Overdue OD Confirmations / Pending Verification Queues
- **Module 4: Audit & Export Institutional Reports**
  - View Immutable Logs / Generate Term-Wise Achievement Summaries

---

## 6. Functional Requirements

### 6.1 Authentication & Access Control (FR-AUTH)
- **FR-AUTH-01 — Student Login:** Students must authenticate using institutional credentials (e.g., school-issued email/SSO or Student ID + password) to access their personal dashboard and submission tools.
- **FR-AUTH-02 — Teacher Login:** Teachers must authenticate using institutional faculty credentials to access On-Duty submission forms, attendance confirmation prompts, and category verification queues.
- **FR-AUTH-03 — Administrator Login:** School administrators must authenticate via privileged credentials (with optional Multi-Factor Authentication) to access system configuration, routing matrices, and audit logs.
- **FR-AUTH-04 — Role-Based Access Control (RBAC):** The system must strictly enforce role-based permissions upon login, ensuring students cannot access faculty verification queues or other students' private drafts, and teachers only verify categories assigned to them (unless granted admin override).
- **FR-AUTH-05 — Session Management & Password Recovery:** The system must support secure session timeouts and an administrator-assisted or institutional-email-based credential recovery flow.

### 6.2 On-Duty (OD) Request & Automated Confirmation (FR-OD)
- **FR-OD-01 — Bulk OD Request Creation:** Teachers must be able to create a single On-Duty request for an event and attach a large cohort of students (via multi-select, grade/section filter, or CSV/ID paste).
- **FR-OD-02 — OD Event Metadata Capture:** The OD form must capture Event Title, Event Type (e.g., External Exam, MUN, Olympiad, Competition), Category, Start/End Date, Venue/Organizer, and Escorting Teacher(s).
- **FR-OD-03 — OD-to-Portfolio Staging:** Upon OD form submission, the system must automatically generate a linked *Pending Participation* portfolio staging record for every student in the OD roster without publishing it yet.
- **FR-OD-04 — Scheduled Post-Event Confirmation Prompt:** On the scheduled day of the event or immediately upon event conclusion, the system must automatically dispatch a confirmation message to the submitting teacher listing the event and student roster.
- **FR-OD-05 — One-Reply / "Yes" Confirmation Handling:** When the teacher confirms participation (via reply or dashboard interface), they can optionally or mandatorily input post-event outcome details (e.g., award level, position, rounds reached, certificates). The system immediately transitions all listed students' staged records to *Verified (School-Authorized)* along with the competition outcomes and publishes them to their profiles.
- **FR-OD-06 — Partial Attendance & Exception Handling:** Before or during confirmation, the teacher must be able to deselect absent students from the roster so that only students who actually participated receive the portfolio update.
- **FR-OD-07 — Confirmation Reminder Escalation:** If a teacher does not respond to the confirmation prompt within a configurable window (e.g., 48 hours), the system must send a follow-up reminder and flag the pending OD in the Administrator SLA dashboard.
- **FR-OD-08 — Post-Competition Details & Certificate Capture:** During the post-event confirmation phase, teachers must be able to attach competition results, awards, qualification details (e.g., rounds reached, victories), and certificates to the OD record for automated publication to student profiles.

### 6.3 External Achievement Submission & Routing (FR-EXT)
- **FR-EXT-01 — External Achievement Form:** Students must have access to a structured form to submit achievements earned outside school-authorized OD events, capturing Title, Organizing Body, Date, Achievement Level/Position, and Description.
- **FR-EXT-02 — Mandatory Category Selection:** Students must select an institutional category (e.g., Science & Math, Debate & MUN, Robotics/Tech, Sports, Performing Arts, Community Service) from a standardized dropdown list.
- **FR-EXT-03 — Documentary Evidence Upload:** The system must require at least one supporting artifact (e.g., certificate image/PDF, official result sheet, or verifiable URL) before allowing submission.
- **FR-EXT-04 — Deterministic Category Routing:** Immediately upon submission, the system must evaluate the selected category and automatically route the verification query to the designated teacher(s) mapped to that category.
- **FR-EXT-05 — Submission Status Tracking:** Students must be able to view the real-time status of their submitted external achievements (*Pending Verification, Clarification Requested, Verified,* or *Rejected*) along with verifier remarks.
- **FR-EXT-06 — Clarification Resubmission:** If a teacher marks a submission as *Clarification Requested*, the student must be able to edit the entry or upload a clearer document and resubmit it to the same verifier.

### 6.4 Faculty Verification & Audit Engine (FR-VER)
- **FR-VER-01 — Category Verification Queue:** Each verifier teacher must have a dedicated queue displaying all pending external achievement requests routed to their assigned categories, sorted by submission date.
- **FR-VER-02 — Evidence Viewer:** Teachers must be able to preview uploaded certificates (PDF/JPG/PNG) and external links directly within the verification interface without downloading untrusted files unnecessarily.
- **FR-VER-03 — Approve Action & Auto-Publish:** Approving an external achievement must automatically update the student's portfolio, attach a *Verified by [Teacher Name/Department]* badge, and notify the student.
- **FR-VER-04 — Reject / Request Clarification with Mandatory Remarks:** Rejecting a submission or requesting clarification must require the teacher to enter a brief explanatory remark so the student understands the decision.
- **FR-VER-05 — Verification Reassignment:** If a student misclassifies an achievement category, the receiving teacher must be able to reassign the request to the correct category queue with a single action.

### 6.5 Student Portfolio Display & Showcase (FR-PROF)
- **FR-PROF-01 — Structured Student Profile Header:** Each student portfolio must display formal institutional identity fields: Full Name, Admission/Roll Number, Grade & Section, Academic House/Track (if applicable), and Institutional Bio/Academic Focus.
- **FR-PROF-02 — Neat, Categorized Achievement Layout:** Verified achievements must be rendered in a clean, structured layout grouped by Category and Academic Year, clearly distinguishing between *School-Authorized (OD)* and *Verified External* achievements.
- **FR-PROF-03 — Search & Filter Within Portfolio:** Viewers must be able to filter a student's portfolio by Academic Year, Achievement Category, Verification Source, or Achievement Level (International, National, State, Inter-School).
- **FR-PROF-04 — Verification Badge & Provenance:** Every published entry must display its verification status, the verifying authority (e.g., "Verified by Department of Humanities" or "Confirmed via School OD #1042"), and date of verification.
- **FR-PROF-05 — Formal PDF / Transcript Export:** Students and administrators must be able to export a cleanly formatted, school-branded PDF Portfolio Summary for college applications, scholarships, or parent-teacher conferences.
- **FR-PROF-06 — Directory & Cohort Search:** Authorized teachers and administrators must be able to search and view student portfolios across grades and sections.

### 6.6 Automated Notifications & Messaging (FR-NOTIF)
- **FR-NOTIF-01 — Post-Event OD Confirmation Dispatch:** Automated message sent to the OD-submitting teacher on the event date/conclusion requesting confirmation ("Reply YES to confirm participation").
- **FR-NOTIF-02 — New Verification Query Alert:** Automated alert sent to the designated category teacher when a student submits an external achievement under their category.
- **FR-NOTIF-03 — Student Portfolio Update Alert:** Automated notification sent to students whenever an OD achievement or external achievement is verified and added to their profile, or when clarification/rejection occurs.
- **FR-NOTIF-04 — In-App Notification Center:** All users must have an in-app notification inbox logging all alerts, pending actions, and status updates.

### 6.7 System Administration & Governance (FR-ADM)
- **FR-ADM-01 — Category-to-Teacher Routing Matrix:** Administrators must be able to create, edit, and deactivate achievement categories and assign one or more primary/backup verifier teachers to each category.
- **FR-ADM-02 — Bulk Student & Faculty Onboarding:** Administrators must be able to import/sync student and teacher rosters via CSV or institutional directory integration at the start of each academic year.
- **FR-ADM-03 — Immutable Audit Log:** The system must maintain a tamper-evident audit trail of all OD submissions, confirmation replies, external achievement approvals/rejections, and administrative overrides.
- **FR-ADM-04 — Institutional Analytics Dashboard:** Administrators must have access to school-wide metrics (e.g., participation by category, pending verification backlog, top active grades).
- **FR-ADM-05 — Record Correction / Revocation:** Only Administrators (with logged justification) may edit or revoke a previously published verified achievement in the event of an error or academic integrity violation.

---

## 7. System Rules, Permissions, and Governance

### 7.1 Access & Immutability Rules (RULE-ACC)
- **RULE-ACC-01 (Student View-Only on Verified Records):** Students have strictly **view-only** access to any achievement once it has been verified and published to their portfolio. Students cannot edit, backdate, or delete verified entries.
- **RULE-ACC-02 (Faculty Update Authority):** Only authorized Teachers (for OD confirmation or assigned-category verification) and School Administrators have write/update permissions to transition an achievement into a *Verified* state.
- **RULE-ACC-03 (No Self-Verification):** No user account may approve or verify its own submission or an OD event in which the user is listed as a student participant.

### 7.2 On-Duty (OD) Conversion Rules (RULE-OD)
- **RULE-OD-01 (Confirmation Gate):** Submitting an On-Duty form alone **never** publishes an achievement to a student's portfolio. Publication is strictly gated behind the post-event teacher confirmation ("Yes" reply or roster confirmation).
- **RULE-OD-02 (Roster-Scoped Updates):** Automated portfolio updates triggered by an OD confirmation apply exclusively to the students marked as confirmed attendees on that specific OD request.
- **RULE-OD-03 (No Duplicate OD Entries):** If multiple teachers accidentally submit overlapping OD requests for the same student and same event date, the system must warn the user and prevent duplicate entries on the student's profile.
- **RULE-OD-04 (Post-Competition Detail Publishing):** Post-event achievements, certificates, and round progressions recorded by the initiating teacher during OD confirmation must be automatically displayed alongside the verified OD entry in the student portfolio.

### 7.3 External Achievement & Routing Rules (RULE-EXT)
- **RULE-EXT-01 (Mandatory Evidence):** An external achievement submission cannot be saved or routed without an attached documentary proof file or verifiable official URL.
- **RULE-EXT-02 (Deterministic Category Routing):** Routing to a verifying teacher is determined strictly by the selected achievement category as defined in the Administrator's Category-to-Teacher Routing Matrix.
- **RULE-EXT-03 (No Unverified Public Display):** Pending, draft, or rejected external submissions must remain strictly private to the submitting student and assigned verifier; they must never appear on the neat, published portfolio view.

### 7.4 Formal Presentation & Non-Social Media Rules (RULE-UI)
- **RULE-UI-01 (Zero Social Mechanics):** The platform shall not include peer-to-peer likes, endorsements, public comment threads, follower/connection counts, algorithmic feeds, or direct student-to-student messaging.
- **RULE-UI-02 (Standardized Visual Hierarchy):** All student portfolios must follow a uniform, formal institutional template so achievements are evaluated on merit and verified substance rather than profile customization.

### 7.5 Auditability & Compliance Rules (RULE-AUD)
- **RULE-AUD-01 (Mandatory Provenance Metadata):** Every published portfolio item must store and display its `source_type` (`School_OD` or `External_Verified`), `verifier_id`, and `verification_timestamp`.
- **RULE-AUD-02 (Justification for Rejections & Overrides):** Every external achievement rejection and every administrative post-publication edit/revocation must include a mandatory written reason recorded in the immutable audit log.
