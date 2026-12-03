import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'

// Auth pages
import Login from './pages/Auth/Login'
import Register from './pages/Auth/Register'
import ForgotPassword from './pages/Auth/ForgotPassword'
import ActivateAccount from './pages/Auth/ActivateAccount'
import ChangePassword from './pages/Auth/ChangePassword'

// Student pages
import StudentDashboard from './pages/Student/StudentDashboard'
import GroupFormation from './pages/Student/GroupFormation'
import BookMeeting from './pages/Student/BookMeeting'
import MyMarks from './pages/Student/MyMarks'
import FileSubmission from './pages/Student/FileSubmission'

// Guide pages
import GuideDashboard from './pages/Guide/GuideDashboard'
import GuideMeetings from './pages/Guide/GuideMeetings'
import ConsentForms from './pages/Guide/ConsentForms'

// Admin pages
import AdminDashboard from './pages/Admin/AdminDashboard'
import AcademicYears from './pages/Admin/AcademicYears'
import AcademicYearDashboard from './pages/Admin/AcademicYearDashboard'
import ClassOverview from './pages/Admin/ClassOverview'
import FacultyManagement from './pages/Admin/FacultyManagement'
import ClassAndStudentManagement from './pages/Admin/ClassAndStudentManagement'
import AdminMeetings from './pages/Admin/AdminMeetings'
import AdminAnnouncements from './pages/Admin/AdminAnnouncements'
import PresentationScheduler from './pages/Admin/PresentationScheduler'
import PresentationScheduleView from './pages/Common/PresentationScheduleView'
import GroupDetails from './pages/Admin/GroupDetails'
import AdminManageStudents from './pages/Admin/ManageStudents'
import StudentsWithoutGroup from './pages/Admin/StudentsWithoutGroup'
import ProjectApprovals from './pages/Admin/ProjectApprovals'
import ProjectIdeaBank from './pages/Admin/ProjectIdeaBank'
import GuideAssign from './pages/Admin/GuideAssign'
import MarksManagement from './pages/Admin/MarksManagement'
import AllGroups from './pages/Admin/AllGroups'
import TeacherDashboard from './pages/Teacher/TeacherDashboard'
import TeacherReports from './pages/Teacher/TeacherReports'
import Profile from './pages/Profile/Profile'

// Announcement pages
import StudentAnnouncements from './pages/Student/StudentAnnouncements'
import GuideAnnouncements from './pages/Guide/GuideAnnouncements'
import TeacherAnnouncements from './pages/Teacher/TeacherAnnouncements'
import ProjectProgress from './pages/Teacher/ProjectProgress'
import StudentSubmissions from './pages/Teacher/StudentSubmissions'
import ManageStudents from './pages/Teacher/ManageStudents'
import GuideSubmissions from './pages/Guide/GuideSubmissions'

// Layout
import ProtectedRoute, { getDashboardPath } from './components/common/ProtectedRoute'
import { AcademicYearProvider } from './context/AcademicYearContext'

export default function App() {
  const { user, loading, activeMode } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600" />
      </div>
    )
  }

  return (
    <AcademicYearProvider>
    <Routes>
      {/* Public routes */}
      <Route path="/login"           element={!user ? <Login />          : <Navigate to={getDashboard(user, activeMode)} replace />} />
      <Route path="/register"        element={!user ? <Register />        : <Navigate to={getDashboard(user, activeMode)} replace />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/activate-account" element={<ActivateAccount />} />

      {/* Mandatory Change Password route */}
      <Route element={<ProtectedRoute passwordChangeOnly />}>
        <Route path="/change-password" element={<ChangePassword />} />
      </Route>

      {/* Student routes */}
      <Route element={<ProtectedRoute allowedRoles={['student']} />}>
        <Route path="/student/dashboard" element={<StudentDashboard />} />
        <Route path="/student/group"     element={<GroupFormation />} />
        <Route path="/student/meetings"  element={<BookMeeting />} />
        <Route path="/student/marks"     element={<MyMarks />} />
        <Route path="/student/announcements" element={<StudentAnnouncements />} />
        <Route path="/student/submissions" element={<FileSubmission />} />
      </Route>

      {/* Teacher routes (Class Teacher View ONLY) */}
      <Route element={<ProtectedRoute allowedRoles={['teacher']} />}>
        <Route path="/teacher/dashboard" element={<TeacherDashboard />} />
        <Route path="/teacher/announcements" element={<TeacherAnnouncements />} />
        <Route path="/teacher/students"    element={<ManageStudents />} />
      </Route>

      {/* Guide routes (Assigned Guide View ONLY) */}
      <Route element={<ProtectedRoute allowedRoles={['guide', 'teacher']} />}>
        <Route path="/guide/dashboard" element={<GuideDashboard />} />
        <Route path="/guide/approvals" element={<ProjectApprovals />} />
        <Route path="/guide/progress"  element={<ProjectProgress />} />
        <Route path="/guide/meetings"  element={<GuideMeetings />} />
        <Route path="/guide/marks"     element={<MarksManagement />} />
        <Route path="/guide/announcements" element={<GuideAnnouncements />} />
        <Route path="/guide/submissions" element={<GuideSubmissions />} />
      </Route>

      {/* Admin routes */}
      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/admin/academic-years" element={<AcademicYears />} />
        <Route path="/admin/academic-years/:yearId" element={<AcademicYearDashboard />} />
        <Route path="/admin/faculty" element={<FacultyManagement />} />
        <Route path="/admin/classes" element={<ClassAndStudentManagement />} />
        <Route path="/admin/classes/:classId" element={<ClassOverview />} />
        <Route path="/admin/students" element={<AdminManageStudents />} />
        <Route path="/admin/students-unassigned" element={<StudentsWithoutGroup />} />
        <Route path="/admin/approvals" element={<ProjectApprovals />} />
        <Route path="/admin/ideas"     element={<ProjectIdeaBank />} />
        <Route path="/admin/guide-assign" element={<GuideAssign />} />
        <Route path="/admin/meetings" element={<AdminMeetings />} />
        <Route path="/admin/presentations" element={<PresentationScheduler />} />
        <Route path="/admin/marks"     element={<MarksManagement />} />
        <Route path="/admin/groups"    element={<AllGroups />} />
        <Route path="/admin/groups/:groupId" element={<GroupDetails />} />
        <Route path="/admin/announcements" element={<AdminAnnouncements />} />
      </Route>

      {/* Universal Profile & Role-Scoped Presentations Route */}
      <Route element={<ProtectedRoute />}>
        <Route path="/profile" element={<Profile />} />
        <Route path="/presentations" element={<PresentationScheduleView />} />
      </Route>

      {/* Default redirect */}
      <Route path="/" element={<Navigate to={user ? getDashboard(user, activeMode) : '/login'} replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </AcademicYearProvider>
  )
}

function getDashboard(userOrRole, activeMode) {
  if (typeof userOrRole === 'object' && userOrRole !== null) {
    if (userOrRole.mustChangePassword) return '/change-password'
    return getDashboardPath({ ...userOrRole, role: activeMode || userOrRole.role })
  }
  const role = userOrRole
  if (role === 'admin')  return '/admin/academic-years'
  if (role === 'teacher') return '/teacher/dashboard'
  if (role === 'guide')  return '/guide/dashboard'
  return '/student/dashboard'
}
