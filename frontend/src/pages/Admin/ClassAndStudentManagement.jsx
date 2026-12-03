import { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import Modal from '../../components/shared/Modal'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAcademicYear } from '../../context/AcademicYearContext'
import {
  FiArrowLeft, FiPlus, FiEdit2, FiArrowRight, FiSearch, FiEye, FiPower, FiLayers, FiUsers, FiTrash2, FiRepeat
} from 'react-icons/fi'

const emptyClassForm = { name: '', department: '', year: '', section: '', description: '', isActive: true }
const emptyStudentForm = { name: '', email: '', password: '', enrollmentNumber: '', department: '', year: '', section: '', academicClassId: '', phoneNumber: '' }

export default function ClassAndStudentManagement() {
  const navigate = useNavigate()
  const { academicYears, selectedYearId, selectedYear } = useAcademicYear()
  const [tab, setTab] = useState('classes')

  const [classes, setClasses] = useState([])
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)

  // Class modal
  const [classModal, setClassModal] = useState(false)
  const [editingClass, setEditingClass] = useState(null)
  const [classForm, setClassForm] = useState(emptyClassForm)

  // Student filters & modals
  const [search, setSearch] = useState('')
  const [classSearch, setClassSearch] = useState('')
  const [classDeptFilter, setClassDeptFilter] = useState('')
  const [classStatusFilter, setClassStatusFilter] = useState('')
  const [transferModal, setTransferModal] = useState(null)
  const [transferTargetClassId, setTransferTargetClassId] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [studentModal, setStudentModal] = useState(false)
  const [editingStudent, setEditingStudent] = useState(null)
  const [studentForm, setStudentForm] = useState(emptyStudentForm)
  const [studentYearId, setStudentYearId] = useState('')
  const [detailModal, setDetailModal] = useState(null)

  const [submitting, setSubmitting] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const classPromise = selectedYearId
        ? api.get(`/admin/academic-years/${selectedYearId}/overview`)
        : Promise.resolve({ data: { classes: [] } })

      const sParams = new URLSearchParams({ role: 'student' })
      if (selectedYearId) sParams.set('academicYearId', selectedYearId)
      if (classFilter) sParams.set('academicClassId', classFilter)
      if (search.trim()) sParams.set('search', search.trim())

      const [cRes, sRes] = await Promise.allSettled([
        classPromise,
        api.get(`/admin/users?${sParams.toString()}`),
      ])

      if (cRes.status === 'fulfilled') setClasses(cRes.value.data.classes || [])
      if (sRes.status === 'fulfilled') setStudents(sRes.value.data.users || [])
    } catch {
      toast.error('Failed to load classes and students')
    } finally {
      setLoading(false)
    }
  }, [selectedYearId, classFilter, search])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const isArchived = selectedYear?.status === 'Archived'

  // Class handlers
  const openCreateClass = () => {
    setEditingClass(null)
    setClassForm(emptyClassForm)
    setClassModal(true)
  }

  const openEditClass = (cls) => {
    setEditingClass(cls)
    setClassForm({
      name: cls.name || '',
      department: cls.department || '',
      year: cls.year || '',
      section: cls.section || '',
      description: cls.description || '',
      isActive: cls.isActive !== false,
    })
    setClassModal(true)
  }

  const handleSaveClass = async (e) => {
    e.preventDefault()
    if (!selectedYearId) return toast.error('Select an academic year first')
    setSubmitting(true)
    try {
      if (editingClass) {
        await api.put(`/admin/classes/${editingClass._id}`, { ...classForm, academicYearId: selectedYearId })
        toast.success('Class updated')
      } else {
        await api.post(`/admin/academic-years/${selectedYearId}/classes`, classForm)
        toast.success('Class created')
      }
      setClassModal(false)
      fetchData()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save class')
    } finally {
      setSubmitting(false)
    }
  }

  // Student handlers
  const openRegisterStudent = () => {
    setEditingStudent(null)
    setStudentForm(emptyStudentForm)
    setStudentYearId(selectedYearId || '')
    setStudentModal(true)
  }

  const openEditStudent = (st) => {
    setEditingStudent(st)
    setStudentYearId(st.academicYearRef?._id || selectedYearId || '')
    setStudentForm({
      name: st.name || '',
      email: st.email || '',
      password: '',
      enrollmentNumber: st.enrollmentNumber || '',
      department: st.department || st.className || '',
      year: st.year != null ? String(st.year) : '',
      section: st.section != null ? String(st.section) : '',
      academicClassId: st.academicClassRef?._id || '',
      phoneNumber: st.phoneNumber || '',
    })
    setStudentModal(true)
  }

  const handleSaveStudent = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      if (editingStudent) {
        await api.put(`/admin/users/${editingStudent._id}`, {
          name: studentForm.name,
          email: studentForm.email,
          department: studentForm.department,
          year: studentForm.year,
          section: studentForm.section,
          phoneNumber: studentForm.phoneNumber,
          academicYearId: studentYearId || null,
          academicClassId: studentForm.academicClassId || null,
        })
        toast.success('Student updated')
      } else {
        await api.post('/admin/users', {
          ...studentForm,
          role: 'student',
          academicYearId: studentYearId || undefined,
          academicClassId: studentForm.academicClassId || undefined,
        })
        toast.success('Student registered')
      }
      setStudentModal(false)
      fetchData()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save student')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleStudentStatus = async (st) => {
    const action = st.isActive ? 'deactivate' : 'activate'
    if (!window.confirm(`Are you sure you want to ${action} ${st.name}?`)) return
    try {
      await api.put(`/admin/users/${st._id}/status`, { isActive: !st.isActive })
      toast.success(`Student ${action}d`)
      fetchData()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status')
    }
  }

  const handleDeleteClass = async (cls) => {
    if (!window.confirm(`Attempt to delete class "${cls.name}${cls.section ? ` (${cls.section})` : ''}"?`)) return
    try {
      await api.delete(`/admin/classes/${cls._id}`)
      toast.success('Class deleted successfully')
      fetchData()
    } catch (err) {
      const deps = err.response?.data?.dependencies
      if (deps) {
        toast.error(
          `${err.response.data.message} (Teachers: ${deps.teachersCount}, Students: ${deps.studentsCount}, Groups: ${deps.groupsCount})`,
          { duration: 6000 }
        )
      } else {
        toast.error(err.response?.data?.message || 'Failed to delete class')
      }
    }
  }

  const handleTransferStudent = async (e) => {
    e.preventDefault()
    if (!transferModal || !transferTargetClassId) return
    setSubmitting(true)
    try {
      const { data } = await api.put(`/admin/students/${transferModal._id}/transfer-class`, {
        targetClassId: transferTargetClassId,
      })
      toast.success(data.message || 'Student transferred successfully')
      setTransferModal(null)
      setTransferTargetClassId('')
      fetchData()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to transfer student')
    } finally {
      setSubmitting(false)
    }
  }

  const openStudentDetails = async (userId) => {
    try {
      const { data } = await api.get(`/admin/users/${userId}/details`)
      setDetailModal(data)
    } catch {
      toast.error('Failed to load student details')
    }
  }

  return (
    <PageLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to={selectedYearId ? `/admin/academic-years/${selectedYearId}` : '/admin/academic-years'}
              className="btn-secondary p-2"
              title="Back to Year Dashboard"
            >
              <FiArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1>Class & Student Management</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {selectedYear ? `Academic Year: ${selectedYear.name} (${selectedYear.status})` : 'Select an Academic Year to manage classes'}
              </p>
            </div>
          </div>

          {!isArchived && (
            <button
              onClick={tab === 'classes' ? openCreateClass : openRegisterStudent}
              className="btn-primary flex items-center gap-2 self-start sm:self-auto text-sm"
            >
              <FiPlus className="w-4 h-4" />
              {tab === 'classes' ? 'Add Class' : 'Register Student'}
            </button>
          )}
        </div>

        {/* Clean Tabs */}
        <div className="flex gap-2 border-b border-gray-200 dark:border-gray-800 pb-2">
          <button
            onClick={() => setTab('classes')}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
              tab === 'classes' ? 'bg-primary-600 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            <FiLayers className="w-4 h-4" /> Classes ({classes.length})
          </button>
          <button
            onClick={() => setTab('students')}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
              tab === 'students' ? 'bg-primary-600 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            <FiUsers className="w-4 h-4" /> Students ({students.length})
          </button>
        </div>

        {tab === 'classes' ? (
          loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-40" />)}
            </div>
          ) : !selectedYearId ? (
            <div className="card text-center py-12">
              <p className="text-sm text-gray-500">Please select an academic year first.</p>
              <Link to="/admin/academic-years" className="btn-primary inline-block mt-3 text-sm">
                Go to Academic Years
              </Link>
            </div>
          ) : classes.length === 0 ? (
            <div className="card text-center py-12">
              <FiLayers className="w-10 h-10 text-gray-300 mx-auto mb-2" />
              <p className="text-sm text-gray-500">No classes created for this academic year yet.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="card p-4 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <input
                    value={classSearch}
                    onChange={(e) => setClassSearch(e.target.value)}
                    placeholder="Search classes by name, department, year, or section..."
                    className="input-field pl-10"
                  />
                </div>
                <select
                  value={classDeptFilter}
                  onChange={(e) => setClassDeptFilter(e.target.value)}
                  className="input-field sm:w-44 text-sm"
                  aria-label="Filter Classes by Department"
                >
                  <option value="">All Departments</option>
                  {Array.from(new Set(classes.map((c) => c.department).filter(Boolean))).map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select
                  value={classStatusFilter}
                  onChange={(e) => setClassStatusFilter(e.target.value)}
                  className="input-field sm:w-36 text-sm"
                  aria-label="Filter Classes by Status"
                >
                  <option value="">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {classes
                  .filter((cls) => {
                    if (classDeptFilter && cls.department !== classDeptFilter) return false
                    if (classStatusFilter === 'active' && !cls.isActive) return false
                    if (classStatusFilter === 'inactive' && cls.isActive) return false
                    if (classSearch.trim()) {
                      const q = classSearch.trim().toLowerCase()
                      const text = `${cls.name} ${cls.department || ''} ${cls.year || ''} ${cls.section || ''}`.toLowerCase()
                      if (!text.includes(q)) return false
                    }
                    return true
                  })
                  .map((cls) => (
                <div key={cls._id} className="card p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-base">
                          {cls.name}{cls.section ? ` — Sec ${cls.section}` : ''}
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {[cls.department, cls.year].filter(Boolean).join(' · ') || 'General'}
                        </p>
                      </div>
                      <span className={cls.isActive ? 'badge-approved' : 'badge-rejected'}>
                        {cls.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2 mt-4 text-center text-xs">
                      <div className="bg-gray-50 dark:bg-gray-800 p-2 rounded">
                        <p className="text-gray-400">Students</p>
                        <p className="font-bold">{cls.counts?.studentsCount ?? 0}</p>
                      </div>
                      <div className="bg-gray-50 dark:bg-gray-800 p-2 rounded">
                        <p className="text-gray-400">Faculty</p>
                        <p className="font-bold">{cls.counts?.teachersCount ?? 0}</p>
                      </div>
                      <div className="bg-gray-50 dark:bg-gray-800 p-2 rounded">
                        <p className="text-gray-400">Groups</p>
                        <p className="font-bold">{cls.counts?.groupsCount ?? 0}</p>
                      </div>
                      <div className="bg-gray-50 dark:bg-gray-800 p-2 rounded">
                        <p className="text-gray-400">Ungrouped</p>
                        <p className="font-bold">{cls.counts?.studentsWithoutGroupCount ?? 0}</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mt-4 pt-3 border-t border-gray-100 dark:border-gray-800">
                    <button
                      onClick={() => navigate(`/admin/classes/${cls._id}`)}
                      className="btn-primary flex-1 text-xs py-2 flex items-center justify-center gap-1"
                    >
                      Open Class <FiArrowRight className="w-3.5 h-3.5" />
                    </button>
                    {!isArchived && (
                      <>
                        <button onClick={() => openEditClass(cls)} className="btn-secondary p-2" title="Edit Class">
                          <FiEdit2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDeleteClass(cls)} className="btn-secondary p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30" title="Safe Delete Class">
                          <FiTrash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
              </div>
            </div>
          )
        ) : (
          <div className="space-y-4">
            <div className="card p-4 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search students by name, email, or enrollment..."
                  className="input-field pl-10"
                />
              </div>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="input-field sm:w-56 text-sm"
                aria-label="Filter Students by Class"
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}{c.section ? ` (Sec ${c.section})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <div className="card animate-pulse h-56" />
            ) : students.length === 0 ? (
              <div className="card text-center py-12">
                <p className="text-sm text-gray-500">No students found.</p>
              </div>
            ) : (
              <>
                <div className="card overflow-x-auto hidden md:block p-0">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400 uppercase">
                        <th className="p-4">Student</th>
                        <th className="p-4">Enrollment</th>
                        <th className="p-4">Class / Section</th>
                        <th className="p-4">Group</th>
                        <th className="p-4">Status</th>
                        <th className="p-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                      {students.map((st) => (
                        <tr key={st._id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                          <td className="p-4">
                            <p className="font-medium">{st.name}</p>
                            <p className="text-xs text-gray-400">{st.email}</p>
                          </td>
                          <td className="p-4 text-xs">{st.enrollmentNumber || '—'}</td>
                          <td className="p-4 text-xs">
                            {st.academicClassRef
                              ? `${st.academicClassRef.name}${st.academicClassRef.section ? ` (${st.academicClassRef.section})` : ''}`
                              : `${st.className || '—'} ${st.section || ''}`}
                          </td>
                          <td className="p-4 text-xs">{st.group?.groupName || 'No Group'}</td>
                          <td className="p-4">
                            <span className={st.isActive ? 'badge-approved' : 'badge-rejected'}>
                              {st.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="p-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button onClick={() => openStudentDetails(st._id)} className="btn-secondary p-1.5" title="View Details">
                                <FiEye className="w-4 h-4" />
                              </button>
                              {!isArchived && (
                                <>
                                  <button onClick={() => openEditStudent(st)} className="btn-secondary p-1.5" title="Edit Student">
                                    <FiEdit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => { setTransferModal(st); setTransferTargetClassId(st.academicClassRef?._id || '') }}
                                    className="btn-secondary p-1.5 text-indigo-600"
                                    title="Transfer Class"
                                  >
                                    <FiRepeat className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleToggleStudentStatus(st)}
                                    className={`p-1.5 rounded-lg border ${st.isActive ? 'border-red-200 text-red-600' : 'border-green-200 text-green-600'}`}
                                    title={st.isActive ? 'Deactivate' : 'Activate'}
                                  >
                                    <FiPower className="w-4 h-4" />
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

                {/* Mobile Cards */}
                <div className="grid grid-cols-1 gap-3 md:hidden">
                  {students.map((st) => (
                    <div key={st._id} className="card p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-base">{st.name}</h3>
                          <p className="text-xs text-gray-400">{st.enrollmentNumber || st.email}</p>
                        </div>
                        <span className={st.isActive ? 'badge-approved' : 'badge-rejected'}>
                          {st.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500">
                        Class: {st.academicClassRef ? `${st.academicClassRef.name} ${st.academicClassRef.section || ''}` : `${st.className || '—'} ${st.section || ''}`} · Group: {st.group?.groupName || 'None'}
                      </p>
                      <div className="flex gap-2 pt-1">
                        <button onClick={() => openStudentDetails(st._id)} className="btn-secondary flex-1 text-xs py-2">
                          Details
                        </button>
                        {!isArchived && (
                          <>
                            <button onClick={() => openEditStudent(st)} className="btn-primary flex-1 text-xs py-2">
                              Edit
                            </button>
                            <button onClick={() => handleToggleStudentStatus(st)} className="btn-secondary px-3 py-2 text-xs">
                              {st.isActive ? 'Disable' : 'Enable'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit Class Modal */}
      <Modal
        isOpen={classModal}
        onClose={() => setClassModal(false)}
        title={editingClass ? `Edit Class: ${editingClass.name}` : 'Create Class'}
      >
        <form onSubmit={handleSaveClass} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Class Name</label>
            <input
              value={classForm.name}
              onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
              placeholder="e.g. CSE Final Year"
              className="input-field"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Department</label>
              <input value={classForm.department} onChange={(e) => setClassForm({ ...classForm, department: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Year</label>
              <input value={classForm.year} onChange={(e) => setClassForm({ ...classForm, year: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Section</label>
              <input value={classForm.section} onChange={(e) => setClassForm({ ...classForm, section: e.target.value })} className="input-field" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setClassModal(false)} className="btn-secondary text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary text-sm">
              {submitting ? 'Saving...' : 'Save Class'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Register / Edit Student Modal */}
      <Modal
        isOpen={studentModal}
        onClose={() => setStudentModal(false)}
        title={editingStudent ? `Edit Student: ${editingStudent.name}` : 'Register Student'}
      >
        <form onSubmit={handleSaveStudent} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Full Name</label>
              <input value={studentForm.name} onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })} className="input-field" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Email</label>
              <input type="email" value={studentForm.email} onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })} className="input-field" required />
            </div>
          </div>

          {!editingStudent && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1">Password</label>
                <input type="password" minLength={6} value={studentForm.password} onChange={(e) => setStudentForm({ ...studentForm, password: e.target.value })} className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Enrollment Number</label>
                <input value={studentForm.enrollmentNumber} onChange={(e) => setStudentForm({ ...studentForm, enrollmentNumber: e.target.value })} className="input-field" required />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Department</label>
              <input value={studentForm.department} onChange={(e) => setStudentForm({ ...studentForm, department: e.target.value })} placeholder="e.g. CSE" className="input-field" required={!studentForm.academicClassId} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Year</label>
              <select value={studentForm.year} onChange={(e) => setStudentForm({ ...studentForm, year: e.target.value })} className="input-field" required={!studentForm.academicClassId}>
                <option value="">Select Year</option>
                <option value="1">1 (First Year)</option>
                <option value="2">2 (Second Year)</option>
                <option value="3">3 (Third Year)</option>
                <option value="4">4 (Fourth Year)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Section</label>
              <input type="number" min="1" step="1" value={studentForm.section} onChange={(e) => setStudentForm({ ...studentForm, section: e.target.value })} placeholder="e.g. 1, 2" className="input-field" required={!studentForm.academicClassId} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Academic Year</label>
              <select value={studentYearId} onChange={(e) => setStudentYearId(e.target.value)} className="input-field">
                <option value="">Unassigned</option>
                {academicYears.map((y) => (
                  <option key={y._id} value={y._id}>{y.name} ({y.status})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Class / Section</label>
              <select
                value={studentForm.academicClassId}
                onChange={(e) => setStudentForm({ ...studentForm, academicClassId: e.target.value })}
                className="input-field"
              >
                <option value="">Unassigned</option>
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}{c.section ? ` (Sec ${c.section})` : ''}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setStudentModal(false)} className="btn-secondary text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary text-sm">
              {submitting ? 'Saving...' : 'Save Student'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Student Details Modal */}
      <Modal
        isOpen={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal?.user?.name || 'Student Details'}
      >
        {detailModal?.user && (
          <div className="space-y-3 text-sm">
            <p><strong>Email:</strong> {detailModal.user.email}</p>
            <p><strong>Enrollment:</strong> {detailModal.user.enrollmentNumber || '—'}</p>
            <p><strong>Academic Year:</strong> {detailModal.user.academicYearRef?.name || 'Unassigned'}</p>
            <p><strong>Class:</strong> {detailModal.user.academicClassRef ? `${detailModal.user.academicClassRef.name} ${detailModal.user.academicClassRef.section || ''}` : `${detailModal.user.className || '—'} ${detailModal.user.section || ''}`}</p>
            <p><strong>Group:</strong> {detailModal.studentGroup?.groupName || 'Not in a group'}</p>
            {detailModal.studentGroup && (
              <p><strong>Guide:</strong> {detailModal.studentGroup.guide?.name || 'Unassigned'}</p>
            )}
          </div>
        )}
      </Modal>

      {/* Transfer Student Class Modal */}
      <Modal
        isOpen={Boolean(transferModal)}
        onClose={() => setTransferModal(null)}
        title={`Transfer ${transferModal?.name || 'Student'} to Another Class`}
      >
        <form onSubmit={handleTransferStudent} className="space-y-4">
          <p className="text-xs text-gray-500">
            Select an active destination class. Students currently in a group in another class must leave or disband their group first.
          </p>
          <div>
            <label className="block text-sm font-medium mb-1">Destination Class</label>
            <select
              value={transferTargetClassId}
              onChange={(e) => setTransferTargetClassId(e.target.value)}
              className="input-field"
              required
            >
              <option value="">Select Class...</option>
              {classes.filter((c) => c.isActive).map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}{c.section ? ` (Sec ${c.section})` : ''} — {c.department} {c.year}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTransferModal(null)} className="btn-secondary text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary text-sm">
              {submitting ? 'Transferring...' : 'Transfer Student'}
            </button>
          </div>
        </form>
      </Modal>
    </PageLayout>
  )
}
