import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useAcademicYear } from '../../context/AcademicYearContext'
import {
  FiHome, FiUsers, FiCalendar, FiBarChart2,
  FiCheckSquare, FiUserCheck, FiAward, FiList, FiFileText, FiTrendingUp,
  FiUploadCloud, FiFolder, FiLayers, FiChevronLeft, FiChevronRight,
  FiChevronDown, FiBell, FiClock, FiSettings
} from 'react-icons/fi'

const studentLinks = [
  { to: '/student/dashboard', icon: FiHome, label: 'Dashboard' },
  { to: '/student/group', icon: FiUsers, label: 'My Group & Project' },
  { to: '/student/meetings', icon: FiCalendar, label: 'Meetings' },
  { to: '/student/submissions', icon: FiUploadCloud, label: 'File Submission' },
  { to: '/student/marks', icon: FiBarChart2, label: 'My Marks' },
  { to: '/presentations', icon: FiClock, label: 'Presentations' },
  { to: '/student/announcements', icon: FiFileText, label: 'Announcements' },
]

const guideLinks = [
  { to: '/guide/dashboard', icon: FiHome, label: 'Dashboard' },
  { to: '/guide/approvals', icon: FiCheckSquare, label: 'Project Reviews' },
  { to: '/guide/progress', icon: FiTrendingUp, label: 'Project Progress' },
  { to: '/guide/meetings', icon: FiCalendar, label: 'Meeting Reports' },
  { to: '/guide/submissions', icon: FiFolder, label: 'Student Submissions' },
  { to: '/guide/marks', icon: FiAward, label: 'Marks & Evaluations' },
  { to: '/presentations', icon: FiClock, label: 'Presentations' },
  { to: '/guide/announcements', icon: FiFileText, label: 'Announcements' },
]

const teacherLinks = [
  { to: '/teacher/dashboard', icon: FiHome, label: 'Dashboard' },
  { to: '/teacher/students', icon: FiUsers, label: 'Manage Students' },
  { to: '/teacher/announcements', icon: FiFileText, label: 'Announcements' },
]

export default function Sidebar({ isOpen, onClose }) {
  const { user, activeMode, toggleMode } = useAuth()
  const { academicYears, selectedYearId, selectAcademicYear } = useAcademicYear()
  const [collapsed, setCollapsed] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const navigate = useNavigate()

  const displayRole = user?.role === 'teacher' && user?.isAlsoGuide ? activeMode : user?.role

  const adminPrimaryLinks = [
    ...(selectedYearId
      ? [{ to: `/admin/academic-years/${selectedYearId}`, icon: FiHome, label: 'Dashboard' }]
      : [{ to: '/admin/academic-years', icon: FiHome, label: 'Dashboard', end: true }]),
    { to: '/admin/academic-years', icon: FiCalendar, label: 'Academic Years', end: true },
    { to: '/admin/ideas', icon: FiFileText, label: 'Project Idea Bank' },
    { to: '/admin/students', icon: FiUsers, label: 'Students' },
    { to: '/admin/faculty', icon: FiUserCheck, label: 'Teachers' },
    { to: '/admin/guide-assign', icon: FiUserCheck, label: 'Guide Allocation' },
    { to: '/admin/marks', icon: FiAward, label: 'Results & Reports' },
  ]

  const adminMoreLinks = [
    { to: '/admin/classes', icon: FiLayers, label: 'Classes & Sections' },
    { to: '/admin/groups', icon: FiList, label: 'View Groups' },
    { to: '/admin/students-unassigned', icon: FiUserCheck, label: 'Without Group' },
    { to: '/admin/meetings', icon: FiFileText, label: 'Meetings' },
    { to: '/admin/presentations', icon: FiClock, label: 'Presentations' },
    { to: '/admin/announcements', icon: FiBell, label: 'Announcements' },
    { to: '/profile', icon: FiSettings, label: 'Settings' },
  ]

  const links =
    displayRole === 'admin' ? adminPrimaryLinks :
    displayRole === 'teacher' ? teacherLinks :
    displayRole === 'guide' ? guideLinks : studentLinks

  const handleToggle = () => {
    toggleMode()
    navigate(activeMode === 'teacher' ? '/guide/dashboard' : '/teacher/dashboard')
  }

  const handleYearSwitch = (newId) => {
    selectAcademicYear(newId)
    if (newId && window.location.pathname.startsWith('/admin/academic-years/')) {
      navigate(`/admin/academic-years/${newId}`)
    }
  }

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-xs lg:hidden transition-opacity duration-300"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col py-4 transition-all duration-200 ease-in-out lg:static lg:translate-x-0 lg:z-0 lg:min-h-[calc(100vh-4rem)] ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'lg:w-16' : 'lg:w-60'}`}
      >
        {/* Desktop Collapse Toggle */}
        <div className={`hidden lg:flex items-center px-3 mb-3 ${collapsed ? 'justify-center' : 'justify-end'}`}>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label="Toggle Sidebar Width"
          >
            {collapsed ? <FiChevronRight className="w-4 h-4" /> : <FiChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Admin Persistent Academic Year Selector */}
        {user?.role === 'admin' && !collapsed && (
          <div className="px-3 mb-4">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
              Academic Year
            </label>
            <select
              value={selectedYearId}
              onChange={(e) => handleYearSwitch(e.target.value)}
              className="input-field text-xs py-1.5"
              aria-label="Persistent Academic Year Selector"
            >
              <option value="">Select Year...</option>
              {academicYears.map((yr) => (
                <option key={yr._id} value={yr._id}>
                  {yr.name} ({yr.status})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Teacher/Guide Dual Mode Switch */}
        {user?.role === 'teacher' && user?.isAlsoGuide && !collapsed && (
          <div className="px-4 mb-6">
            <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
              <button
                onClick={() => { if (activeMode !== 'teacher') handleToggle() }}
                className={`flex-1 text-xs py-1.5 rounded-md font-medium transition-colors ${activeMode === 'teacher' ? 'bg-white shadow-sm text-primary-600 dark:bg-gray-700 dark:text-white' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'}`}
              >
                Teacher View
              </button>
              <button
                onClick={() => { if (activeMode !== 'guide') handleToggle() }}
                className={`flex-1 text-xs py-1.5 rounded-md font-medium transition-colors ${activeMode === 'guide' ? 'bg-white shadow-sm text-primary-600 dark:bg-gray-700 dark:text-white' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'}`}
              >
                Guide View
              </button>
            </div>
          </div>
        )}

        <nav className="flex-1 space-y-1 px-2.5 overflow-y-auto">
          {links.map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={label}
              to={to}
              end={end}
              onClick={onClose}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  collapsed ? 'lg:justify-center lg:px-2' : ''
                } ${isActive
                  ? 'bg-primary-50 dark:bg-primary-950/30 text-primary-700 dark:text-primary-400 font-semibold'
                  : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white'}`
              }
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span className={collapsed ? 'lg:hidden' : ''}>{label}</span>
            </NavLink>
          ))}

          {/* Admin Collapsible More Section */}
          {displayRole === 'admin' && (
            <div className="pt-2 mt-2 border-t border-gray-100 dark:border-gray-800">
              {!collapsed && (
                <button
                  onClick={() => setMoreOpen((o) => !o)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  <span>More</span>
                  <FiChevronDown className={`w-3.5 h-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
                </button>
              )}

              {(moreOpen || collapsed) && (
                <div className="space-y-1 mt-1">
                  {adminMoreLinks.map(({ to, icon: Icon, label, end }) => (
                    <NavLink
                      key={label}
                      to={to}
                      end={end}
                      onClick={onClose}
                      title={collapsed ? label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                          collapsed ? 'lg:justify-center lg:px-2' : ''
                        } ${isActive
                          ? 'bg-primary-50 dark:bg-primary-950/30 text-primary-700 dark:text-primary-400 font-semibold'
                          : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white'}`
                      }
                    >
                      <Icon className="w-4 h-4 flex-shrink-0" />
                      <span className={collapsed ? 'lg:hidden' : ''}>{label}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          )}
        </nav>

        {!collapsed && (
          <div className="px-4 py-3 border-t border-gray-100 dark:border-gray-800">
            <p className="text-xs text-gray-400 dark:text-gray-500">CollabX v1.0.0</p>
          </div>
        )}
      </aside>
    </>
  )
}
