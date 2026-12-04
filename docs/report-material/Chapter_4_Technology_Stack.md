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
