import { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAcademicYear } from '../../context/AcademicYearContext'
import {
  FiArrowLeft, FiLayers, FiUsers, FiSearch, FiArrowRight, FiAlertCircle
} from 'react-icons/fi'

export default function AllGroups() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedClassId = searchParams.get('classId') || ''
  const { selectedYearId, selectedYear } = useAcademicYear()

  const [classes, setClasses] = useState([])
  const [classData, setClassData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Part B filters
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [guideFilter, setGuideFilter] = useState('all')

  const fetchClasses = useCallback(async () => {
    if (!selectedYearId) {
      setClasses([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get(`/admin/academic-years/${selectedYearId}/overview`)
      setClasses(data.classes || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load classes for selected academic year')
    } finally {
      setLoading(false)
    }
  }, [selectedYearId])

  const fetchClassGroups = useCallback(async () => {
    if (!selectedClassId) return
    setLoading(true)
    setError('')
    try {
      const q = selectedYearId ? `?academicYearId=${selectedYearId}` : ''
      const { data } = await api.get(`/admin/classes/${selectedClassId}/overview${q}`)
      setClassData(data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load groups for this class')
      setClassData(null)
    } finally {
      setLoading(false)
    }
  }, [selectedClassId, selectedYearId])

  useEffect(() => {
    if (selectedClassId) {
      fetchClassGroups()
    } else {
      setClassData(null)
      fetchClasses()
    }
  }, [selectedClassId, fetchClasses, fetchClassGroups])

  // Clear stale class selection when switching academic year
  useEffect(() => {
    if (classData && selectedYearId && classData.academicYear?._id !== selectedYearId) {
      setSearchParams({})
    }
  }, [selectedYearId, classData, setSearchParams])

  const statusBadge = (s) => ({
    not_submitted: 'badge-info',
    pending: 'badge-pending',
    approved: 'badge-approved',
    rejected: 'badge-rejected',
  })[s] || 'badge-info'

  const groups = classData?.groups || []
  const uniqueGuides = Array.from(
    new Map(
      groups.filter((g) => g.guide).map((g) => [g.guide._id, g.guide])
    ).values()
  )

  const filteredGroups = groups.filter((g) => {
    const q = search.trim().toLowerCase()
    const matchSearch = !q ||
      g.groupName?.toLowerCase().includes(q) ||
      g.projectDetails?.title?.toLowerCase().includes(q) ||
      g.guide?.name?.toLowerCase().includes(q)
    const matchStatus = statusFilter === 'all' || g.projectStatus === statusFilter
    const matchGuide =
      guideFilter === 'all' ||
      (guideFilter === 'unassigned' ? !g.guide : g.guide?._id === guideFilter)
    return matchSearch && matchStatus && matchGuide
  })

  if (!selectedYearId) {
    return (
      <PageLayout>
        <div className="max-w-4xl mx-auto card text-center py-12 space-y-3">
          <FiAlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <h2>No Academic Year Selected</h2>
          <p className="text-sm text-gray-500">Please select an academic year first to view classes and groups.</p>
          <Link to="/admin/academic-years" className="btn-primary inline-block text-sm">
            Select Academic Year
          </Link>
        </div>
      </PageLayout>
    )
  }

  return (
    <PageLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Breadcrumb & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {selectedClassId ? (
              <button
                onClick={() => setSearchParams({})}
                className="btn-secondary p-2"
                title="Back to Classes"
              >
                <FiArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <Link to={`/admin/academic-years/${selectedYearId}`} className="btn-secondary p-2" title="Back to Dashboard">
                <FiArrowLeft className="w-4 h-4" />
              </Link>
            )}
            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                <Link to={`/admin/academic-years/${selectedYearId}`} className="hover:underline">
                  {selectedYear?.name || 'Academic Year'}
                </Link>
                {' → '}
                {selectedClassId ? (
                  <>
                    <button onClick={() => setSearchParams({})} className="hover:underline">Classes</button>
                    {' → '}
                    <span>{classData?.academicClass?.name || 'Groups'}</span>
                  </>
                ) : (
                  <span>View Groups (Select Class)</span>
                )}
              </p>
              <h1>
                {selectedClassId
                  ? `${classData?.academicClass?.name || 'Class'}${classData?.academicClass?.section ? ` — Sec ${classData.academicClass.section}` : ''} Groups`
                  : 'View Groups — Select Class'}
              </h1>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* PART A: CLASS CARDS */}
        {!selectedClassId ? (
          loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-40" />)}
            </div>
          ) : classes.length === 0 ? (
            <div className="card text-center py-12 space-y-3">
              <FiLayers className="w-10 h-10 text-gray-300 mx-auto" />
              <p className="text-sm text-gray-500">No classes found in {selectedYear?.name}.</p>
              <Link to="/admin/classes" className="btn-primary inline-block text-sm">
                Manage Classes
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {classes.map((cls) => (
                <button
                  key={cls._id}
                  onClick={() => setSearchParams({ classId: cls._id })}
                  className="card p-5 text-left hover:shadow-md hover:border-primary-300 dark:hover:border-primary-700 transition-all flex flex-col justify-between group"
                >
                  <div className="w-full">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-base text-gray-900 dark:text-white">
                          {cls.name}{cls.section ? ` — Sec ${cls.section}` : ''}
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                          {[cls.department, cls.year ? `Year ${cls.year}` : ''].filter(Boolean).join(' · ') || 'Class'}
                        </p>
                      </div>
                      <FiArrowRight className="w-4 h-4 text-gray-400 group-hover:text-primary-600 transition-colors flex-shrink-0" />
                    </div>

                    <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 text-center text-xs">
                      <div className="bg-gray-50 dark:bg-gray-800/60 p-2 rounded-lg">
                        <p className="text-gray-400">Students</p>
                        <p className="font-bold text-sm">{cls.counts?.studentsCount ?? 0}</p>
                      </div>
                      <div className="bg-gray-50 dark:bg-gray-800/60 p-2 rounded-lg">
                        <p className="text-gray-400">Groups</p>
                        <p className="font-bold text-sm">{cls.counts?.groupsCount ?? 0}</p>
                      </div>
                      <div className="bg-gray-50 dark:bg-gray-800/60 p-2 rounded-lg">
                        <p className="text-gray-400">No Group</p>
                        <p className={`font-bold text-sm ${(cls.counts?.studentsWithoutGroupCount ?? 0) > 0 ? 'text-red-600' : ''}`}>
                          {cls.counts?.studentsWithoutGroupCount ?? 0}
                        </p>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )
        ) : (
          /* PART B: CLASS-WISE GROUP LIST */
          <div className="space-y-4">
            <div className="card p-4 flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by group name, project title, or guide..."
                  className="input-field pl-10"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="input-field w-auto text-sm"
                  aria-label="Filter by Project Status"
                >
                  <option value="all">All Statuses</option>
                  <option value="not_submitted">Not Submitted</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
                <select
                  value={guideFilter}
                  onChange={(e) => setGuideFilter(e.target.value)}
                  className="input-field w-auto text-sm"
                  aria-label="Filter by Guide"
                >
                  <option value="all">All Guides</option>
                  <option value="unassigned">Unassigned</option>
                  {uniqueGuides.map((gu) => (
                    <option key={gu._id} value={gu._id}>{gu.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <div className="card animate-pulse h-56" />
            ) : filteredGroups.length === 0 ? (
              <div className="card text-center py-12">
                <FiUsers className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <p className="text-sm text-gray-500">No groups found matching your filters.</p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="card overflow-x-auto hidden md:block p-0">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400 uppercase">
                        <th className="p-4">Group</th>
                        <th className="p-4">Project Title</th>
                        <th className="p-4">Members</th>
                        <th className="p-4">Guide</th>
                        <th className="p-4">Project Status</th>
                        <th className="p-4">Progress</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                      {filteredGroups.map((g) => (
                        <tr
                          key={g._id}
                          onClick={() => navigate(`/admin/groups/${g._id}?classId=${selectedClassId}`)}
                          className="hover:bg-gray-50 dark:hover:bg-gray-800/40 cursor-pointer transition-colors"
                        >
                          <td className="p-4 font-semibold text-primary-600 dark:text-primary-400">{g.groupName}</td>
                          <td className="p-4 text-gray-700 dark:text-gray-200">{g.projectDetails?.title || 'Not submitted'}</td>
                          <td className="p-4 text-xs text-gray-500">
                            <span className="font-medium text-gray-700 dark:text-gray-300">{g.members?.length || 0}</span>
                            {g.members?.length > 0 && (
                              <span className="block truncate max-w-[180px]">
                                {g.members.map((m) => m.name).join(', ')}
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-xs text-gray-600 dark:text-gray-300">{g.guide?.name || 'Unassigned'}</td>
                          <td className="p-4">
                            <span className={statusBadge(g.projectStatus)}>
                              {g.projectStatus?.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="p-4 text-xs font-semibold">{g.progressPercentage ?? 0}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Single-Column Cards */}
                <div className="grid grid-cols-1 gap-3 md:hidden">
                  {filteredGroups.map((g) => (
                    <button
                      key={g._id}
                      onClick={() => navigate(`/admin/groups/${g._id}?classId=${selectedClassId}`)}
                      className="card p-4 text-left space-y-2.5 hover:border-primary-300 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-base text-primary-600 dark:text-primary-400">{g.groupName}</h3>
                          <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                            {g.projectDetails?.title || 'Project not submitted'}
                          </p>
                        </div>
                        <span className={statusBadge(g.projectStatus)}>
                          {g.projectStatus?.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t border-gray-100 dark:border-gray-800">
                        <span>Members: {g.members?.length || 0} · Guide: {g.guide?.name || 'Unassigned'}</span>
                        <span className="font-semibold">{g.progressPercentage ?? 0}%</span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </PageLayout>
  )
}
