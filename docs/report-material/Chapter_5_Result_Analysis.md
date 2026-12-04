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
