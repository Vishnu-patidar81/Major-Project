# CollabX – Report Diagrams (Mermaid Source)

This file consolidates all report-ready Mermaid diagrams for **CollabX – Collaborative Academic Project Management System**, derived directly from the implemented backend models, controllers, and frontend routes.

---

## 1. DFD Level 0 (Context Diagram)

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

---

## 2. DFD Level 1 (Detailed System Diagram)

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

---

## 3. Role-Wise User Interface & Navigation Flow Diagram

```mermaid
flowchart TD
    Auth["/login | /register | /activate-account | /forgot-password"] --> RoleCheck{"Authenticated Role"}

    RoleCheck -->|admin| AdminNav["Admin Sidebar + Persistent Year Selector"]
    AdminNav --> A1["/admin/academic-years/:yearId\n(AcademicYearDashboard.jsx)"]
    AdminNav --> A2["/admin/ideas\n(ProjectIdeaBank.jsx)"]
    AdminNav --> A3["/admin/students & /admin/faculty\n(ManageStudents.jsx, FacultyManagement.jsx)"]
    AdminNav --> A4["/admin/guide-assign\n(GuideAssign.jsx)"]
    AdminNav --> A5["/admin/marks\n(MarksManagement.jsx)"]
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
    GuideNav --> G6["/guide/marks (MarksManagement.jsx)"]

    RoleCheck -->|student| StudentNav["Student Sidebar"]
    StudentNav --> S1["/student/dashboard (StudentDashboard.jsx)"]
    StudentNav --> S2["/student/group (GroupFormation.jsx)"]
    StudentNav --> S3["/student/meetings (BookMeeting.jsx)"]
    StudentNav --> S4["/student/submissions (FileSubmission.jsx)"]
    StudentNav --> S5["/student/marks (MyMarks.jsx)"]
```

---

## 4. Entity-Relationship Diagram (MongoDB / Mongoose)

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

---

## 5. Project Idea Submission & Guide Approval Sequence Diagram

```mermaid
sequenceDiagram
    actor Student
    actor Admin
    actor Guide

    alt Case 1: Submitted Before Guide Assignment
        Student->>CollabX: POST /api/projects/submit
        CollabX->>MongoDB: Save projectDetails, projectStatus = "pending"
        Note over CollabX: No notification sent to Admin or Class Teacher
        Admin->>CollabX: PUT /api/guides/assign (guideId)
        CollabX->>MongoDB: Set guide, guideStatus = "accepted"
        CollabX->>Guide: Notify "Project Idea Awaiting Review" (/guide/approvals)
    else Case 2: Submitted After Guide Assignment
        Student->>CollabX: POST /api/projects/submit
        CollabX->>MongoDB: Save projectDetails, projectStatus = "pending"
        CollabX->>Guide: Notify "Project Idea Submitted for Review" (/guide/approvals)
    end
    Guide->>CollabX: PUT /api/projects/:groupId/approve (or reject)
    CollabX->>MongoDB: Update projectStatus = "approved" (or "rejected")
    CollabX->>Student: Notify decision
```
