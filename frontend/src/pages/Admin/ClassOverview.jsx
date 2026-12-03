import { useState, useEffect, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { FiArrowLeft, FiUsers, FiUserCheck, FiFolder, FiCheckSquare, FiUserPlus, FiUserMinus } from 'react-icons/fi'

export default function ClassOverview() {
  const { classId } = useParams()
  const [data, setData] = useState(null)
  const [allTeachers, setAllTeachers] = useState([])
  const [selectedTeacherId, setSelectedTeacherId] = useState('')
  const [assigning, setAssigning] = useState(false)
  const [loading, setLoading] = useState(true)

  const fetchOverview = useCallback(() => {
    setLoading(true)
    Promise.all([
      api.get(`/admin/classes/${classId}/overview`),
      api.get('/admin/users?role=teacher&limit=200'),
    ])
      .then(([ovRes, tRes]) => {
        setData(ovRes.data)
        setAllTeachers(tRes.data.users || [])
      })
      .catch((err) => toast.error(err.response?.data?.message || 'Failed to load class overview'))
      .finally(() => setLoading(false))
  }, [classId])

  useEffect(() => {
    fetchOverview()
  }, [fetchOverview])

  const handleTeacherAssignment = async (teacherId, action) => {
    if (!teacherId) return
    setAssigning(true)
    try {
      const res = await api.put(`/admin/classes/${classId}/teachers`, { teacherId, action })
      toast.success(res.data.message || 'Updated teacher assignment')
      setSelectedTeacherId('')
      fetchOverview()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update teacher assignment')
    } finally {
      setAssigning(false)
    }
  }

  const cls = data?.academicClass
  const yr = data?.academicYear
  const stats = data?.stats || {}
  const teachers = data?.teachers || []
  const students = data?.students || []
  const groups = data?.groups || []

  const statusBadge = (s) => ({
    not_submitted: 'badge-info',
    pending: 'badge-pending',
    approved: 'badge-approved',
    rejected: 'badge-rejected',
  })[s] || 'badge-info'

  return (
    <PageLayout>
      <div className="space-y-6">
        {/* Header / Breadcrumb */}
        <div className="flex items-center gap-3">
          <Link
            to={yr ? `/admin/academic-years/${yr._id}` : '/admin/academic-years'}
            className="btn-secondary p-2"
            title="Back to Academic Year"
          >
            <FiArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              <Link to="/admin/academic-years" className="hover:underline">Academic Years</Link>
              {yr && (
                <>
                  {' / '}
                  <Link to={`/admin/academic-years/${yr._id}`} className="hover:underline">{yr.name}</Link>
                </>
              )}
            </p>
            <h1>
              {cls ? `${cls.name}${cls.section ? ` (Section ${cls.section})` : ''}` : 'Class Overview'}
            </h1>
            {cls && (cls.department || cls.year) && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {[cls.department, cls.year].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>

        {/* Stat Cards */}
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => <div key={i} className="card animate-pulse h-24" />)}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="card flex items-start gap-3 p-4">
              <div className="p-2 rounded-lg bg-green-50 dark:bg-green-950/30 text-green-600">
                <FiUserCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-gray-400">Teachers</p>
                <p className="text-2xl font-bold">{stats.teachersCount ?? 0}</p>
              </div>
            </div>
            <div className="card flex items-start gap-3 p-4">
              <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-600">
                <FiUsers className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-gray-400">Students</p>
                <p className="text-2xl font-bold">{stats.studentsCount ?? 0}</p>
              </div>
            </div>
            <div className="card flex items-start gap-3 p-4">
              <div className="p-2 rounded-lg bg-purple-50 dark:bg-purple-950/30 text-purple-600">
                <FiFolder className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-gray-400">Groups</p>
                <p className="text-2xl font-bold">{stats.groupsCount ?? 0}</p>
              </div>
            </div>
            <div className="card flex items-start gap-3 p-4">
              <div className="p-2 rounded-lg bg-yellow-50 dark:bg-yellow-950/30 text-yellow-600">
                <FiCheckSquare className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-gray-400">Projects Submitted</p>
                <p className="text-2xl font-bold">{stats.projectsCount ?? 0}</p>
              </div>
            </div>
          </div>
        )}

        {/* Teachers & Students */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <h2>Assigned Teachers ({teachers.length})</h2>
              {yr?.status !== 'Archived' && (
                <div className="flex items-center gap-2">
                  <select
                    value={selectedTeacherId}
                    onChange={(e) => setSelectedTeacherId(e.target.value)}
                    className="input-field text-xs py-1.5"
                    aria-label="Assign Teacher to Class"
                  >
                    <option value="">Assign teacher...</option>
                    {allTeachers
                      .filter((t) => !teachers.some((assigned) => assigned._id === t._id))
                      .map((t) => (
                        <option key={t._id} value={t._id}>
                          {t.name} ({t.facultyId || t.email})
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedTeacherId || assigning}
                    onClick={() => handleTeacherAssignment(selectedTeacherId, 'assign')}
                    className="btn-primary text-xs py-1.5 px-2.5 flex items-center gap-1"
                  >
                    <FiUserPlus className="w-3.5 h-3.5" /> Assign
                  </button>
                </div>
              )}
            </div>
            {teachers.length === 0 ? (
              <p className="text-sm text-gray-400">No teachers linked to this class yet.</p>
            ) : (
              <div className="space-y-2">
                {teachers.map((t) => (
                  <div key={t._id} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 flex items-center justify-between text-sm gap-2">
                    <div>
                      <p className="font-medium">
                        {t.name}{' '}
                        {t.isGuide && <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">Guide</span>}
                      </p>
                      <p className="text-xs text-gray-400">{t.email} · {t.facultyId || 'N/A'}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={t.isActive ? 'badge-approved' : 'badge-rejected'}>
                        {t.isActive ? 'Active' : 'Inactive'}
                      </span>
                      {yr?.status !== 'Archived' && (
                        <button
                          type="button"
                          disabled={assigning}
                          onClick={() => handleTeacherAssignment(t._id, 'remove')}
                          className="btn-secondary p-1.5 text-red-600"
                          title="Remove from class (keeps teacher account)"
                        >
                          <FiUserMinus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="mb-3">Students ({students.length})</h2>
            {students.length === 0 ? (
              <p className="text-sm text-gray-400">No students linked to this class yet.</p>
            ) : (
              <div className="max-h-64 overflow-y-auto space-y-2">
                {students.map((s) => (
                  <div key={s._id} className="p-2.5 rounded-lg bg-gray-50 dark:bg-gray-800/60 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-gray-400">{s.enrollmentNumber || s.email}</p>
                    </div>
                    <span className="text-xs text-gray-500">{s.className} {s.section}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Groups Table */}
        <div className="card">
          <h2 className="mb-3">Groups & Projects ({groups.length})</h2>
          {groups.length === 0 ? (
            <p className="text-sm text-gray-400">No groups found in this class.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400">
                    <th className="pb-2">Group</th>
                    <th className="pb-2">Leader</th>
                    <th className="pb-2">Project Title</th>
                    <th className="pb-2">Status</th>
                    <th className="pb-2">Guide</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                  {groups.map((g) => (
                    <tr key={g._id}>
                      <td className="py-2.5 font-medium">{g.groupName}</td>
                      <td className="py-2.5 text-gray-600 dark:text-gray-300">{g.leader?.name || '—'}</td>
                      <td className="py-2.5 text-gray-500">{g.projectDetails?.title || '—'}</td>
                      <td className="py-2.5">
                        <span className={statusBadge(g.projectStatus)}>{g.projectStatus?.replace('_', ' ')}</span>
                      </td>
                      <td className="py-2.5 text-gray-500">{g.guide?.name || 'Unassigned'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PageLayout>
  )
}
