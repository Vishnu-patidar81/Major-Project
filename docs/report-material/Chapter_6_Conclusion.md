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
