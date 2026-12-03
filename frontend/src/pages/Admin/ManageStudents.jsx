import { useState, useEffect, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import Modal from '../../components/shared/Modal'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAcademicYear } from '../../context/AcademicYearContext'
import {
  FiArrowLeft, FiSearch, FiEye, FiEdit2, FiPower, FiUsers, FiExternalLink
} from 'react-icons/fi'

const PROFILE_TABS = [
  { id: 'personal', label: 'Personal' },
  { id: 'academic', label: 'Academic' },
  { id: 'group', label: 'Group & Members' },
  { id: 'project', label: 'Project' },
  { id: 'guide', label: 'Guide' },
  { id: 'progress', label: 'Progress' },
  { id: 'meetings', label: 'Meetings' },
  { id: 'submissions', label: 'Submissions' },
  { id: 'marks', label: 'Marks' },
]

export default function ManageStudents() {
  const [searchParams] = useSearchParams()
  const { selectedYearId, selectedYear } = useAcademicYear()

  const [students, setStudents] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 })
  const [loading, setLoading] = useState(true)

  // Search & filters
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [className, setClassName] = useState('')
  const [year, setYear] = useState('')
  const [section, setSection] = useState('')
  const [groupStatus, setGroupStatus] = useState('')
  const [page, setPage] = useState(1)

  // Profile modal
  const [profileModal, setProfileModal] = useState(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileTab, setProfileTab] = useState('personal')

  // Edit modal
  const [editModal, setEditModal] = useState(null)
  const [editForm, setEditForm] = useState({ name: '', email: '', phoneNumber: '' })
  const [submitting, setSubmitting] = useState(false)

  const fetchStudents = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), limit: '15' })
      if (selectedYearId) params.set('academicYearId', selectedYearId)
      if (search.trim()) params.set('search', search.trim())
      if (department.trim()) params.set('department', department.trim())
      if (className.trim()) params.set('className', className.trim())
      if (year) params.set('year', year)
      if (section) params.set('section', section)
      if (groupStatus) params.set('groupStatus', groupStatus)

      const { data } = await api.get(`/admin/students?${params.toString()}`)
      setStudents(data.students || [])
      setPagination(data.pagination || { total: 0, page: 1, totalPages: 1 })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load students')
    } finally {
      setLoading(false)
    }
  }, [selectedYearId, search, department, className, year, section, groupStatus, page])

  useEffect(() => {
    fetchStudents()
  }, [fetchStudents])

  const openProfile = useCallback(async (studentId) => {
    setProfileModal({ loading: true })
    setProfileLoading(true)
    setProfileTab('personal')
    try {
      const q = selectedYearId ? `?academicYearId=${selectedYearId}` : ''
      const { data } = await api.get(`/admin/students/${studentId}/profile${q}`)
      setProfileModal(data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load student profile')
      setProfileModal(null)
    } finally {
      setProfileLoading(false)
    }
  }, [selectedYearId])

  useEffect(() => {
    const sid = searchParams.get('studentId')
    if (sid) openProfile(sid)
  }, [searchParams, openProfile])

  const openEdit = (st) => {
    setEditModal(st)
    setEditForm({
      name: st.name || '',
      email: st.email || '',
      phoneNumber: st.phoneNumber || '',
    })
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await api.put(`/admin/users/${editModal._id}`, editForm)
      toast.success('Student updated')
      setEditModal(null)
      fetchStudents()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update student')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleStatus = async (st) => {
    const action = st.isActive ? 'deactivate' : 'activate'
    if (!window.confirm(`Are you sure you want to ${action} ${st.name}?`)) return
    try {
      await api.put(`/admin/users/${st._id}/status`, { isActive: !st.isActive })
      toast.success(`Student ${action}d`)
      fetchStudents()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status')
    }
  }

  const resetFilters = () => {
    setSearch('')
    setDepartment('')
    setClassName('')
    setYear('')
    setSection('')
    setGroupStatus('')
    setPage(1)
  }

  const isArchived = selectedYear?.status === 'Archived'

  return (
    <PageLayout>
      <div className="max-w-7xl mx-auto space-y-6">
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
              <h1>Manage Students</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {selectedYear ? `Academic Year: ${selectedYear.name}` : 'All Academic Years'} · {pagination.total} student(s)
              </p>
            </div>
          </div>

          <Link to="/admin/students-unassigned" className="btn-secondary text-xs py-2 px-3 self-start sm:self-auto">
            Students Without Group
          </Link>
        </div>

        {/* Search & Filters */}
        <div className="card p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="relative md:col-span-2">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                placeholder="Search by name, enrollment number, or email..."
                className="input-field pl-10"
              />
            </div>
            <select
              value={groupStatus}
              onChange={(e) => { setGroupStatus(e.target.value); setPage(1) }}
              className="input-field text-sm"
              aria-label="Filter by Group Status"
            >
              <option value="">All Group Statuses</option>
              <option value="in_group">In Group</option>
              <option value="without_group">Without Group</option>
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <input
              value={department}
              onChange={(e) => { setDepartment(e.target.value); setPage(1) }}
              placeholder="Dept (e.g. CSE)"
              className="input-field text-xs"
            />
            <input
              value={className}
              onChange={(e) => { setClassName(e.target.value); setPage(1) }}
              placeholder="Class (e.g. CS)"
              className="input-field text-xs"
            />
            <select
              value={year}
              onChange={(e) => { setYear(e.target.value); setPage(1) }}
              className="input-field text-xs"
              aria-label="Filter by Year"
            >
              <option value="">All Years (1-4)</option>
              <option value="1">Year 1</option>
              <option value="2">Year 2</option>
              <option value="3">Year 3</option>
              <option value="4">Year 4</option>
            </select>
            <input
              type="number"
              min="1"
              step="1"
              value={section}
              onChange={(e) => { setSection(e.target.value); setPage(1) }}
              placeholder="Section (1, 2...)"
              className="input-field text-xs"
            />
            <button onClick={resetFilters} className="btn-secondary text-xs py-2">
              Reset Filters
            </button>
          </div>
        </div>

        {/* Table / Cards */}
        {loading ? (
          <div className="card animate-pulse h-64" />
        ) : students.length === 0 ? (
          <div className="card text-center py-12">
            <FiUsers className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500">No students found matching your filters.</p>
          </div>
        ) : (
          <>
            <div className="card overflow-x-auto hidden lg:block p-0">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-gray-400 uppercase">
                    <th className="p-3.5">Student</th>
                    <th className="p-3.5">Enrollment</th>
                    <th className="p-3.5">Dept / Class</th>
                    <th className="p-3.5">Yr / Sec</th>
                    <th className="p-3.5">Academic Yr</th>
                    <th className="p-3.5">Group</th>
                    <th className="p-3.5">Activation</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                  {students.map((st) => (
                    <tr key={st._id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                      <td className="p-3.5">
                        <button onClick={() => openProfile(st._id)} className="font-semibold text-sm text-left hover:text-primary-600">
                          {st.name}
                        </button>
                        <p className="text-gray-400">{st.email}</p>
                        {!st.isActive && <span className="badge-rejected mt-0.5">Inactive</span>}
                      </td>
                      <td className="p-3.5 font-mono">{st.enrollmentNumber || '—'}</td>
                      <td className="p-3.5">{st.department || '—'} / {st.academicClassRef?.name || st.className || '—'}</td>
                      <td className="p-3.5">Yr {st.year || '—'} · Sec {st.section || '—'}</td>
                      <td className="p-3.5">{st.academicYearRef?.name || '—'}</td>
                      <td className="p-3.5">
                        {st.group ? (
                          <Link to={`/admin/groups/${st.group._id}`} className="text-primary-600 hover:underline font-medium">
                            {st.group.groupName}
                          </Link>
                        ) : (
                          <span className="badge-rejected">Without Group</span>
                        )}
                      </td>
                      <td className="p-3.5">
                        <span className={st.isActivated !== false ? 'badge-approved' : 'badge-pending'}>
                          {st.isActivated !== false ? 'Activated' : 'Pending'}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openProfile(st._id)} className="btn-secondary p-1.5" title="View Full Profile">
                            <FiEye className="w-3.5 h-3.5" />
                          </button>
                          {!isArchived && (
                            <>
                              <button onClick={() => openEdit(st)} className="btn-secondary p-1.5" title="Edit Student">
                                <FiEdit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleToggleStatus(st)}
                                className={`p-1.5 rounded-lg border ${st.isActive ? 'border-red-200 text-red-600' : 'border-green-200 text-green-600'}`}
                                title={st.isActive ? 'Deactivate' : 'Activate'}
                              >
                                <FiPower className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile / Tablet Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
              {students.map((st) => (
                <div key={st._id} className="card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-base">{st.name}</h3>
                      <p className="text-xs text-gray-400">{st.enrollmentNumber} · {st.email}</p>
                    </div>
                    <span className={st.group ? 'badge-approved' : 'badge-rejected'}>
                      {st.group ? st.group.groupName : 'Without Group'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">
                    {st.department || '—'} · {st.academicClassRef?.name || st.className || '—'} · Yr {st.year || '—'} Sec {st.section || '—'}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button onClick={() => openProfile(st._id)} className="btn-secondary flex-1 text-xs py-2">
                      Profile
                    </button>
                    {!isArchived && (
                      <>
                        <button onClick={() => openEdit(st)} className="btn-primary flex-1 text-xs py-2">
                          Edit
                        </button>
                        <button onClick={() => handleToggleStatus(st)} className="btn-secondary px-3 py-2 text-xs">
                          {st.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between text-xs text-gray-500 pt-2">
              <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)</span>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Edit Student Modal (permitted fields only) */}
      <Modal isOpen={Boolean(editModal)} onClose={() => setEditModal(null)} title={`Edit Student: ${editModal?.name || ''}`}>
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Full Name</label>
            <input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="input-field" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} className="input-field" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Phone Number (10 digits)</label>
            <input value={editForm.phoneNumber} onChange={(e) => setEditForm({ ...editForm, phoneNumber: e.target.value })} className="input-field" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditModal(null)} className="btn-secondary text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary text-sm">{submitting ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </Modal>

      {/* Full Student Profile Modal */}
      <Modal
        isOpen={Boolean(profileModal)}
        onClose={() => setProfileModal(null)}
        title={profileModal?.student?.name || 'Student Profile'}
        size="lg"
      >
        {profileLoading ? (
          <div className="h-40 animate-pulse bg-gray-100 dark:bg-gray-800 rounded" />
        ) : profileModal?.student ? (
          <div className="space-y-4 text-sm">
            <div className="flex gap-1.5 overflow-x-auto pb-2 border-b border-gray-100 dark:border-gray-800">
              {PROFILE_TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setProfileTab(t.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                    profileTab === t.id ? 'bg-primary-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {profileTab === 'personal' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><p className="text-xs text-gray-400">Name</p><p className="font-medium">{profileModal.student.name}</p></div>
                <div><p className="text-xs text-gray-400">Email</p><p>{profileModal.student.email}</p></div>
                <div><p className="text-xs text-gray-400">Enrollment</p><p>{profileModal.student.enrollmentNumber || '—'}</p></div>
                <div><p className="text-xs text-gray-400">Account Status</p><p>{profileModal.student.isActive ? 'Active' : 'Inactive'} · {profileModal.student.isActivated !== false ? 'Activated' : 'Pending Activation'}</p></div>
              </div>
            )}

            {profileTab === 'academic' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><p className="text-xs text-gray-400">Academic Year</p><p className="font-medium">{profileModal.student.academicYearRef?.name || '—'}</p></div>
                <div><p className="text-xs text-gray-400">Department</p><p>{profileModal.student.department || '—'}</p></div>
                <div><p className="text-xs text-gray-400">Class</p><p>{profileModal.student.academicClassRef?.name || profileModal.student.className || '—'}</p></div>
                <div><p className="text-xs text-gray-400">Year & Section</p><p>Year {profileModal.student.year || '—'} · Section {profileModal.student.section || '—'}</p></div>
              </div>
            )}

            {profileTab === 'group' && (
              !profileModal.group ? (
                <p className="text-gray-400">Student is not part of any group.</p>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{profileModal.group.groupName}</p>
                    <Link to={`/admin/groups/${profileModal.group._id}`} className="btn-primary text-xs py-1 px-2.5 inline-flex items-center gap-1">
                      Open Group Details <FiExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                  <div className="space-y-1.5">
                    {(profileModal.group.members || []).map((m) => (
                      <div key={m._id} className="p-2 rounded bg-gray-50 dark:bg-gray-800 flex justify-between text-xs">
                        <span>{m.name} ({m.enrollmentNumber})</span>
                        {profileModal.group.leader?._id === m._id && <span className="badge-info">Leader</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )
            )}

            {profileTab === 'project' && (
              !profileModal.group?.projectDetails?.title ? (
                <p className="text-gray-400">No project submitted.</p>
              ) : (
                <div className="space-y-2">
                  <p><strong>Title:</strong> {profileModal.group.projectDetails.title}</p>
                  <p><strong>Domain:</strong> {profileModal.group.projectDetails.domain}</p>
                  <p><strong>Status:</strong> {profileModal.group.projectStatus}</p>
                  <p className="text-xs text-gray-500">{profileModal.group.projectDetails.description}</p>
                </div>
              )
            )}

            {profileTab === 'guide' && (
              !profileModal.group?.guide ? (
                <p className="text-gray-400">No guide assigned.</p>
              ) : (
                <div className="space-y-1">
                  <p><strong>Name:</strong> {profileModal.group.guide.name}</p>
                  <p><strong>Email:</strong> {profileModal.group.guide.email}</p>
                  <p><strong>Department:</strong> {profileModal.group.guide.department || '—'}</p>
                </div>
              )
            )}

            {profileTab === 'progress' && (
              !profileModal.progress ? (
                <p className="text-gray-400">No progress recorded yet (0%).</p>
              ) : (
                <div className="space-y-2">
                  <p className="font-semibold">Progress: {profileModal.progress.progressPercentage}%</p>
                  {(profileModal.progress.milestones || []).map((m) => (
                    <div key={m.milestoneId} className="flex justify-between text-xs p-2 bg-gray-50 dark:bg-gray-800 rounded">
                      <span>{m.title}</span>
                      <span>{m.status}</span>
                    </div>
                  ))}
                </div>
              )
            )}

            {profileTab === 'meetings' && (
              !profileModal.meetings?.length ? (
                <p className="text-gray-400">No meetings recorded.</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {profileModal.meetings.map((m) => (
                    <div key={m._id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded text-xs flex justify-between">
                      <span>#{m.meetingNumber} · {new Date(m.scheduledDate).toLocaleDateString()} ({m.mode})</span>
                      <span className="capitalize font-medium">{m.status}</span>
                    </div>
                  ))}
                </div>
              )
            )}

            {profileTab === 'submissions' && (
              !profileModal.submissions?.length ? (
                <p className="text-gray-400">No submissions uploaded by this student.</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {profileModal.submissions.map((s) => (
                    <div key={s._id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded text-xs flex justify-between">
                      <span>{s.title} (v{s.versions?.length || 1})</span>
                      <span>{s.status}</span>
                    </div>
                  ))}
                </div>
              )
            )}

            {profileTab === 'marks' && (
              !profileModal.evaluations?.length ? (
                <p className="text-gray-400">No evaluations recorded yet.</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {profileModal.evaluations.map((ev) => {
                    const sm = (ev.studentMarks || []).find((x) => String(x.student) === profileModal.student._id)
                    return (
                      <div key={ev._id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded text-xs flex justify-between">
                        <span>{ev.milestone} ({ev.milestoneType})</span>
                        <span className="font-bold">{sm ? `${sm.marks} / ${ev.maxMarks}` : 'Pending'}</span>
                      </div>
                    )
                  })}
                </div>
              )
            )}
          </div>
        ) : null}
      </Modal>
    </PageLayout>
  )
}
