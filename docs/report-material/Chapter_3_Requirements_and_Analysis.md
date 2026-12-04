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
