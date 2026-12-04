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
