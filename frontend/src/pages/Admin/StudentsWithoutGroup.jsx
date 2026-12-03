import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAcademicYear } from '../../context/AcademicYearContext'
import { FiArrowLeft, FiSearch, FiRefreshCw, FiUserX, FiEye } from 'react-icons/fi'

export default function StudentsWithoutGroup() {
  const { selectedYearId, selectedYear } = useAcademicYear()
  const [students, setStudents] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 })
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [className, setClassName] = useState('')
  const [year, setYear] = useState('')
  const [section, setSection] = useState('')
  const [page, setPage] = useState(1)

  const fetchUnassigned = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        groupStatus: 'without_group',
        activeOnly: 'true',
        page: String(page),
        limit: '20',
      })
      if (selectedYearId) params.set('academicYearId', selectedYearId)
      if (search.trim()) params.set('search', search.trim())
      if (department.trim()) params.set('department', department.trim())
      if (className.trim()) params.set('className', className.trim())
      if (year) params.set('year', year)
      if (section) params.set('section', section)

      const { data } = await api.get(`/admin/students?${params.toString()}`)
      setStudents(data.students || [])
      setPagination(data.pagination || { total: 0, page: 1, totalPages: 1 })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load students without a group')
    } finally {
      setLoading(false)
    }
  }, [selectedYearId, search, department, className, year, section, page])

  useEffect(() => {
    fetchUnassigned()
  }, [fetchUnassigned])

  return (
    <PageLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to={selectedYearId ? `/admin/academic-years/${selectedYearId}` : '/admin/academic-years'}
              className="btn-secondary p-2"
              title="Back to Dashboard"
            >
              <FiArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1>Students Without a Group</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {selectedYear ? `Academic Year: ${selectedYear.name}` : 'All Academic Years'} · {pagination.total} active student(s) ungrouped
              </p>
            </div>
          </div>

          <button onClick={fetchUnassigned} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5 self-start sm:self-auto">
            <FiRefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        {/* Search & Filters */}
        <div className="card p-4 space-y-3">
          <div className="relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              placeholder="Search by student name or enrollment number..."
              className="input-field pl-10"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <input value={department} onChange={(e) => { setDepartment(e.target.value); setPage(1) }} placeholder="Department (CSE)" className="input-field text-xs" />
            <input value={className} onChange={(e) => { setClassName(e.target.value); setPage(1) }} placeholder="Class (CS)" className="input-field text-xs" />
            <select value={year} onChange={(e) => { setYear(e.target.value); setPage(1) }} className="input-field text-xs" aria-label="Filter by Year">
              <option value="">All Years (1-4)</option>
              <option value="1">Year 1</option>
              <option value="2">Year 2</option>
              <option value="3">Year 3</option>
              <option value="4">Year 4</option>
            </select>
            <input type="number" min="1" step="1" value={section} onChange={(e) => { setSection(e.target.value); setPage(1) }} placeholder="Section (1, 2...)" className="input-field text-xs" />
          </div>
        </div>

        {loading ? (
          <div className="card animate-pulse h-56" />
        ) : students.length === 0 ? (
          <div className="card text-center py-12">
            <FiUserX className="w-10 h-10 text-green-500 mx-auto mb-2" />
            <p className="text-sm text-gray-600 dark:text-gray-300 font-medium">
              All active students in this filter belong to a group.
            </p>
          </div>
        ) : (
          <>
            <div className="card overflow-x-auto hidden md:block p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400 uppercase">
                    <th className="p-4">Student Name</th>
                    <th className="p-4">Enrollment</th>
                    <th className="p-4">Class / Dept</th>
                    <th className="p-4">Year / Sec</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                  {students.map((st) => (
                    <tr key={st._id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                      <td className="p-4 font-medium">{st.name}</td>
                      <td className="p-4 text-xs font-mono">{st.enrollmentNumber || '—'}</td>
                      <td className="p-4 text-xs">{st.academicClassRef?.name || st.className || '—'} ({st.department || '—'})</td>
                      <td className="p-4 text-xs">Yr {st.year || '—'} · Sec {st.section || '—'}</td>
                      <td className="p-4">
                        <span className="badge-rejected">Without Group</span>
                      </td>
                      <td className="p-4 text-right">
                        <Link to={`/admin/students?studentId=${st._id}`} className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1">
                          <FiEye className="w-3.5 h-3.5" /> View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-3 md:hidden">
              {students.map((st) => (
                <div key={st._id} className="card p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-base">{st.name}</h3>
                      <p className="text-xs text-gray-400">{st.enrollmentNumber}</p>
                    </div>
                    <span className="badge-rejected">Without Group</span>
                  </div>
                  <p className="text-xs text-gray-500">
                    {st.department || '—'} · {st.academicClassRef?.name || st.className || '—'} · Yr {st.year || '—'} Sec {st.section || '—'}
                  </p>
                  <Link to={`/admin/students?studentId=${st._id}`} className="btn-secondary w-full text-xs py-2 text-center block">
                    View Student Profile
                  </Link>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>Page {pagination.page} of {pagination.totalPages}</span>
              <div className="flex gap-2">
                <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-40">
                  Previous
                </button>
                <button disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)} className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-40">
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </PageLayout>
  )
}
