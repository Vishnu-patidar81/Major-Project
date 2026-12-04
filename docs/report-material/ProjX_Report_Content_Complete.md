# CollabX – Collaborative Academic Project Management System

**B.Tech Computer Science & Engineering – Major Project Report Content**  
**College:** Indore Institute of Science & Technology (IIST), Indore  
**University:** Rajiv Gandhi Proudyogiki Vishwavidyalaya (RGPV), Bhopal  
**Academic Year:** 2026–2027

---

## ABSTRACT

Academic project management in engineering institutions involves coordinating students, faculty teachers, project guides, and administrators across multi-semester workflows. Traditional spreadsheet and paper-based processes cause fragmented records, misrouted project approvals, unbalanced guide workloads, and error-prone result compilation. **CollabX – Collaborative Academic Project Management System** is a full-stack MERN (MongoDB, Express.js, React, Node.js) web application engineered to centralize the complete academic project lifecycle. CollabX separates Academic Sessions from Study Years (1–4) and enforces strict role-based access control across Admin, Teacher/Class Teacher, Student, and Guide dashboards, including dual-mode Teacher/Guide switching. Students form class-scoped teams, select topics from an Admin-managed Project Idea Bank or submit custom proposals routed exclusively to their assigned Guide, log chronological meetings compiled into a single Consolidated Meeting Report PDF per group, and upload versioned deliverables. Assigned Guides monitor milestones and submit Entire Group or Individual Members marks, while Admin retains review, audited override, finalization, and automated PDF/CSV reporting controls.

---

## TABLE OF CONTENTS

- **CHAPTER 1 – INTRODUCTION** (1.1 Background, 1.2 Problem Statement, 1.3 Purpose / Objective, 1.4 Solution Approach, 1.5 Scope of the Project, 1.6 Existing System & Limitations)
- **CHAPTER 2 – METHODOLOGY** (2.1 Proposed Methodology, 2.2 Process Model Adopted, 2.3 Planning and Scheduling)
- **CHAPTER 3 – REQUIREMENTS AND ANALYSIS** (3.1 Problem Definition, 3.2 Feasibility Study, 3.3 Functional Requirements, 3.4 Non-Functional Requirements, 3.5 Technical Requirements)
- **CHAPTER 4 – TECHNOLOGY STACK** (4.1 Front-End Technology, 4.2 Back-End Technology, 4.3 Database, 4.4 APIs and Other Tools)
- **CHAPTER 5 – RESULT ANALYSIS** (5.1 Comparative Study of Results, 5.2 Data Flow Diagram, 5.3 User Interface Diagram, 5.4 Entity-Relationship Diagram, 5.5 Screenshots of Prototype)
- **CHAPTER 6 – CONCLUSION, LIMITATIONS AND FUTURE WORK** (6.1 Conclusion, 6.2 Limitations / Constraints, 6.3 Future Work)
- **REFERENCES**

---

# CHAPTER 1 – INTRODUCTION

## 1.1 Background

Academic project work is a core component of undergraduate engineering curricula, including the B.Tech Computer Science and Engineering program at Indore Institute of Science & Technology (IIST), Indore, affiliated with Rajiv Gandhi Proudyogiki Vishwavidyalaya (RGPV), Bhopal. Every academic session, students across multiple study years (Year 1 through Year 4) and sections form project teams, select problem statements, collaborate with faculty guides, attend periodic progress reviews, submit technical deliverables, and undergo milestone-based evaluations.

In traditional academic environments, this multi-month workflow is managed manually through spreadsheets, physical registers, email threads, and ad-hoc messaging groups. Class teachers maintain separate Excel sheets for student lists and group rosters; project ideas are submitted on paper or via generic forms; guide assignments are coordinated manually without automated capacity or domain balancing; meeting logs are maintained in individual word documents; and final marks are compiled manually across multiple faculty evaluators. This fragmented approach leads to data duplication, inconsistent tracking across academic sessions, delayed feedback, and high administrative overhead during result compilation.

To address these challenges, a centralized, role-based web platform is required that unifies the entire academic project lifecycle into a single source of truth. **CollabX – Collaborative Academic Project Management System** is a full-stack MERN (MongoDB, Express.js, React, Node.js) web application designed specifically for college project administration. CollabX structures institutional operations around distinct **Academic Sessions** (e.g., `2025-26`, `2026-27`) and **Study Years** (`1` to `4`), enforces strict role-based access control across **Admin**, **Teacher / Class Teacher**, **Student**, and **Guide** roles, and automates key deliverables including Consolidated Guide Allocation PDFs, Consolidated Group Meeting Report PDFs, and simplified Final Marks Report PDFs and CSV exports.

---

## 1.2 Problem Statement

Academic departments coordinating minor and major student projects face several recurring operational problems when relying on manual or disconnected tools:

1. **Manual Student and Group Management:** Student rosters, enrollment numbers, sections, and class transfers are tracked in static spreadsheets, making it difficult to identify ungrouped students or enforce group size limits and academic-year isolation.
2. **Difficulties in Project Idea Submission and Tracking:** Without a centralized Project Idea Bank and structured approval state (`not_submitted`, `pending`, `approved`, `rejected`), students lack clarity on approved problem statements, and ideas submitted before guide assignment risk being lost or routed to the wrong faculty member.
3. **Manual Guide Allocation:** Assigning faculty guides manually without visibility into faculty expertise domains and configurable `maxGroupCapacity` leads to unbalanced workloads and lacks an official, versioned allocation document.
4. **Lack of Centralized Meeting and Progress Records:** Periodic student-guide meetings and project milestones are often recorded inconsistently on paper or separate files, making it hard for students, guides, and administrators to inspect chronological meeting history or milestone completion percentages.
5. **Difficulty in Monitoring Student Submissions and Evaluations:** Tracking versioned document submissions (reports, SRS, PPTs) and separating initial guide-submitted marks from administrative corrections is error-prone without version control and audit trails.
6. **Manual Result Preparation and Reporting:** Consolidating individual and group-wise marks across classes, handling ungrouped students, and formatting printable PDF grade sheets and CSV exports manually consumes significant faculty time and risks transcription errors.

---

## 1.3 Purpose / Objective

The primary objective of **CollabX** is to provide an end-to-end digital platform that streamlines academic project execution, monitoring, and evaluation for engineering institutions. Specifically, CollabX aims to achieve the following objectives:

1. **Centralized Academic Project Management:** Consolidate all project data—sessions, classes, users, groups, ideas, meetings, progress, submissions, and marks—within a single MongoDB-backed system.
2. **Role-Based Dashboards:** Deliver dedicated interfaces and authorization boundaries for Admin, Teacher (Class Teacher), Student, and Guide users, including dual-view switching for Teachers who also serve as Guides (`isAlsoGuide`).
3. **Academic Session and Class Management:** Separate **Academic Sessions** (`AcademicYear`) from **Study Years** (`1–4`) and manage classes/sections (`AcademicClass`) with session completion (`Completed`) and permanent session deletion previews.
4. **Student and Teacher Management:** Support manual registration, bulk Excel/CSV import with row-level preview and validation, activation workflows, and class teacher assignments.
5. **Group Formation:** Enable students to create groups, invite or add eligible classmates within the same academic session and class, and enforce capacity rules.
6. **Project Idea Bank:** Maintain a simplified Admin-managed repository of `ProjectIdea` records (`problemStatement` and `description` with suggested tech stack), including Excel template download and bulk import.
7. **Guide Allocation:** Provide manual and domain/capacity-aware automatic guide allocation (`auto-assign-preview` / `auto-assign-confirm`) with direct effective assignment and a versioned Consolidated Guide Allocation PDF (`GuideAllocationReport`).
8. **Project Progress and Meeting Management:** Track five standard project milestones (`ProjectProgress`) with completion percentages and audit history, and maintain a chronological group meeting history (`Meeting`) compiled into one Consolidated Meeting Report PDF per group.
9. **Marks and Evaluation:** Empower assigned Guides to submit either **Entire Group** or **Individual Members** marks validated against `GradeConfig`, while allowing Admin review, override with mandatory reason and `auditHistory`, finalization, reopening, and publishing.
10. **Automated PDF and CSV Reports:** Programmatically generate printable PDFs (Guide Allocation PDF, Consolidated Meeting Report PDF, Class-wise / Complete-Year / Student / Group Marks Report PDFs) and filtered CSV exports.

---

## 1.4 Solution Approach

CollabX models the complete academic project lifecycle as a structured, chronologically ordered pipeline enforced by backend controllers, Mongoose schemas, and role-based middleware:

```
Admin creates Academic Session
  → Manages Study Years (1–4) & Classes/Sections
    → Creates Teachers & assigns Class Teachers
      → Teachers/Admin register or Excel-import Students
        → Students activate accounts & form Groups
          → Students submit Project Ideas (from Idea Bank or custom)
            → Admin assigns Guides (Manual or Auto-Allocation)
              → Assigned Guide reviews pending Project Ideas (Approve / Reject)
                → Guide, Students & Admin log chronological Meetings & update Progress milestones
                  → Assigned Guide submits Marks (Entire Group or Individual Members)
                    → Admin reviews, optionally overrides (with audit trail), finalizes & publishes Marks
                      → Automated PDF & CSV Reports are generated
```

### Handling Both Cases of Project Idea Submission

CollabX explicitly supports both orderings of Project Idea submission and Guide assignment without losing submissions or notifying the wrong recipient (`backend/controllers/projectController.js` and `backend/controllers/guideController.js`):

1. **Case 1 – Project Idea Submitted Before Guide Assignment:**
   - A student group submits a project idea (`POST /api/projects/submit`). The group's `projectDetails` and `projectStatus: 'pending'` are saved immediately in the `Group` document.
   - Because no guide is assigned yet (`!group.guide || group.guideStatus !== 'accepted'`), the system **does not** send any project review notification to Admin or to the Class Teacher.
   - Later, when Admin assigns a Guide (`PUT /api/guides/assign` or auto-allocation), `assignGuide` sets `guideStatus: 'accepted'` immediately (direct assignment without consent delay) and `notifyGuideAndGroup` checks whether `group.projectStatus === 'pending'` and `group.projectDetails?.title` exists. If so, it automatically sends a `'Project Idea Awaiting Review'` notification (linked to `/guide/approvals`) to the newly assigned Guide, with duplicate-notification prevention based on `submittedAt`.

2. **Case 2 – Project Idea Submitted After Guide Assignment:**
   - When a group already has an accepted assigned Guide (`group.guide && group.guideStatus === 'accepted'`) and submits a project idea (`POST /api/projects/submit`), `submitProject` saves `projectStatus: 'pending'` and sends a `'Project Idea Submitted for Review'` notification exclusively to `group.guide`.
   - Neither Admin nor Class Teachers receive approval requests, and backend authorization (`PUT /api/projects/:groupId/approve` and `reject`) restricts review decisions strictly to the currently assigned Guide (`isGuideForGroup`).

If Admin later reassigns the group to a new Guide, the previous Guide immediately loses review authorization (`403 Forbidden`) and the newly assigned Guide receives the pending review notification.

---

## 1.5 Scope of the Project

CollabX defines strict functional boundaries for each of its four user roles (`backend/utils/accessControl.js` and `backend/middleware/roleMiddleware.js`):

### 1. Admin
- Full institutional oversight across Academic Sessions (`AcademicYear`), Study Years (`1–4`), Classes/Sections (`AcademicClass`), Faculty (`teacher`, `guide`), and Students (`student`).
- Manages the Project Idea Bank (`ProjectIdea`), bulk Excel imports for Ideas and Teachers, Guide Allocation (manual and auto-allocation preview/confirm), and Consolidated Guide Allocation PDF finalization.
- Monitors any group's 9-tab profile (`/admin/groups/:groupId`), updates project progress milestones (recorded in `auditHistory`), adds or edits meeting records (with `editHistory`), reviews Guide-submitted marks, performs individual or group-wide marks overrides with mandatory reason and `auditHistory`, finalizes/reopens/publishes evaluations, configures `GradeConfig`, schedules presentations (`PresentationSchedule`), and exports Class-wise, Complete-Year, Group, and Student PDFs and CSVs.
- **Boundary:** Admin does **not** receive or act on Project Idea approval requests (returns `403 Forbidden` if attempted) and does **not** submit initial Guide marks (`POST /api/evaluations` is restricted to `teacher`/`guide`).

### 2. Teacher / Class Teacher
- Manages students within their assigned classes (`assignedClasses[]` / `academicClassRef`): manual student registration, Excel/CSV bulk import with preview, viewing class student rosters, monitoring class groups, identifying ungrouped students, and publishing class-level announcements (`Announcement`).
- **Boundary:** A Class Teacher **cannot** approve/reject project ideas, view/update Guide project progress, or submit evaluation marks for a class group unless that teacher is separately assigned as the Guide for that specific group (`isGuideForGroup`).

### 3. Student
- Logs in using email or enrollment number, completes first-login mandatory password change (`mustChangePassword`) or email-token activation (`activate-account`).
- Creates or joins a group within the same academic session/class, manages group members (Leader), submits a Project Idea or requests an idea change (`ideaChangeRequests`), logs meeting entries for their own group (`POST /api/meetings`), downloads their group's Consolidated Meeting Report PDF, tracks project progress milestones, uploads versioned file submissions (`Submission` via ImageKit), views presentations, and views their marks (`MyMarks`).
- **Boundary:** Students cannot edit or delete existing meeting entries (`403 Forbidden`), cannot access other groups' meeting reports or evaluations (`403 Forbidden`), and cannot modify marks.

### 4. Guide (and Teacher Acting in Guide Mode)
- A faculty user with `role === 'guide'` (or `role === 'teacher'` with `isAlsoGuide === true` switching to **Guide View** in the UI) can manage **only** the groups where they are the currently assigned Guide (`group.guide === user._id && group.guideStatus === 'accepted'`).
- Reviews and approves/rejects pending Project Ideas and idea change requests, updates 5-stage Project Progress milestones, reviews/approves versioned student file submissions, adds meeting entries and downloads Consolidated Meeting Report PDFs, sends group-targeted announcements, participates in group chat (`Socket.IO`), and submits marks (**Entire Group** or **Individual Members**) for assigned groups.
- **Boundary:** A Guide cannot evaluate or access another Guide's group (`403 Forbidden`) and cannot overwrite Admin-finalized evaluations (`403 Forbidden`).

---

## 1.6 Existing System & Limitations

In the traditional manual workflow, academic project coordination relies on disconnected spreadsheets, paper forms, and informal communication channels. Table 1.1 contrasts the existing manual system against the implemented CollabX system.

| Functional Area | Existing Manual System | Proposed & Implemented CollabX System |
|---|---|---|
| **Student Management** | Maintained in separate class-wise Excel sheets; difficult to track enrollment duplicates, class transfers, or activation status. | Centralized `User` collection scoped by `AcademicYear` and `AcademicClass`; supports Excel/CSV bulk import with preview, duplicate detection, and class transfers. |
| **Group Formation** | Students submit paper lists or Google Forms; teachers manually verify class/section eligibility and duplicate memberships. | Self-service group formation (`Group`) restricted to eligible classmates in the same academic session and class, preventing duplicate membership. |
| **Project Submission** | Project titles submitted via physical forms or email; ideas lost or misrouted if submitted before guide allocation. | Structured `ProjectIdea` bank + `Group.projectDetails` workflow; preserves `pending` submissions before guide assignment and routes review exclusively to the assigned Guide. |
| **Guide Allocation** | Manual assignment on spreadsheets without automated workload balancing or standardized distribution reports. | Manual and domain/capacity-aware auto-allocation (`auto-assign-preview` / `confirm`) with immediate effect and one-click Consolidated Guide Allocation PDF (`GuideAllocationReport`). |
| **Meetings** | Separate paper logs or standalone per-meeting files; high risk of missing entries or unverified edits. | Structured chronological `Meeting` history appended per group; auto-incremented `meetingNumber`, Admin edit audit trail, and one Consolidated Meeting Report PDF per group. |
| **Progress Tracking** | Informal verbal updates; no standardized milestone percentage or historical update log. | Five standardized milestones (`ProjectProgress`) with automatic percentage calculation and `auditHistory` tracking Guide and Admin updates. |
| **Evaluation** | Evaluators enter marks into separate sheets; no protection against accidental overwrites or separation of Guide vs. Admin marks. | Guide submits **Entire Group** or **Individual Members** marks (`Evaluation`); `originalSubmission` preserves Guide marks while Admin overrides record mandatory reason and `auditHistory`. |
| **Result Generation** | Manual aggregation of marks, percentages, and grades across classes; prone to calculation errors. | Automated `buildStudentResultRows` backed by versioned `GradeConfig`, separating Guide Marks and Admin Final Marks and including ungrouped students as `Pending`. |
| **Report Management** | Manually formatted Word/PDF documents prepared at semester end. | Programmatic PDFKit generation for Guide Allocation PDF, Consolidated Meeting Report PDF (`Meeting Date` \| `Topic Discussed`), and simplified Marks Report PDF (`Student Name (Enrollment)` \| `Group Name` \| `Project Title` \| `Marks`), plus filtered CSV export. |

---

# CHAPTER 2 – METHODOLOGY

## 2.1 Proposed Methodology

CollabX was developed following a structured, modular full-stack engineering methodology designed to ensure clean separation of concerns, strict role-based security, and reliable database persistence. The development lifecycle consisted of the following nine stages:

1. **Requirement Collection:** Functional requirements were gathered around real institutional workflows at IIST, covering Academic Session isolation, Study Year (`1–4`) separation, Class Teacher vs. Guide role separation, Project Idea Bank management, Guide Allocation, Consolidated Meeting Reports, and Milestone-based Evaluation with Admin override.
2. **System Analysis:** Workflows were decomposed into four role-specific domains (Admin, Teacher, Student, Guide) and mapped to data boundaries. Edge cases—such as submitting a project idea prior to guide assignment, reassigning a guide mid-review, concurrent PDF regeneration, and preserving original Guide marks after Admin overrides—were analyzed prior to implementation.
3. **Database Design:** Fourteen Mongoose schemas were designed for MongoDB (`projx_development`), establishing normalized `ObjectId` references (`academicYearRef`, `academicClassRef`, `guide`, `leader`, `members`, `group`) alongside embedded subdocuments for audit trails (`auditHistory`, `editHistory`, `originalSubmission`, `publishedGrades`).
4. **Frontend Development:** Built as a Single Page Application (SPA) using React 18, Vite, Tailwind CSS, and React Router v6. Role-specific pages were organized under `frontend/src/pages/{Admin,Teacher,Student,Guide,Auth,Common}` with shared components (`PageLayout`, `Sidebar`, `Navbar`, `ProtectedRoute`, `Modal`, `NotificationPanel`, `GroupChat`).
5. **Backend Development:** Implemented with Node.js and Express.js using a clean `routes → middleware → controllers → models/utils` architecture (`backend/server.js`).
6. **API Integration:** Frontend components communicate with backend REST endpoints via a centralized Axios instance (`frontend/src/services/api.js`) that automatically attaches JWT `Bearer` tokens and handles authentication state through `AuthContext` and `AcademicYearContext`.
7. **Authentication and Authorization:** Implemented stateless JWT authentication (`protect` middleware in `authMiddleware.js`), `bcryptjs` password hashing, rate-limited login (`rateLimitMiddleware.js`), role middleware (`authorize(...)`), and fine-grained resource-level checks (`accessControl.js`: `isTeacherForGroup`, `isGuideForGroup`, `isMemberOfGroup`, `canAccessGroup`).
8. **Module Integration:** Real-time group chat and live notifications were integrated via Socket.IO (`sockets/socketHandler.js` and `SocketContext.jsx`), file uploads via Multer and ImageKit (`Submission`), Excel import/export via `xlsx`, and programmatic PDF generation via `pdfkit` (`utils/pdfGenerator.js`).
9. **Testing and Deployment:** API workflows, role authorization (`403` checks), database isolation, PDF stream contents, and frontend production builds (`vite build`) were verified through automated Node.js integration/regression scripts against local MongoDB (`projx_development`) before pushing to the private GitHub repository.

### Client–Server–Database Communication Architecture

When a user interacts with the React frontend in the browser:
1. User actions trigger an Axios HTTP request (e.g., `POST /api/evaluations` or `GET /api/meetings/group/:groupId/consolidated-pdf`) with `Authorization: Bearer <JWT>`.
2. Express routes pass the request through `protect` (verifies JWT and loads `req.user`) and `authorize(...)` (checks `req.user.role`).
3. The controller validates inputs, applies resource-level checks from `accessControl.js` (e.g., verifying `isGuideForGroup`), and executes Mongoose queries or atomic updates against MongoDB.
4. For PDF downloads, `pdfGenerator.js` streams PDFKit output into a Base64-encoded buffer returned as JSON (`{ pdfBase64, filename }`), which the frontend decodes into a `Blob` for instant browser download.
5. For real-time group chat, `socket.io-client` maintains a persistent WebSocket connection to the Express HTTP server, emitting and receiving `chat:message` events persisted in the `ChatMessage` collection.

---

## 2.2 Process Model Adopted

CollabX adopted the **Iterative and Incremental Agile Software Development Model**.

### Why Agile Was Selected
- **Evolving Academic Workflows:** Institutional rules (such as removing Guide consent in favor of direct assignment, separating Teacher and Guide views, simplifying Project Idea Bank fields, and refining PDF report layouts) required rapid iteration without rewriting the entire system.
- **Early Module Verification:** Delivering working vertical slices (Authentication → Academic Structure → Groups & Ideas → Guide Allocation → Meetings & Progress → Evaluations & Reports) enabled end-to-end verification after each increment.
- **Reduced Integration Risk:** Continuous integration between React pages and Express/MongoDB endpoints prevented late-stage integration failures.

### Iterative Development Phases Observed in CollabX
1. **Core Foundation:** User authentication (`User`), role middleware, group formation (`Group`), basic meetings (`Meeting`), and initial evaluations (`Evaluation`).
2. **Academic Structure & Role Separation:** Separation of `AcademicYear` and `AcademicClass`, Teacher class-scoping (`assignedClasses[]`), dual-role Teacher/Guide switching (`isAlsoGuide`), and `accessControl.js` centralization.
3. **Idea Bank & Guide Allocation Automation:** Simplified 2-field `ProjectIdea` bank with Excel import, direct Guide assignment (removing pending consent delays), domain/capacity-aware auto-allocation (`auto-assign-preview` / `confirm`), and Consolidated Guide Allocation PDF (`GuideAllocationReport`).
4. **Evaluation Governance & Consolidated Reporting:** Versioned `GradeConfig`, Guide-only primary evaluation (`Entire Group` and `Individual Members` modes), Admin override with `originalSubmission` preservation and `auditHistory`, one Consolidated Meeting Report PDF per group, and simplified 2-column Meeting PDF and 4-column Marks PDF with enrollment numbers.

*(Note: Exact historical sprint dates are not recorded in repository metadata and are marked "Needs verification" where institutional sign-off dates are required.)*

---

## 2.3 Planning and Scheduling

Because exact calendar dates for earlier development sprints are not stored in the repository commit history, Table 2.1 presents a realistic **estimated** 16-week academic project schedule aligned with the actual modules implemented in CollabX. *(Exact calendar dates: Needs verification against college project diary.)*

| Phase | Activity / Module | Estimated Duration | Key Deliverables in CollabX |
|---|---|---|---|
| **Phase 1** | Requirement Analysis & System Design | Weeks 1–2 *(Estimated)* | Role matrix (Admin, Teacher, Student, Guide), workflow definitions, UI/API planning |
| **Phase 2** | Database Design | Week 3 *(Estimated)* | 14 Mongoose schemas (`User`, `AcademicYear`, `AcademicClass`, `Group`, `ProjectIdea`, `Meeting`, `Evaluation`, `GradeConfig`, etc.) |
| **Phase 3** | Authentication & Security | Week 4 *(Estimated)* | `authRoutes.js`, JWT `protect`, `bcryptjs`, rate limiting, first-login password change, account activation |
| **Phase 4** | Admin Module | Weeks 5–6 *(Estimated)* | Academic Year & Class management, Faculty management, Project Idea Bank + Excel import, Session completion/deletion |
| **Phase 5** | Teacher Module | Week 7 *(Estimated)* | Class-scoped Teacher dashboard, manual student creation, Excel/CSV bulk student import with preview, announcements |
| **Phase 6** | Student Module | Weeks 8–9 *(Estimated)* | Group formation, eligible classmate selection, Project Idea submission & change requests, file submissions, My Marks |
| **Phase 7** | Guide Module & Allocation | Weeks 10–11 *(Estimated)* | Guide allocation (manual + auto-allocation preview/confirm), Guide Idea approval workflow, Progress & Submission review |
| **Phase 8** | Reports, Meetings & PDF Generation | Weeks 12–13 *(Estimated)* | `pdfGenerator.js` (Guide Allocation PDF, Consolidated Meeting PDF, Marks Report PDFs), CSV exports, Admin overrides |
| **Phase 9** | Integration Testing & Refinement | Week 14 *(Estimated)* | End-to-end backend regression suites, role isolation (`403`) tests, PDF stream verification, Vite production build |
| **Phase 10** | Deployment & Documentation | Weeks 15–16 *(Estimated)* | Private GitHub repository setup (`Major-Project`), `.env.example`, `README.md`, and B.Tech Project Report compilation |

---

# CHAPTER 3 – REQUIREMENTS AND ANALYSIS

## 3.1 Problem Definition

Engineering institutions running multi-year student project programs require a unified software system capable of enforcing academic governance across sessions, classes, and evaluation stages. Operationally, administrators must isolate each Academic Session (`2025-26`, `2026-27`), map students to specific Study Years (`1–4`) and Classes/Sections, coordinate Guide allocation without overloading faculty, and compile accurate final marks. Technically, the system must guarantee:

- Strict role-based authorization so that Class Teachers cannot approve project ideas or evaluate groups unless explicitly assigned as the group's Guide, and Students cannot view or alter other groups' records.
- Non-destructive auditability so that Guide-submitted marks remain preserved in `originalSubmission` even after Admin overrides, and Admin edits to meetings or progress are logged in `editHistory` / `auditHistory`.
- Consistent, printable PDF and CSV outputs generated directly from verified MongoDB records.

**Primary System Users:**
1. **Admin** (Department / Project Coordinator)
2. **Teacher / Class Teacher** (Class-level coordinator; optionally dual-roled as Guide)
3. **Student** (Group Leader or Group Member)
4. **Guide** (Assigned Faculty Mentor & Primary Evaluator)

---

## 3.2 Feasibility Study

### 3.2.1 Technical Feasibility
CollabX is built entirely on proven, widely supported JavaScript/MERN technologies present in the repository:
- **Frontend:** React (`^18.3.1`), Vite (`^5.3.1`), React Router DOM (`^6.24.0`), Tailwind CSS (`^3.4.4`), Axios (`^1.7.2`), `date-fns`, `react-icons`, `react-hot-toast`, and `socket.io-client`.
- **Backend:** Node.js with Express.js (`^4.19.2`), Mongoose (`^8.4.1`) for MongoDB ODM, and `cors` / `dotenv`.
- **Authentication & Security:** JSON Web Tokens via `jsonwebtoken` (`^9.0.2`), password hashing via `bcryptjs` (`^2.4.3`), and custom login rate limiting (`rateLimitMiddleware.js`).
- **Real-Time Communication:** Socket.IO (`^4.8.3`) for group chat rooms and live event updates.
- **PDF & Excel Processing:** `pdfkit` (`^0.15.0`) for programmatic server-side PDF generation, `xlsx` (`^0.18.5`) for Excel template generation and bulk import parsing, and `json2csv` / manual CSV formatting for exports.
- **File Uploads & Email:** `multer` (`^2.5.0`) for multipart file/Excel handling, ImageKit integration for student document storage, and `nodemailer` (`^6.9.13`) for transactional/OTP emails.
- **Hosting & Deployment:** Standard Node.js runtime and MongoDB instance (local `mongodb://127.0.0.1:27017/projx_development` or cloud MongoDB Atlas + Node/static hosting).

Because all components use standard web protocols and open-source packages, the system is fully technically feasible.

### 3.2.2 Economic Feasibility
- **Software & Licensing Cost:** Zero licensing fees during development and academic operation, as all core technologies (Node.js, React, Vite, Express, MongoDB Community Edition, PDFKit, Tailwind CSS, Git/GitHub) are open-source or offer free developer tiers.
- **Infrastructure & Operational Cost:** Can be hosted on existing college lab servers or low-cost cloud tiers *(exact institutional hosting budget: Needs verification)*. ImageKit and SMTP services offer free/low-cost tiers suitable for academic cohorts.
- **Maintenance Cost:** Low ongoing maintenance due to modular MVC-style backend organization, reusable frontend components, and automated schema validation.

### 3.2.3 Operational Feasibility
- **Role-Based Dashboards:** Each user lands on a tailored dashboard (`/admin/academic-years/:yearId`, `/teacher/dashboard`, `/student/dashboard`, `/guide/dashboard`) exposing only relevant actions, reducing training effort.
- **Dual-Mode Support:** Faculty who act as both Class Teacher and Guide switch seamlessly between **Teacher View** and **Guide View** in the sidebar without needing two separate accounts.
- **Bulk Onboarding & Templates:** Excel template downloads and preview-before-confirm imports for Students, Teachers, and Project Ideas significantly reduce manual data-entry time for faculty and administrators.

---

## 3.3 Functional Requirements

Table 3.1 lists the implemented functional requirements grouped by user role. Any incomplete or legacy-placeholder items are explicitly marked.

### Admin Functional Requirements
| ID | Requirement | Implementation Status |
|---|---|---|
| FR-A1 | **Academic Session Management:** Create (`YYYY-YY` uniqueness), update, mark `Completed`, and permanently delete sessions with dependency preview. | Implemented (`AcademicYears.jsx`, `adminController.js`) |
| FR-A2 | **Study Year & Class Management:** Configure applicable Study Years (`1–4`) per session and create/edit/delete `AcademicClass` sections with Class Teacher assignment. | Implemented (`ClassAndStudentManagement.jsx`, `ClassOverview.jsx`) |
| FR-A3 | **Teacher Management:** Create/edit/toggle faculty accounts, set `maxGroupCapacity`, `expertiseDomains`, `isAlsoGuide`, and bulk import teachers via Excel/CSV. | Implemented (`FacultyManagement.jsx`, `adminController.js`) |
| FR-A4 | **Student Management & Excel Import:** Search/filter students across sessions, transfer classes, view full profiles, and bulk import students. | Implemented (`ManageStudents.jsx`, `StudentsWithoutGroup.jsx`) |
| FR-A5 | **Project Idea Bank:** Add, update, delete simplified 2-field ideas (`problemStatement`, `description`), download Excel template, preview, and confirm bulk import. | Implemented (`ProjectIdeaBank.jsx`, `projectController.js`) |
| FR-A6 | **Guide Allocation & Guide Allocation PDF:** Manual assignment, domain/capacity-aware auto-assign preview & confirm, and finalized versioned Consolidated Guide Allocation PDF per `(AcademicYear, studyYear)`. | Implemented (`GuideAssign.jsx`, `guideController.js`) |
| FR-A7 | **Group Monitoring & Progress:** View 9-tab `GroupDetails`, update group milestones/progress with `auditHistory`. | Implemented (`GroupDetails.jsx`, `progressController.js`) |
| FR-A8 | **Meeting Management:** View all meetings, add new entries, edit existing entries with `editHistory`, and download Consolidated Meeting Report PDF. | Implemented (`AdminMeetings.jsx`, `GroupDetails.jsx`, `meetingController.js`) |
| FR-A9 | **Marks Monitoring, Override & Final Reports:** View Guide vs. Admin Final marks, override marks (group or individual) with mandatory reason and `auditHistory`, finalize/reopen/publish results, configure `GradeConfig`, and export CSV + Class/Year/Group/Student PDFs. | Implemented (`MarksManagement.jsx`, `evaluationController.js`) |
| FR-A10 | **Presentation Scheduling:** Configure panels, rooms, break windows, faculty availability, generate conflict-checked slots, and publish schedules. | Implemented (`PresentationScheduler.jsx`, `presentationController.js`); Note: GroupDetails Tab 7 shows `PresentationPlaceholder` text rather than embedding the slot directly. |

### Teacher / Class Teacher Functional Requirements
| ID | Requirement | Implementation Status |
|---|---|---|
| FR-T1 | **Teacher Login & Assigned Class Dashboard:** Authenticate and view metrics scoped to assigned classes (`assignedClasses[]` / `academicClassRef`). | Implemented (`TeacherDashboard.jsx`) |
| FR-T2 | **Student Creation & Excel/CSV Import:** Register individual students or bulk import via `.xlsx`/`.csv` template with preview and validation. | Implemented (`Teacher/ManageStudents.jsx`, `teacherController.js`) |
| FR-T3 | **Student List, Group Monitoring & Ungrouped Students:** View students, groups, and ungrouped students belonging to assigned classes. | Implemented (`teacherController.js`, `groupController.js`) |
| FR-T4 | **Class Announcements:** Publish announcements with optional attachments targeted to assigned classes. | Implemented (`TeacherAnnouncements.jsx`, `announcementController.js`) |

### Student Functional Requirements
| ID | Requirement | Implementation Status |
|---|---|---|
| FR-S1 | **Enrollment Number / Email Login & Password Change:** Log in with email or enrollment number; enforce mandatory password change on first login and support account activation/OTP reset. | Implemented (`Login.jsx`, `ChangePassword.jsx`, `ActivateAccount.jsx`) |
| FR-S2 | **Group Creation & Member Management:** Create a group, search eligible classmates from the same session/class, add or remove members (Leader). | Implemented (`GroupFormation.jsx`, `groupController.js`) |
| FR-S3 | **Project Idea Submission & Change Request:** Select from Idea Bank or submit custom idea; request post-approval idea changes for Guide review. | Implemented (`GroupFormation.jsx`, `projectController.js`) |
| FR-S4 | **Meeting Management & Consolidated Report:** Any group member can add meeting entries (`Topic`, `Next Task`, `Completed Date`) and download the group's Consolidated Meeting Report PDF. | Implemented (`BookMeeting.jsx`, `StudentDashboard.jsx`, `meetingController.js`) |
| FR-S5 | **Progress Tracking, File Submission & Marks Visibility:** View milestone progress, upload versioned files (`FileSubmission.jsx`), view published Guide Allocation PDF & presentations, and view evaluation marks (`MyMarks.jsx`). | Implemented (`StudentDashboard.jsx`, `FileSubmission.jsx`, `MyMarks.jsx`) |

### Guide Functional Requirements
| ID | Requirement | Implementation Status |
|---|---|---|
| FR-G1 | **Assigned Groups & Project Idea Reviews:** View assigned groups (`guideStatus: 'accepted'`) and approve/reject pending Project Ideas and idea change requests. | Implemented (`GuideDashboard.jsx`, `ProjectApprovals.jsx`) |
| FR-G2 | **Project Progress & Student Submissions:** Update 5-stage milestone progress and review/approve versioned student file submissions with optional review attachments. | Implemented (`ProjectProgress.jsx`, `GuideSubmissions.jsx`) |
| FR-G3 | **Meeting Management & Consolidated Report:** Add meeting entries for assigned groups and download each group's Consolidated Meeting Report PDF. | Implemented (`GuideMeetings.jsx`, `GuideDashboard.jsx`) |
| FR-G4 | **Group-Wise & Individual Marks Entry:** Submit marks via **Option 1: Entire Group** or **Option 2: Individual Members** validated against `GradeConfig.maxMarks` (blocked once Admin-finalized). | Implemented (`MarksManagement.jsx`, `evaluationController.js`) |
| FR-G5 | **Presentations & Announcements:** View published presentation schedules and send announcements to assigned groups. | Implemented (`PresentationScheduleView.jsx`, `GuideAnnouncements.jsx`) |

*(Note on Legacy/Unused UI Files: `frontend/src/pages/Guide/ConsentForms.jsx` and `frontend/src/pages/Teacher/TeacherReports.jsx` exist in the codebase from earlier iterations but are not mounted in `App.jsx` active routes because Guide consent was replaced by direct assignment and Teacher evaluations were moved strictly to Guide View.)*

---

## 3.4 Non-Functional Requirements

1. **Security:** Passwords are hashed using `bcryptjs` before persistence; sensitive PDF signature fields (`guideSignatureOtp`, `verificationCode`) are never rendered in consolidated PDFs; `.env` secrets are excluded from version control.
2. **Authentication:** Stateless JWT (`Bearer` token) verification on all protected endpoints via `protect` middleware, paired with login rate limiting (`loginRateLimiter`) to mitigate brute-force attempts.
3. **Authorization:** Two-layer enforcement combining role-level `authorize(...)` middleware and resource-level ownership helpers (`isGuideForGroup`, `isTeacherForGroup`, `isMemberOfGroup`). Unauthorized actions consistently return HTTP `403 Forbidden`.
4. **Performance:** MongoDB compound indexes on `AcademicYear`, `AcademicClass`, `Notification`, and `ChatMessage`; lean queries and `Promise.all` parallel fetches in dashboard/report builders; Vite-bundled frontend assets.
5. **Reliability:** Atomic MongoDB updates (`findOneAndUpdate` with `__v` optimistic concurrency check in `adminOverrideEvaluation`, and fencing-token lease ownership in `regenerateConsolidatedMeetingPDF`).
6. **Scalability:** Modular Express route/controller separation and session-scoped querying (`academicYearRef`) allow multi-year institutional datasets to grow without cross-session interference.
7. **Maintainability:** Centralized access control (`accessControl.js`), input normalizers (`normalizers.js`), notification helper (`notificationHelper.js`), and shared PDF table rendering (`pdfGenerator.js`).
8. **Usability:** Role-tailored sidebars, persistent Academic Year selector for Admin, dark/light theme support (`ThemeContext`), toast feedback (`react-hot-toast`), and printable PDF downloads.
9. **Data Integrity:** Mongoose schema validators, unique compound indexes (e.g., preventing duplicate classes per session or duplicate `GuideAllocationReport` per session/study year), and immutable `originalSubmission` + `auditHistory` / `editHistory` arrays.
10. **Responsive Design:** Tailwind CSS responsive breakpoints (`sm:`, `md:`, `lg:`) with mobile card views alongside desktop tables and collapsible sidebar drawer.
11. **Error Handling:** Global Express error handler (`server.js`), structured HTTP status codes (`400`, `401`, `403`, `404`, `409`, `500`), and frontend Axios response error handling.
12. **Backup and Recovery:** MongoDB database (`projx_development`) supports standard `mongodump` / `mongorestore` backups; Admin session deletion includes a preview step (`delete-preview`) before permanent cascade removal.

---

## 3.5 Technical Requirements

### 3.5.1 Hardware Requirements
- **Development Environment:** 64-bit multi-core processor (Intel Core i5 / AMD Ryzen 5 or equivalent), minimum 8 GB RAM (16 GB recommended), minimum 10 GB free disk space for Node.js, MongoDB, and dependencies.
- **Client / End-User Usage:** Any desktop, laptop, tablet, or smartphone capable of running a modern web browser (minimum 2 GB RAM, 1280×720 or mobile viewport).

### 3.5.2 Software Requirements
- **Operating System:** Windows 10/11 (development environment), macOS, or Linux.
- **IDE / Editor:** Visual Studio Code (or equivalent code editor).
- **Runtime & Package Manager:** Node.js (v18+ recommended; verified on Node.js v22.18.0) and npm.
- **Frontend Stack:** React `18.3.1`, Vite `5.3.1`, React Router DOM `6.24.0`, Tailwind CSS `3.4.4`, Axios `1.7.2`, Socket.IO Client `4.8.3`.
- **Backend Stack:** Express `4.19.2`, Mongoose `8.4.1`, JSON Web Token `9.0.2`, bcryptjs `2.4.3`, PDFKit `0.15.0`, Multer `2.5.0`, XLSX `0.18.5`, Nodemailer `6.9.13`, Socket.IO `4.8.3`, json2csv `6.0.0-alpha.2`.
- **Database:** MongoDB (local `projx_development` or MongoDB Atlas).
- **Browser & Version Control:** Google Chrome / Microsoft Edge / Firefox; Git and GitHub (`Major-Project` private repository).

### 3.5.3 Network Requirements
- **Connectivity:** Localhost/LAN connectivity for development and campus deployment, or broadband internet access for cloud deployment and ImageKit/SMTP integration.
- **Client–Server Communication:** HTTP/HTTPS REST API calls between React (`http://localhost:5173` in dev) and Express (`http://localhost:5000` in dev) with CORS credentials enabled.
- **Real-Time Communication:** WebSocket / HTTP long-polling via Socket.IO for bidirectional group chat events.
- **Database Connectivity:** TCP connection from Node.js/Mongoose to MongoDB (`mongodb://127.0.0.1:27017/projx_development` in local setup).

---

# CHAPTER 4 – TECHNOLOGY STACK

## 4.1 Front-End Technology

The CollabX frontend (`frontend/`) is a Single Page Application (SPA) built with modern React tooling:

| Technology | Version (`package.json`) | Purpose & Usage in CollabX |
|---|---|---|
| **React.js** | `^18.3.1` | Component-based UI library powering all role dashboards, forms, modals, and data tables. |
| **Vite** | `^5.3.1` | Fast ES-module development server (`vite --host`) and production bundler (`vite build` outputting `frontend/dist/`). |
| **JavaScript (ES2022+)** | — | Primary implementation language for all `.jsx` components, contexts, hooks, and service modules. |
| **Tailwind CSS** | `^3.4.4` | Utility-first CSS framework (configured in `tailwind.config.js` with `postcss` and `autoprefixer`) enabling responsive mobile-first layouts and dark mode (`ThemeContext`). |
| **React Router DOM** | `^6.24.0` | Declarative client-side routing in `App.jsx` paired with `ProtectedRoute.jsx` for role-based route guarding and mandatory password-change redirects. |
| **React Context API** | Built-in | Global state management across `AuthContext.jsx` (user session, JWT, dual-mode `activeMode`), `AcademicYearContext.jsx` (persistent Admin session selector), `SocketContext.jsx`, and `ThemeContext.jsx`. |
| **Axios** | `^1.7.2` | Configured HTTP client (`frontend/src/services/api.js`) with request interceptors attaching JWT `Bearer` tokens and handling API responses. |
| **Socket.IO Client** | `^4.8.3` | Real-time WebSocket client (`SocketContext.jsx`) powering live group chat (`GroupChat.jsx`) and dashboard unread message badges. |
| **React Hot Toast** | `^2.4.1` | Non-blocking toast notifications for form submissions, API errors, and PDF export feedback. |
| **React Icons (`react-icons/fi`)** | `^5.2.1` | Feather icon set used consistently across sidebars, cards, tables, and action buttons. |
| **date-fns** | `^3.6.0` | Relative timestamp formatting (e.g., `formatDistanceToNow`) in chat summaries and dashboards. |

---

## 4.2 Back-End Technology

The CollabX backend (`backend/`) is a modular REST + WebSocket API server (`backend/server.js`):

| Technology | Version (`package.json`) | Purpose & Usage in CollabX |
|---|---|---|
| **Node.js** | v18+ (verified v22.18.0) | Server-side JavaScript runtime executing the Express API and PDF/Excel processors. |
| **Express.js** | `^4.19.2` | Web framework mounting 14 modular route groups (`/api/auth`, `/api/groups`, `/api/projects`, `/api/guides`, `/api/meetings`, `/api/evaluations`, `/api/notifications`, `/api/chat`, `/api/admin`, `/api/teacher`, `/api/announcements`, `/api/progress`, `/api/submissions`, `/api/presentations`), global 404, and error handlers. |
| **Mongoose** | `^8.4.1` | MongoDB Object Data Modeling (ODM) providing schema validation, pre-save hooks, compound indexes, and `populate()` queries. |
| **JSON Web Token (`jsonwebtoken`)** | `^9.0.2` | Issues and verifies signed JWTs in `authMiddleware.js` (`protect`) for stateless authentication. |
| **bcryptjs** | `^2.4.3` | Salted password hashing in `User.js` pre-save hooks and password comparison during login/password change. |
| **Socket.IO** | `^4.8.3` | Real-time room-based group chat (`backend/sockets/socketHandler.js`) emitting `chat:message` and meeting events. |
| **Custom Middleware** | — | `authMiddleware.js` (`protect`), `roleMiddleware.js` (`authorize`), `rateLimitMiddleware.js` (`loginRateLimiter`), and `utils/accessControl.js` (`isGuideForGroup`, `isTeacherForGroup`, `isMemberOfGroup`, `canAccessGroup`). |
| **PDFKit** | `^0.15.0` | Programmatic server-side PDF generation in `backend/utils/pdfGenerator.js` returning Base64 PDFs for Guide Allocation, Consolidated Meetings, and Marks Reports. |
| **Multer** | `^2.5.0` | Multipart form-data middleware (`memoryStorage` with 5 MB limit and extension filtering) for Excel/CSV imports and file submissions. |
| **XLSX (`xlsx`)** | `^0.18.5` | Generates `.xlsx` import templates and parses uploaded `.xlsx`/`.xls`/`.csv` workbooks for Students, Teachers, and Project Ideas. |
| **Nodemailer** | `^6.9.13` | SMTP email service (`backend/utils/emailService.js`) for account activation links and OTP password reset flows. |
| **CORS & dotenv** | `^2.8.5` / `^16.4.5` | Cross-origin resource sharing (`http://localhost:5173`, `http://localhost:3000`) and `.env` environment configuration. |

---

## 4.3 Database

CollabX uses **MongoDB** (`projx_development` in local development) with **15 Mongoose models** under `backend/models/`. Unlike SQL foreign keys, MongoDB stores `ObjectId` references (`ref`) alongside embedded subdocuments for history and audit trails.

| Model | Purpose | Key Fields | Relationships & Associated Workflow |
|---|---|---|---|
| **AcademicYear** | Represents an Academic Session (e.g., `2026-27`). | `name`, `normalizedName` (unique), `status` (`Active`/`Completed`/`Archived`), `studyYears` (`['1'..'4']`), `createdBy` | Referenced by `AcademicClass`, `User`, `Group`, `GuideAllocationReport`, and `PresentationSchedule` to isolate sessions. |
| **AcademicClass** | Represents a class/section within a session. | `academicYear`, `name`, `department`, `year`, `section`, `classTeacher`, `isActive` | Belongs to `AcademicYear`; unique per `(academicYear, normalizedDepartment, year, normalizedSection)`; references `User` (`classTeacher`). |
| **User** | Stores Admin, Teacher, Guide, and Student accounts. | `name`, `email` (unique), `password`, `role` (`student`/`guide`/`teacher`/`admin`), `enrollmentNumber` (sparse unique), `facultyId` (sparse unique), `academicYearRef`, `academicClassRef`, `assignedClasses[]`, `expertiseDomains[]`, `maxGroupCapacity`, `isAlsoGuide`, `mustChangePassword` | Scoped to `AcademicYear` & `AcademicClass`; Teachers hold `assignedClasses[]` and optional dual-role `isAlsoGuide`. |
| **Group** | Represents a student project team and its lifecycle. | `groupName`, `leader`, `members[]`, `projectDetails` (`selectedIdeaId`, `title`, `description`, `domain`, `techStack`), `ideaChangeRequests[]`, `projectStatus`, `guide`, `guideStatus`, `guideAssignmentHistory[]`, `academicYearRef`, `academicClassRef`, `consolidatedMeetingReport` (`pdfData`, `version`, `requestedSeq`, `generatedSeq`) | References `User` (`leader`, `members`, `guide`), `ProjectIdea`, `AcademicYear`, `AcademicClass`. Stores single consolidated meeting PDF metadata. |
| **ProjectIdea** | Admin-managed Project Idea Bank. | `problemStatement`, `description`, `isActive`, `createdBy` | Referenced optionally by `Group.projectDetails.selectedIdeaId`; multiple groups may select the same idea. |
| **GuideAllocationReport** | Versioned Consolidated Guide Allocation PDF. | `academicYear`, `studyYear` (`1–4`), `version`, `allocationHash`, `pdfData`, `fileName`, `groupCount`, `isFinalized` | Unique per `(academicYear, studyYear)`; generated by Admin and downloadable by Students/Faculty of that session & year. |
| **Meeting** | Structured chronological meeting log entries per group. | `group`, `guide`, `createdBy`, `createdByRole` (`student`/`guide`/`admin`), `meetingNumber`, `topic`, `nextTask`, `completedDate`, `status`, `editHistory[]` | Linked to `Group` and `User`; appended chronologically and compiled into `Group.consolidatedMeetingReport`. |
| **ProjectProgress** | 5-milestone project progress tracker per group. | `group` (unique), `milestones[]` (`milestoneId`, `title`, `status`, `remarks`), `progressPercentage`, `updatedBy`, `auditHistory[]` | 1-to-1 with `Group`; updated by assigned Guide or Admin with `auditHistory` tracking. |
| **Submission** | Versioned student deliverable uploads. | `title`, `submissionType`, `submittedBy`, `submittedTo`, `versions[]` (`versionNumber`, `fileUrl`, `imageKitFileId`, `status`, `review`), `status`, `reviewedBy` | Linked to `User` (`submittedBy`, `submittedTo`, `reviewedBy`); supports multi-version review attachments. |
| **Evaluation** | Milestone-based group/individual marks & audit history. | `group`, `milestone`, `milestoneType`, `maxMarks`, `entryMode` (`group`/`individual`), `studentMarks[]`, `evaluatedBy`, `isFinalized`, `isPublished`, `publishedGrades[]`, `originalSubmission`, `auditHistory[]` | Linked to `Group` and `User`. Preserves `originalSubmission` before Admin overrides and locks grades upon publishing. |
| **GradeConfig** | Versioned grading scale and default max marks. | `key` (`default` unique), `version`, `maxMarks`, `ranges[]` (`grade`, `minPercentage`, `maxPercentage`), `history[]` | Validated for 0–100% continuity; historical versions ensure published evaluations remain immutable. |
| **Notification** | In-app notification records. | `recipient`, `sender`, `title`, `message`, `type`, `isRead`, `link`, `relatedEntity`, `entityModel` | Linked to `User` and polymorphic entity (`Group`, `Meeting`, `PresentationSchedule`, `GuideAllocationReport`). |
| **Announcement** | Targeted notices with file attachments. | `title`, `topic`, `message`, `attachments[]`, `createdBy`, `creatorRole`, `targetType` (`class`/`groups`/`year`), `targetAcademicYear`, `targetClassRef`, `targetGroups[]`, `readBy[]` | Targeted by Admin (year/class), Teacher (class), or Guide (assigned groups). |
| **ChatMessage** | Real-time group discussion messages. | `group`, `sender`, `senderRole`, `message`, `readBy[]` | Indexed by `(group, createdAt)` for Socket.IO group chat history. |
| **PresentationSchedule** | Panel & slot-based presentation timetable. | `academicYearRef`, `title`, `status` (`draft`/`published`), `version`, `config` (`rooms`, `panels`, `facultyAvailability`), `slots[]`, `unscheduledGroups[]`, `conflicts[]` | Scoped to `AcademicYear`; references `Group` and `User` (`facultyIds`). |

---

## 4.4 APIs and Other Tools

All backend endpoints are exposed under `/api/*` in `backend/server.js` and protected by JWT authentication (`protect`) and role/resource authorization. Table 4.1 summarizes representative actual endpoints across all modules.

| Module | Representative Endpoints | Purpose |
|---|---|---|
| **Authentication** (`/api/auth`) | `POST /login`, `POST /register`, `POST /change-password`, `GET /me`, `POST /forgot-password`, `POST /reset-password`, `POST /activate-account` | Rate-limited login (email or enrollment), activation, OTP reset, and profile retrieval. |
| **Admin** (`/api/admin`) | `GET/POST /academic-years`, `GET/DELETE /academic-years/:id/permanent`, `GET/POST /classes`, `GET/POST /users`, `GET /groups/:groupId/full-details`, `POST /teachers/import/preview` | Session lifecycle, class & faculty management, 9-tab group inspection, and bulk teacher import. |
| **Teacher** (`/api/teacher`) | `GET /classes`, `GET /students/template`, `POST /students/manual`, `POST /students/import/preview`, `POST /students/import/confirm` | Class-scoped student registration and Excel/CSV bulk import with preview. |
| **Groups** (`/api/groups`) | `POST /`, `GET /my-group`, `GET /eligible-students`, `POST /add-member`, `DELETE /remove-member/:memberId`, `GET /guide-groups`, `GET /all` | Group formation, classmate filtering, and role-scoped group listing. |
| **Projects & Idea Bank** (`/api/projects`) | `GET/POST/PUT/DELETE /ideas`, `POST /ideas/import/preview`, `POST /submit`, `GET /pending`, `PUT /:groupId/approve`, `PUT /:groupId/reject`, `POST /:groupId/idea-change-request` | 2-field Project Idea Bank, Excel import, student idea submission, and Guide-only review. |
| **Guide Allocation** (`/api/guides`) | `GET /available`, `PUT /assign`, `POST /auto-assign-preview`, `POST /auto-assign-confirm`, `POST /allocation-report/finalize`, `GET /allocation-reports/:reportId/pdf` | Manual & domain/capacity auto-allocation, plus Consolidated Guide Allocation PDF. |
| **Meetings** (`/api/meetings`) | `POST /`, `PUT /:meetingId`, `GET /my-meetings`, `GET /guide-meetings`, `GET /all`, `GET /group/:groupId/consolidated-pdf` | Chronological meeting log creation, Admin controlled edit (`editHistory`), and single Consolidated Meeting Report PDF download. |
| **Progress** (`/api/progress`) | `GET /dashboard`, `GET /group/:groupId`, `PUT /group/:groupId` | 5-milestone progress dashboard and Guide/Admin updates with `auditHistory`. |
| **Submissions** (`/api/submissions`) | `POST /`, `GET /my-submissions`, `GET /guide`, `PUT /:id/review` | Versioned student file uploads (Multer + ImageKit) and Guide review. |
| **Evaluations & Results** (`/api/evaluations`) | `POST /`, `GET /my-marks`, `GET /all`, `GET /results`, `PUT /:evalId/finalize`, `PUT /:evalId/publish`, `PUT /:evalId/admin-override`, `GET/PUT /grade-config`, `GET /reports/pdf`, `GET /export/csv`, `GET /export/pdf` | Guide group/individual marks entry, Admin override with `auditHistory`, GradeConfig, and Class/Year/Student/Group PDF & CSV exports. |
| **Notifications, Chat & Presentations** | `/api/notifications`, `/api/chat/:groupId`, `/api/announcements`, `/api/presentations` | In-app notifications, Socket.IO chat persistence, targeted announcements, and presentation scheduling. |

**Development & Version Control Tools:**
- **Git & GitHub:** Source code is version-controlled with Git and hosted on the private GitHub repository `https://github.com/Vishnu-patidar81/Major-Project` (`main` branch).
- **Build & Verification Tools:** Vite (`npm run build`) for production frontend bundling and Node.js integration/regression scripts against local MongoDB (`projx_development`).

---

# CHAPTER 5 – RESULT ANALYSIS

## 5.1 Comparative Study of Results

To evaluate the effectiveness of CollabX, the implemented platform is compared qualitatively against the traditional manual project management process across all core academic workflows. *(No fabricated runtime benchmarks are claimed; verification results are drawn strictly from executed backend regression suites and frontend production builds.)*

| Workflow Dimension | Traditional Manual Process | Implemented CollabX System | Observed Verification Outcome |
|---|---|---|---|
| **Student Data Management** | Disconnected Excel files per section; manual checks for duplicate enrollment numbers or class transfers. | Centralized `User` records scoped by `AcademicYear` & `AcademicClass`, with `.xlsx`/`.csv` template preview import and transfer APIs. | Verified session isolation and duplicate-enrollment rejection in backend scripts. |
| **Group Formation** | Paper forms; manual verification of classmate eligibility and group size. | Self-service `GroupFormation` filtering eligible classmates by session/class; blocks duplicate memberships. | Enforced at controller and database query levels (`groupController.js`). |
| **Project Submission & Review** | Emails or paper forms; ideas submitted before guide assignment frequently misrouted to Class Teachers. | `ProjectIdea` bank + `Group.projectDetails` workflow; `pending` ideas preserved before guide assignment and routed exclusively to the assigned Guide. | Passed all 10 regression tests for pre/post-guide submission, reassignment, and `403` enforcement for Admin/Class Teacher. |
| **Guide Allocation** | Manual assignment without capacity balancing or standardized distribution PDFs. | Manual + domain/capacity-aware auto-allocation preview/confirm and versioned Consolidated Guide Allocation PDF (`GuideAllocationReport`). | Generates deterministic PDF per `(AcademicYear, studyYear)`. |
| **Project Monitoring & Meetings** | Paper diaries or separate per-meeting documents; difficult to audit edits. | 5-milestone `ProjectProgress` + chronological `Meeting` history compiled into one Consolidated Meeting Report PDF (`Meeting Date` \| `Topic Discussed`). | Passed all regression & PDF stream tests; verified stale cache invalidation and chronological ordering. |
| **Evaluation & Marks** | Separate spreadsheets; risk of overwriting evaluator marks without history. | Guide submits `Entire Group` or `Individual Members` marks; Admin overrides preserve `originalSubmission` and log `auditHistory`. | Passed all 17 regression tests covering Guide isolation (`403`), Admin override, finalization lock, and reopen history. |
| **Result & Report Generation** | Manual calculation and formatting of class grade sheets. | Automated `buildStudentResultRows` + PDFKit 4-column Marks Report PDF (`Student Name (Enrollment)` \| `Group Name` \| `Project Title` \| `Marks`) and filtered CSV. | Verified via decoded PDF stream inspection across Class, Year, and Grade Sheet PDFs including ungrouped `Pending` students. |

---

## 5.2 Data Flow Diagram

### DFD Level 0 (Context Diagram)

Level 0 illustrates the external entities (**Admin**, **Teacher**, **Student**, **Guide**) interacting with the centralized **CollabX System** and **MongoDB** data store.

```mermaid
flowchart LR
    Admin["Admin"] -->|Session, Class, Faculty, Ideas, Guide Allocation, Overrides, Report Requests| CollabX(("0.0\nProjX Academic Project\nManagement System"))
    Teacher["Teacher / Class Teacher"] -->|Student Registration, Bulk Import, Class Announcements| CollabX
    Student["Student"] -->|Group Formation, Project Idea, Meetings, File Submissions| CollabX
    Guide["Guide"] -->|Idea Reviews, Progress Updates, Meetings, Marks Entry| CollabX

    CollabX -->|Dashboards, PDF Reports, CSV Exports, Audit Logs| Admin
    CollabX -->|Class Rosters, Group Lists, Announcements| Teacher
    CollabX -->|Consolidated Meeting PDF, Marks, Progress, Notifications| Student
    CollabX -->|Assigned Groups, Pending Ideas, Submissions, Meeting PDF| Guide

    CollabX <-->|Read / Write Collections & Audit Histories| DB[("MongoDB\nprojx_development")]
```

**Explanation:** All four user roles authenticate via JWT and exchange structured JSON/multipart requests with the CollabX Express server. CollabX enforces role and ownership rules before persisting or querying documents in MongoDB and returning role-scoped views or Base64 PDFs.

### DFD Level 1 (Detailed Diagram)

Level 1 decomposes CollabX into its core functional processes and MongoDB collections.

```mermaid
flowchart TD
    Admin["Admin"] --> P1["1.0 Auth & Session Setup"]
    Teacher["Teacher"] --> P1
    Student["Student"] --> P2["2.0 Group & Idea Management"]
    P1 -->|Users, AcademicYears, AcademicClasses| D1[("Users / Years / Classes")]

    Admin --> P3["3.0 Guide Allocation & PDF"]
    D1 --> P3
    D2[("Groups / ProjectIdeas")] --> P3
    P2 <--> D2
    P3 -->|Assigned Guide + Allocation PDF| D2
    P3 -->|Pending Idea Notification| Guide["Guide"]

    Guide --> P4["4.0 Idea Review, Progress & Meetings"]
    Student --> P4
    Admin --> P4
    P4 <--> D3[("Meetings / Progress / Submissions")]
    P4 -->|Consolidated Meeting PDF| D2

    Guide --> P5["5.0 Evaluation & Marks Entry"]
    P5 -->|originalSubmission + studentMarks| D4[("Evaluations / GradeConfig")]
    Admin --> P6["6.0 Admin Override, Finalize & Reports"]
    D4 <--> P6
    D1 --> P6
    D2 --> P6
    P6 -->|Marks PDFs, Class CSV, Results| Admin
    P6 -->|Published Marks| Student
```

**Explanation:** Process `1.0` establishes authenticated users, sessions, and classes. Process `2.0` handles group formation and project idea submissions (`D2`). Process `3.0` allocates Guides and notifies them of any pending ideas. Process `4.0` manages Guide idea approvals, 5-stage progress milestones, versioned submissions, and chronological meetings compiled into a single Consolidated Meeting PDF per group. Process `5.0` records Guide-submitted marks, and Process `6.0` enables Admin overrides (preserving `originalSubmission`), finalization, and PDF/CSV report generation.

---

## 5.3 User Interface Diagram

Each role in CollabX accesses a dedicated navigation hierarchy enforced by `ProtectedRoute.jsx` and rendered via `Sidebar.jsx` and `PageLayout.jsx`.

```mermaid
flowchart TD
    Auth["/login | /register | /activate-account | /forgot-password"] --> RoleCheck{"Authenticated Role"}

    RoleCheck -->|admin| AdminNav["Admin Sidebar + Persistent Year Selector"]
    AdminNav --> A1["/admin/academic-years/:yearId\n(AcademicYearDashboard.jsx)"]
    AdminNav --> A2["/admin/ideas\n(ProjectIdeaBank.jsx)"]
    AdminNav --> A3["/admin/students & /admin/faculty\n(ManageStudents.jsx, FacultyManagement.jsx)"]
    AdminNav --> A4["/admin/guide-assign\n(GuideAssign.jsx)"]
    AdminNav --> A5["/admin/marks\n(MarksManagement.jsx - Results & Overrides)"]
    AdminNav --> A6["/admin/groups/:groupId\n(GroupDetails.jsx - 9 Tabs)"]
    AdminNav --> A7["/admin/meetings & /admin/presentations\n(AdminMeetings.jsx, PresentationScheduler.jsx)"]

    RoleCheck -->|teacher| TeacherNav["Teacher Sidebar (Class Teacher View)"]
    TeacherNav --> T1["/teacher/dashboard (TeacherDashboard.jsx)"]
    TeacherNav --> T2["/teacher/students (Teacher/ManageStudents.jsx)"]
    TeacherNav --> T3["/teacher/announcements (TeacherAnnouncements.jsx)"]
    TeacherNav -.->|"if isAlsoGuide = true"| GuideNav

    RoleCheck -->|guide| GuideNav["Guide Sidebar (Guide View)"]
    GuideNav --> G1["/guide/dashboard (GuideDashboard.jsx)"]
    GuideNav --> G2["/guide/approvals (ProjectApprovals.jsx)"]
    GuideNav --> G3["/guide/progress (ProjectProgress.jsx)"]
    GuideNav --> G4["/guide/meetings (GuideMeetings.jsx)"]
    GuideNav --> G5["/guide/submissions (GuideSubmissions.jsx)"]
    GuideNav --> G6["/guide/marks (MarksManagement.jsx - Group/Individual)"]

    RoleCheck -->|student| StudentNav["Student Sidebar"]
    StudentNav --> S1["/student/dashboard (StudentDashboard.jsx)"]
    StudentNav --> S2["/student/group (GroupFormation.jsx)"]
    StudentNav --> S3["/student/meetings (BookMeeting.jsx)"]
    StudentNav --> S4["/student/submissions (FileSubmission.jsx)"]
    StudentNav --> S5["/student/marks (MyMarks.jsx)"]
```

**Navigation Structure Notes:**
- **Admin:** Uses a persistent Academic Year dropdown in `Sidebar.jsx` that scopes dashboards, student/group tables, meetings, and reports to the selected session.
- **Teacher / Guide Dual Mode:** A faculty user with `role === 'teacher'` and `isAlsoGuide === true` sees a **Teacher View / Guide View** toggle in `Sidebar.jsx`, switching cleanly between `/teacher/*` (class management) and `/guide/*` (assigned group mentorship, idea approvals, and marks).

---

## 5.4 Entity-Relationship Diagram

In MongoDB, relationships are modeled via `ObjectId` references (`ref`) and embedded subdocuments rather than SQL foreign keys.

```mermaid
erDiagram
    ACADEMIC_YEAR ||--o{ ACADEMIC_CLASS : "contains (academicYear)"
    ACADEMIC_YEAR ||--o{ USER : "scopes (academicYearRef)"
    ACADEMIC_YEAR ||--o{ GROUP : "scopes (academicYearRef)"
    ACADEMIC_YEAR ||--o{ GUIDE_ALLOCATION_REPORT : "has (academicYear + studyYear)"
    ACADEMIC_CLASS ||--o{ USER : "enrolls / assigns (academicClassRef)"
    ACADEMIC_CLASS ||--o{ GROUP : "groups (academicClassRef)"

    USER ||--o{ GROUP : "leads / joins (leader, members)"
    USER ||--o{ GROUP : "mentors (guide)"
    PROJECT_IDEA ||--o{ GROUP : "selected by (selectedIdeaId)"

    GROUP ||--o{ MEETING : "records (group)"
    GROUP ||--|| PROJECT_PROGRESS : "tracks (group unique)"
    GROUP ||--o{ EVALUATION : "assessed in (group)"
    GROUP ||--o{ CHAT_MESSAGE : "discusses in (group)"
    USER ||--o{ SUBMISSION : "uploads / reviews (submittedBy, reviewedBy)"
    USER ||--o{ NOTIFICATION : "receives (recipient)"

    ACADEMIC_YEAR {
        ObjectId _id PK
        string name
        string normalizedName UK
        string status
        string[] studyYears
    }
    ACADEMIC_CLASS {
        ObjectId _id PK
        ObjectId academicYear FK
        string name
        string department
        string year
        string section
        ObjectId classTeacher FK
    }
    USER {
        ObjectId _id PK
        string email UK
        string role
        string enrollmentNumber UK
        string facultyId UK
        ObjectId academicYearRef FK
        ObjectId academicClassRef FK
        ObjectId[] assignedClasses FK
        boolean isAlsoGuide
    }
    GROUP {
        ObjectId _id PK
        string groupName
        ObjectId leader FK
        ObjectId[] members FK
        ObjectId guide FK
        string guideStatus
        string projectStatus
        object projectDetails
        object consolidatedMeetingReport
    }
    PROJECT_IDEA {
        ObjectId _id PK
        string problemStatement
        string description
        boolean isActive
    }
    MEETING {
        ObjectId _id PK
        ObjectId group FK
        ObjectId createdBy FK
        number meetingNumber
        string topic
        string nextTask
        date completedDate
        object[] editHistory
    }
    PROJECT_PROGRESS {
        ObjectId _id PK
        ObjectId group UK
        object[] milestones
        number progressPercentage
        object[] auditHistory
    }
    EVALUATION {
        ObjectId _id PK
        ObjectId group FK
        string milestone
        number maxMarks
        string entryMode
        object[] studentMarks
        object originalSubmission
        object[] auditHistory
        boolean isFinalized
        boolean isPublished
    }
```

**Key Relationship Explanations:**
- **`AcademicYear` → `AcademicClass` (`1:N`):** Each class/section belongs to one Academic Session via `academicYear`, with a unique compound index preventing duplicate `(academicYear, department, year, section)` entries.
- **`User` ↔ `Group` (`M:N` for members, `1:N` for Guide):** Students reference their session/class, while `Group` holds `leader`, `members[]`, and `guide` `ObjectId` references.
- **`Group` → `Meeting` (`1:N`) & `ProjectProgress` (`1:1`):** Meetings append sequentially (`meetingNumber`) and regenerate `Group.consolidatedMeetingReport`; `ProjectProgress` enforces a unique `group` index.
- **`Group` → `Evaluation` (`1:N`):** Stores milestone marks (`studentMarks[]`), an immutable `originalSubmission` snapshot of Guide marks, and an `auditHistory[]` array for Admin overrides/reopens.

---

## 5.5 Screenshots of Prototype

Seven existing screenshots are already present in `ScreenShots/` (`loginPage.png`, `registerPage.png`, `StudentDashboard.png`, `TeacherDashboard.png`, `GuideDashBoard.png`, `MeetingSchedule.png`, `GroupChat.png`). Additional role-specific screenshots and generated PDF captures should be captured from the running application as listed in the complete checklist (`Screenshot_Checklist.md`).

*(See `docs/report-material/Screenshot_Checklist.md` for the full role-wise table mapping every required screen and PDF to its exact React route/component path or backend PDF endpoint, along with existing vs. pending capture status.)*

---

# CHAPTER 6 – CONCLUSION, LIMITATIONS AND FUTURE WORK

## 6.1 Conclusion

**CollabX – Collaborative Academic Project Management System** successfully digitizes and unifies the end-to-end engineering project lifecycle for Indore Institute of Science & Technology (IIST), Indore. By replacing fragmented spreadsheets and manual paper logs with a role-based MERN stack platform, CollabX brings structure, accountability, and auditability to every stage of academic project administration.

Key achievements of the implemented system include:
- **Strict Role-Based Access Control:** Clear separation between Admin, Class Teacher, Student, and Guide workflows—including dual-mode Teacher/Guide switching (`isAlsoGuide`)—ensures that Class Teachers cannot approve project ideas or evaluate groups unless explicitly assigned as a group's Guide.
- **Session & Study Year Isolation:** Separating `AcademicYear` (`2025-26`, `2026-27`) from `studyYears` (`1–4`) and `AcademicClass` prevents cross-session data leakage and supports clean session completion and permanent deletion workflows.
- **Reliable Project Idea & Guide Allocation Pipeline:** Project ideas submitted before or after Guide assignment are preserved and routed exclusively to the assigned Guide, supported by manual and domain/capacity-aware auto-allocation with a Consolidated Guide Allocation PDF.
- **Continuous Meeting & Progress Tracking:** Chronological group meeting logs compile automatically into a single, clean Consolidated Meeting Report PDF (`Meeting Date` | `Topic Discussed`) per group, alongside 5-milestone `ProjectProgress` tracking with audit history.
- **Governed Marks & Automated Reporting:** Guides submit marks via **Entire Group** or **Individual Members** modes while Admin retains full review, override (preserving `originalSubmission` and recording `auditHistory`), finalization, publishing, and simplified Marks Report PDF/CSV export capabilities.

---

## 6.2 Limitations / Constraints

Based on direct inspection and verification of the CollabX codebase, the following confirmed limitations and constraints currently exist:

1. **Legacy Unmounted UI Components:** Two legacy frontend files (`frontend/src/pages/Guide/ConsentForms.jsx` and `frontend/src/pages/Teacher/TeacherReports.jsx`) remain in `frontend/src/pages/` from earlier workflow iterations, though they are not mounted in `App.jsx` active routes.
2. **Presentation Placeholder in Group Details:** While `PresentationScheduler.jsx` and `PresentationScheduleView.jsx` implement full panel/slot scheduling, Tab 7 (`Presentation`) inside `frontend/src/pages/Admin/GroupDetails.jsx` currently displays a placeholder message rather than embedding the group's assigned presentation slot.
3. **Simulated / Development Email & Local Database Dependency:** Account activation and OTP password reset rely on SMTP configuration (`nodemailer` in `backend/.env`), and local verification runs against a single-node MongoDB instance (`projx_development`), meaning multi-document ACID transactions across replica sets are not enforced unless deployed on a MongoDB replica set / Atlas cluster.
4. **In-Memory Login Rate Limiter:** `loginRateLimiter` (`backend/middleware/rateLimitMiddleware.js`) uses process memory rather than a distributed store (e.g., Redis), which resets on server restart and is single-instance scoped.
5. **Interactive Browser E2E Coverage:** Backend APIs, role permissions (`403`), and PDF outputs were verified via automated Node.js regression scripts and `vite build`, whereas live interactive browser click-through testing across all UI screens remains to be manually captured during final demonstration.

---

## 6.3 Future Work

Building upon the current CollabX architecture, realistic future enhancements (distinct from already implemented features) include:

1. **Advanced Analytics & Visual Dashboards:** Add interactive charts (e.g., milestone completion trends, department-wise grade distributions, and guide workload heatmaps) using lightweight charting libraries.
2. **Constraint-Based Guide Allocation Optimization:** Extend the current domain/capacity matching (`auto-assign-preview`) with student preference rankings or multi-criteria optimization.
3. **Native / Cross-Platform Mobile Application:** Develop a React Native or Progressive Web App (PWA) mobile companion for instant meeting logging and push notifications.
4. **Institutional ERP & Single Sign-On (SSO) Integration:** Integrate CollabX with IIST / RGPV institutional ERP databases for automated student/faculty synchronization and OAuth2/SSO authentication.
5. **Automated Plagiarism / Idea Similarity Detection:** Add similarity checking against historical `ProjectIdea` and `Group.projectDetails` records across past Academic Sessions to flag duplicate project topics.
6. **Group Details Presentation Slot Integration:** Connect Tab 7 of `GroupDetails.jsx` directly to published `PresentationSchedule` slots for that group.

---

# REFERENCES

[1] Meta Platforms, Inc., *React – The Library for Web and Native User Interfaces (v18.3.1)*, Official Documentation. Available: https://react.dev/

[2] Evan You & Vite Contributors, *Vite – Next Generation Frontend Tooling (v5.3.1)*, Official Documentation. Available: https://vite.dev/

[3] Tailwind Labs, *Tailwind CSS – Rapidly Build Modern Websites Without Ever Leaving Your HTML (v3.4.4)*, Official Documentation. Available: https://tailwindcss.com/docs

[4] Remix Software, Inc., *React Router (v6.24.0)*, Official Documentation. Available: https://reactrouter.com/

[5] Axios Contributors, *Axios – Promise-Based HTTP Client for the Browser and Node.js (v1.7.2)*, Official Documentation. Available: https://axios-http.com/docs/intro

[6] OpenJS Foundation, *Node.js JavaScript Runtime*, Official Documentation. Available: https://nodejs.org/en/docs

[7] OpenJS Foundation, *Express – Fast, Unopinionated, Minimalist Web Framework for Node.js (v4.19.2)*, Official Documentation. Available: https://expressjs.com/

[8] MongoDB, Inc., *MongoDB Manual – Document Database*, Official Documentation. Available: https://www.mongodb.com/docs/manual/

[9] Automattic / Mongoose Contributors, *Mongoose ODM – Elegant MongoDB Object Modeling for Node.js (v8.4.1)*, Official Documentation. Available: https://mongoosejs.com/docs/

[10] Socket.IO Contributors, *Socket.IO – Bidirectional and Low-Latency Communication (v4.8.3)*, Official Documentation. Available: https://socket.io/docs/v4/

[11] Auth0 / Okta, *JSON Web Tokens (JWT) & `jsonwebtoken` (v9.0.2)*, RFC 7519 / Official Site. Available: https://jwt.io/introduction

[12] PDFKit Contributors, *PDFKit – A JavaScript PDF Generation Library for Node and the Browser (v0.15.0)*, Official Documentation. Available: https://pdfkit.org/

[13] Express.js Contributors, *Multer – Node.js Middleware for Handling `multipart/form-data` (v2.5.0)*, Official Repository. Available: https://github.com/expressjs/multer

[14] SheetJS LLC, *SheetJS Community Edition (`xlsx` v0.18.5)*, Official Documentation. Available: https://docs.sheetjs.com/

[15] Andris Reinman, *Nodemailer – Send Emails from Node.js (v6.9.13)*, Official Documentation. Available: https://nodemailer.com/

[16] ImageKit.io, *ImageKit Media Storage & Delivery APIs*, Official Documentation. Available: https://imagekit.io/docs/
