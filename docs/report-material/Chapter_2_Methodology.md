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
