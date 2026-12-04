# CollabX – Prototype Screenshot & PDF Capture Checklist

## Existing Screenshots Available in `ScreenShots/`
The following 7 screenshots already exist in the repository (`ScreenShots/`). Verify whether they reflect the latest UI before placing them into the final college report:
1. `ScreenShots/loginPage.png` — Login Page
2. `ScreenShots/registerPage.png` — Registration Page
3. `ScreenShots/StudentDashboard.png` — Student Dashboard
4. `ScreenShots/TeacherDashboard.png` — Teacher Dashboard
5. `ScreenShots/GuideDashBoard.png` — Guide Dashboard
6. `ScreenShots/MeetingSchedule.png` — Meeting View *(likely legacy layout; recapture recommended)*
7. `ScreenShots/GroupChat.png` — Real-time Group Chat

---

## Required Screen Captures by Role

### Admin Screens
| Screen | Route | React Component Path | Status | Description to Capture |
|---|---|---|---|---|
| **Dashboard** | `/admin/academic-years/:yearId` | `frontend/src/pages/Admin/AcademicYearDashboard.jsx` | Capture Needed | Academic Session overview metrics, quick links, and non-zero stat cards. |
| **Academic Years** | `/admin/academic-years` | `frontend/src/pages/Admin/AcademicYears.jsx` | Capture Needed | Session list with `Mark Completed`, `Delete Session & All Data`, and simplified Create modal. |
| **Project Idea Bank** | `/admin/ideas` | `frontend/src/pages/Admin/ProjectIdeaBank.jsx` | Capture Needed | Simplified 2-field Idea Bank table + Excel template/import preview flow. |
| **Student Management** | `/admin/students` | `frontend/src/pages/Admin/ManageStudents.jsx` | Capture Needed | Session-scoped student search/filters, transfer class, and profile drawer. |
| **Teacher Management** | `/admin/faculty` | `frontend/src/pages/Admin/FacultyManagement.jsx` | Capture Needed | Faculty roster, `isAlsoGuide` toggle, `maxGroupCapacity`, and Excel bulk import. |
| **Guide Allocation** | `/admin/guide-assign` | `frontend/src/pages/Admin/GuideAssign.jsx` | Capture Needed | Manual & Auto-Assign preview/confirm and Consolidated Guide Allocation PDF export. |
| **Results & Reports** | `/admin/marks` | `frontend/src/pages/Admin/MarksManagement.jsx` | Capture Needed | Filtered Results table showing Guide Marks vs. Admin Final Marks, overrides, and PDF/CSV buttons. |

### Teacher / Class Teacher Screens
| Screen | Route | React Component Path | Status | Description to Capture |
|---|---|---|---|---|
| **Dashboard** | `/teacher/dashboard` | `frontend/src/pages/Teacher/TeacherDashboard.jsx` | Existing (`TeacherDashboard.png` — verify latest) | Class Teacher overview without Project Approvals menu/cards. |
| **Manage Students** | `/teacher/students` | `frontend/src/pages/Teacher/ManageStudents.jsx` | Capture Needed | Class-scoped student list, manual registration, and Excel/CSV import preview. |
| **Class Groups** | `/teacher/dashboard` / `GET /api/groups/all` | `frontend/src/pages/Teacher/TeacherDashboard.jsx` | Capture Needed | Class-scoped group monitoring card/list (or note that Class Groups are summarized on Teacher Dashboard). |
| **Announcements** | `/teacher/announcements` | `frontend/src/pages/Teacher/TeacherAnnouncements.jsx` | Capture Needed | Class announcement creation form with attachment and published notices list. |

### Student Screens
| Screen | Route | React Component Path | Status | Description to Capture |
|---|---|---|---|---|
| **Dashboard** | `/student/dashboard` | `frontend/src/pages/Student/StudentDashboard.jsx` | Existing (`StudentDashboard.png` — verify latest) | Group overview, Guide Allocation PDF card, Meeting History summary, and Marks Status summary. |
| **Group Formation** | `/student/group` | `frontend/src/pages/Student/GroupFormation.jsx` | Capture Needed | Group creation, eligible classmate selection, and member management. |
| **Project Idea Submission** | `/student/group` | `frontend/src/pages/Student/GroupFormation.jsx` | Capture Needed | Selecting from Project Idea Bank or submitting custom project idea & change requests. |
| **Meeting History** | `/student/meetings` | `frontend/src/pages/Student/BookMeeting.jsx` | Capture Needed | Chronological meeting history, Add Meeting Entry modal (`Topic`, `Next Task`, `Completed Date`), and Consolidated Report PDF button. |
| **Progress** | `/student/dashboard` | `frontend/src/pages/Student/StudentDashboard.jsx` | Capture Needed | Student group project status & milestone progress view. |
| **Submissions** | `/student/submissions` | `frontend/src/pages/Student/FileSubmission.jsx` | Capture Needed | Versioned file upload form and submission review history. |

### Guide Screens
| Screen | Route | React Component Path | Status | Description to Capture |
|---|---|---|---|---|
| **Dashboard** | `/guide/dashboard` | `frontend/src/pages/Guide/GuideDashboard.jsx` | Existing (`GuideDashBoard.png` — verify latest) | Assigned groups list with Meeting Report PDF, Progress modal, and Group Chat buttons. |
| **Project Reviews** | `/guide/approvals` | `frontend/src/pages/Admin/ProjectApprovals.jsx` | Capture Needed | Pending Project Idea requests with Approve / Reject actions in Guide View. |
| **Project Progress** | `/guide/progress` | `frontend/src/pages/Teacher/ProjectProgress.jsx` | Capture Needed | 5-milestone progress tracker and status/remarks update form for assigned groups. |
| **Student Submissions** | `/guide/submissions` | `frontend/src/pages/Guide/GuideSubmissions.jsx` | Capture Needed | Versioned student deliverables with Guide review/approval controls. |
| **Meeting Reports** | `/guide/meetings` | `frontend/src/pages/Guide/GuideMeetings.jsx` | Capture Needed | Add Meeting Entry modal and per-group Consolidated Report PDF download buttons. |
| **Marks & Evaluations** | `/guide/marks` | `frontend/src/pages/Admin/MarksManagement.jsx` | Capture Needed | Assigned groups list + Marks Entry modal showing **Option 1: Entire Group** and **Option 2: Individual Members**. |

---

## Required PDF Output Captures
| PDF Document | Backend Endpoint / Generator | Description to Capture |
|---|---|---|
| **Guide Allocation PDF** | `GET /api/guides/allocation-reports/:reportId/pdf` (`generateGuideAllocationPDF`) | Consolidated allocation report organized by Class/Section for an Academic Session & Study Year. |
| **Consolidated Meeting Report PDF** | `GET /api/meetings/group/:groupId/consolidated-pdf` (`generateConsolidatedMeetingPDF`) | Simplified PDF titled `Meeting Report – <GroupName>` with 2-column table (`Meeting Date` \| `Topic Discussed`). |
| **Final Marks Report PDF** | `GET /api/evaluations/reports/pdf?reportType=class` or `year` (`generateClassGradeSheetPDF` / `generateAcademicYearReportPDF`) | Simplified 4-column table (`Student Name (Enrollment)` \| `Group Name` \| `Project Title` \| `Marks`). |
