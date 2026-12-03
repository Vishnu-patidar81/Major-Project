import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAcademicYear } from '../../context/AcademicYearContext'
import {
  FiArrowLeft, FiUsers, FiUserCheck, FiBell, FiAward,
  FiArrowRight, FiLock, FiAlertTriangle, FiMoreVertical,
  FiLayers, FiCalendar, FiClock, FiSettings, FiTrendingUp, FiUserPlus
} from 'react-icons/fi'

export default function AcademicYearDashboard() {
  const { yearId } = useParams()
  const navigate = useNavigate()
  const { academicYears, selectAcademicYear } = useAcademicYear()

  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef(null)

  const fetchOverview = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get(`/admin/academic-years/${yearId}/overview`, {
        params: { _t: Date.now() },
      })
      setOverview(data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load academic year overview')
    } finally {
      setLoading(false)
    }
  }, [yearId])

  useEffect(() => {
    selectAcademicYear(yearId)
    fetchOverview()
  }, [yearId, fetchOverview])

  useEffect(() => {
    const onFocus = () => fetchOverview()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [fetchOverview])

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleSwitchYear = (newYearId) => {
    if (!newYearId) return
    selectAcademicYear(newYearId)
    navigate(`/admin/academic-years/${newYearId}`)
  }

  const yr = overview?.academicYear
  const stats = overview?.stats || {}
  const isArchived = yr?.status === 'Archived'

  const summaryItems = [
    { label: 'Classes', value: stats.classesCount ?? 0, alwaysShow: true },
    { label: 'Total Students', value: stats.studentsCount ?? 0, alwaysShow: true },
    { label: 'Total Faculty', value: (stats.teachersCount ?? 0) + (stats.guidesCount ?? 0), alwaysShow: true },
    { label: 'Total Groups', value: stats.groupsCount ?? 0, alwaysShow: true },
    { label: 'Students Without a Group', value: stats.studentsWithoutGroupCount ?? 0, count: stats.studentsWithoutGroupCount ?? 0, warn: true },
    { label: 'Unassigned Groups', value: stats.unassignedGroupsCount ?? 0, count: stats.unassignedGroupsCount ?? 0, warn: true },
    { label: 'Pending Approvals', value: stats.pendingProjectsCount ?? 0, count: stats.pendingProjectsCount ?? 0, warn: true },
    { label: 'Pending Meetings', value: stats.pendingMeetingsCount ?? 0, count: stats.pendingMeetingsCount ?? 0 },
    { label: 'Pending Submissions', value: stats.pendingSubmissionsCount ?? 0, count: stats.pendingSubmissionsCount ?? 0 },
    { label: 'Completed Projects', value: stats.completedProjectsCount ?? 0, count: stats.completedProjectsCount ?? 0 },
    {
      label: 'Published Evaluations',
      value: `${stats.publishedEvaluationsCount ?? 0} / ${stats.evaluationsCount ?? 0}`,
      count: (stats.publishedEvaluationsCount ?? 0) + (stats.evaluationsCount ?? 0),
    },
  ].filter((item) => item.alwaysShow || (item.count ?? 0) > 0)

  const pendingGuideConsent = stats.pendingGuideConsentCount ?? 0
  const unassignedOrRejected = (stats.unassignedGroupsCount ?? 0) - pendingGuideConsent

  const attentionItems = [
    (stats.unassignedGroupsCount ?? 0) > 0 && {
      label:
        pendingGuideConsent > 0 && unassignedOrRejected <= 0
          ? `${pendingGuideConsent} group${pendingGuideConsent > 1 ? 's' : ''} awaiting Guide acceptance`
          : `${stats.unassignedGroupsCount} group${stats.unassignedGroupsCount > 1 ? 's' : ''} without an accepted guide`,
      to: '/admin/guide-assign',
      cta: pendingGuideConsent > 0 && unassignedOrRejected <= 0 ? 'View Status' : 'Assign Guide',
    },
    (stats.studentsWithoutGroupCount ?? 0) > 0 && {
      label: `${stats.studentsWithoutGroupCount} active student${stats.studentsWithoutGroupCount > 1 ? 's' : ''} not in any group`,
      to: '/admin/students-unassigned',
      cta: 'View Students',
    },
  ].filter(Boolean)

  const primaryActions = [
    {
      title: 'View Groups',
      subtitle: `${stats.groupsCount ?? 0} groups · ${stats.classesCount ?? 0} classes`,
      icon: FiUsers,
      to: '/admin/groups',
      accent: 'text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400',
    },
    {
      title: 'View Faculty',
      subtitle: `${(stats.teachersCount ?? 0) + (stats.guidesCount ?? 0)} faculty members`,
      icon: FiUserCheck,
      to: '/admin/faculty',
      accent: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 dark:text-indigo-400',
    },
    {
      title: 'Announcements',
      subtitle: 'Publish & view notices',
      icon: FiBell,
      to: '/admin/announcements',
      accent: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400',
    },
    {
      title: 'Results & Reports',
      subtitle: 'Evaluations, marks & PDFs',
      icon: FiAward,
      to: '/admin/marks',
      accent: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400',
    },
  ]

  const moreMenuItems = [
    { label: 'Class Management', icon: FiLayers, to: '/admin/classes' },
    { label: 'Manage Students', icon: FiUserPlus, to: '/admin/students' },
    { label: 'Students Without Group', icon: FiUsers, to: '/admin/students-unassigned' },
    { label: 'Meetings', icon: FiCalendar, to: '/admin/meetings' },
    { label: 'Presentation Scheduler', icon: FiClock, to: '/admin/presentations' },
    { label: 'Project Progress', icon: FiTrendingUp, to: '/admin/groups' },
    { label: 'Academic Year Management', icon: FiCalendar, to: '/admin/academic-years' },
    { label: 'Settings', icon: FiSettings, to: '/profile' },
  ]

  return (
    <PageLayout>
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Compact Header + Year Switcher + More Menu */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-200 dark:border-gray-800">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/admin/academic-years" className="btn-secondary p-2 flex-shrink-0" title="All Academic Years">
              <FiArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate">{yr ? yr.name : 'Academic Year'}</h1>
                {yr && (
                  <span className={yr.status === 'Active' ? 'badge-approved' : yr.status === 'Completed' ? 'badge-info' : 'badge-pending'}>
                    {yr.status}
                  </span>
                )}
              </div>
              {yr && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {new Date(yr.startDate).toLocaleDateString()} – {new Date(yr.endDate).toLocaleDateString()}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={yearId}
              onChange={(e) => handleSwitchYear(e.target.value)}
              className="input-field flex-1 sm:w-48 text-sm"
              aria-label="Switch Academic Year"
            >
              {academicYears.map((y) => (
                <option key={y._id} value={y._id}>
                  {y.name} ({y.status})
                </option>
              ))}
            </select>

            <div className="relative" ref={moreRef}>
              <button
                onClick={() => setMoreOpen((o) => !o)}
                className="btn-secondary flex items-center gap-1.5 text-sm py-2 px-3 whitespace-nowrap"
                aria-expanded={moreOpen}
                aria-haspopup="menu"
              >
                <FiMoreVertical className="w-4 h-4" />
                <span>More</span>
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 bg-white dark:bg-gray-900 rounded-xl shadow-lg border border-gray-200 dark:border-gray-800 py-1.5 z-40"
                >
                  {moreMenuItems.map(({ label, icon: Icon, to }) => (
                    <Link
                      key={label}
                      to={to}
                      onClick={() => setMoreOpen(false)}
                      role="menuitem"
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                    >
                      <Icon className="w-4 h-4 text-gray-400 flex-shrink-0" />
                      <span>{label}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {isArchived && (
          <div className="p-3 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
            <FiLock className="w-4 h-4 flex-shrink-0" />
            <span>This academic year is <strong>Archived</strong> (read-only by default).</span>
          </div>
        )}

        {/* Compact 6-Stat Strip */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="card animate-pulse h-20" />)}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {summaryItems.map((item) => (
              <div key={item.label} className="card p-3.5">
                <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 leading-tight">{item.label}</p>
                <p className={`text-2xl font-bold mt-1 ${item.warn ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Important Attention Section (only shown when actionable issues exist) */}
        {!loading && attentionItems.length > 0 && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold text-sm">
              <FiAlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>Important Attention</span>
            </div>
            <div className="space-y-2">
              {attentionItems.map((item) => (
                <div
                  key={item.label}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/80 dark:bg-gray-900/70 px-3.5 py-2.5 rounded-lg border border-amber-100 dark:border-amber-900/40"
                >
                  <span className="text-sm text-gray-800 dark:text-gray-200">{item.label}</span>
                  <Link
                    to={item.to}
                    className="text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
                  >
                    {item.cta} <FiArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4 Prominent Primary Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {primaryActions.map(({ title, subtitle, icon: Icon, to, accent }) => (
            <Link
              key={title}
              to={to}
              className="card p-6 flex items-center justify-between gap-4 hover:shadow-md hover:border-primary-300 dark:hover:border-primary-700 transition-all group"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className={`p-3.5 rounded-xl flex-shrink-0 ${accent}`}>
                  <Icon className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white truncate">{title}</h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">{subtitle}</p>
                </div>
              </div>
              <FiArrowRight className="w-5 h-5 text-gray-400 group-hover:text-primary-600 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
            </Link>
          ))}
        </div>
      </div>
    </PageLayout>
  )
}
