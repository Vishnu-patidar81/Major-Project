import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import Modal from '../../components/shared/Modal'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAcademicYear } from '../../context/AcademicYearContext'
import {
  FiPlus, FiSearch, FiEdit2, FiEye, FiPower, FiArrowLeft, FiUserCheck,
  FiUploadCloud, FiDownload
} from 'react-icons/fi'

const DOMAINS = [
  'Web Development', 'Mobile Development', 'Machine Learning',
  'Data Science', 'IoT', 'Cybersecurity', 'Cloud Computing',
  'Blockchain', 'AR/VR', 'Other',
]

const emptyForm = {
  name: '',
  email: '',
  password: '',
  role: 'teacher',
  facultyId: '',
  department: '',
  year: '',
  section: '',
  academicYearId: '',
  phoneNumber: '',
  maxGroupCapacity: '',
  expertiseDomains: [],
  expertiseText: '',
  assignedClasses: [],
}

export default function FacultyManagement() {
  const { selectedYearId, selectedYear, academicYears } = useAcademicYear()
  const [faculty, setFaculty] = useState([])
  const [classes, setClasses] = useState([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const [formModal, setFormModal] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [submitting, setSubmitting] = useState(false)

  const [importModal, setImportModal] = useState(false)
  const [importYearId, setImportYearId] = useState('')
  const [importFile, setImportFile] = useState(null)
  const [importPreview, setImportPreview] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [confirmLoading, setConfirmLoading] = useState(false)
  const [importResult, setImportResult] = useState(null)

  const [detailModal, setDetailModal] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const fetchFaculty = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ groupType: 'faculty' })
      if (selectedYearId) params.set('academicYearId', selectedYearId)
      if (roleFilter !== 'all') params.set('role', roleFilter)
      if (statusFilter !== 'all') params.set('isActive', statusFilter)
      if (search.trim()) params.set('search', search.trim())

      const [uRes, cRes] = await Promise.allSettled([
        api.get(`/admin/users?${params.toString()}`),
        selectedYearId ? api.get(`/admin/academic-years/${selectedYearId}/classes`) : Promise.resolve({ data: { classes: [] } }),
      ])

      if (uRes.status === 'fulfilled') setFaculty(uRes.value.data.users || [])
      if (cRes.status === 'fulfilled') setClasses(cRes.value.data.classes || [])
    } catch {
      toast.error('Failed to load faculty list')
    } finally {
      setLoading(false)
    }
  }, [selectedYearId, roleFilter, statusFilter, search])

  useEffect(() => {
    fetchFaculty()
  }, [fetchFaculty])

  const openRegister = () => {
    setEditingUser(null)
    setForm(emptyForm)
    setFormModal(true)
  }

  const openEdit = (u) => {
    setEditingUser(u)
    const existingClassIds = Array.from(
      new Set([
        ...(u.assignedClasses || []).map((c) => (typeof c === 'object' ? c._id : c)),
        ...(u.academicClassRef ? [typeof u.academicClassRef === 'object' ? u.academicClassRef._id : u.academicClassRef] : []),
      ].filter(Boolean))
    )
    setForm({
      name: u.name || '',
      email: u.email || '',
      password: '',
      role: u.role || 'teacher',
      facultyId: u.facultyId || '',
      department: u.department || '',
      year: u.year || '',
      section: u.section || '',
      academicYearId: u.academicYearRef?._id || u.academicYearRef || selectedYearId || '',
      phoneNumber: u.phoneNumber || '',
      maxGroupCapacity: u.maxGroupCapacity != null ? String(u.maxGroupCapacity) : '',
      expertiseDomains: u.expertiseDomains || [],
      expertiseText: '',
      assignedClasses: existingClassIds,
    })
    setFormModal(true)
  }

  const toggleClass = (classId) => {
    setForm((prev) => ({
      ...prev,
      assignedClasses: prev.assignedClasses.includes(classId)
        ? prev.assignedClasses.filter((id) => id !== classId)
        : [...prev.assignedClasses, classId],
    }))
  }

  const toggleDomain = (d) => {
    setForm((prev) => ({
      ...prev,
      expertiseDomains: prev.expertiseDomains.includes(d)
        ? prev.expertiseDomains.filter((x) => x !== d)
        : [...prev.expertiseDomains, d],
    }))
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      if (editingUser) {
        await api.put(`/admin/users/${editingUser._id}`, {
          name: form.name,
          email: form.email,
          department: form.department,
          phoneNumber: form.phoneNumber,
          maxGroupCapacity: form.maxGroupCapacity === '' ? null : Number(form.maxGroupCapacity),
          expertiseDomains: form.expertiseDomains,
          academicYearId: selectedYearId || undefined,
          assignedClasses: form.role === 'teacher' ? form.assignedClasses : [],
        })
        toast.success('Faculty updated')
      } else {
        const { password: _unused, expertiseText, ...createPayload } = form
        const { data } = await api.post('/admin/users', {
          ...createPayload,
          expertise: expertiseText,
          maxGroupCapacity: form.maxGroupCapacity === '' ? null : Number(form.maxGroupCapacity),
          academicYearId: form.academicYearId || selectedYearId || undefined,
          assignedClasses: form.role === 'teacher' ? form.assignedClasses : [],
        })
        toast.success(data.classCreated ? 'Faculty registered and Academic Class auto-created' : 'Faculty registered')
      }
      setFormModal(false)
      fetchFaculty()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save faculty')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleStatus = async (u) => {
    const action = u.isActive ? 'deactivate' : 'activate'
    if (!window.confirm(`Are you sure you want to ${action} ${u.name}?`)) return
    try {
      await api.put(`/admin/users/${u._id}/status`, { isActive: !u.isActive })
      toast.success(`Account ${action}d`)
      fetchFaculty()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status')
    }
  }

  const openImportModal = () => {
    setImportYearId(selectedYearId || '')
    setImportFile(null)
    setImportPreview(null)
    setImportResult(null)
    setImportModal(true)
  }

  const downloadTemplate = async (format) => {
    try {
      const { data } = await api.get(`/admin/teachers/template?format=${format}`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([data]))
      const a = document.createElement('a')
      a.href = url
      a.download = `CollabX_Teacher_Import_Template.${format}`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Failed to download template')
    }
  }

  const handlePreviewImport = async (e) => {
    e.preventDefault()
    if (!importFile) return toast.error('Please select an Excel or CSV file')
    setPreviewLoading(true)
    setImportResult(null)
    try {
      const fd = new FormData()
      fd.append('file', importFile)
      if (importYearId) fd.append('academicYearId', importYearId)
      const { data } = await api.post('/admin/teachers/import/preview', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setImportPreview(data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Preview failed')
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleConfirmImport = async () => {
    if (!importPreview?.validRows?.length) return
    setConfirmLoading(true)
    try {
      const { data } = await api.post('/admin/teachers/import/confirm', {
        academicYearId: importPreview.academicYear?._id || importYearId || undefined,
        rows: importPreview.validRows,
      })
      setImportResult(data)
      toast.success(data.message || 'Teachers imported')
      fetchFaculty()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Import failed')
    } finally {
      setConfirmLoading(false)
    }
  }

  const openDetails = async (userId) => {
    setDetailModal({ user: { name: 'Loading...' } })
    setDetailLoading(true)
    try {
      const { data } = await api.get(`/admin/users/${userId}/details`)
      setDetailModal(data)
    } catch {
      toast.error('Failed to load faculty details')
      setDetailModal(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const isArchived = selectedYear?.status === 'Archived'

  return (
    <PageLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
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
              <h1>Faculty Management</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {selectedYear ? `Academic Year: ${selectedYear.name} (${selectedYear.status})` : 'All Academic Years'}
              </p>
            </div>
          </div>

          {!isArchived && (
            <div className="flex flex-wrap gap-2 self-start sm:self-auto">
              <button onClick={openImportModal} className="btn-secondary flex items-center gap-2 text-sm">
                <FiUploadCloud className="w-4 h-4" /> Import Teachers
              </button>
              <button onClick={() => { setEditingUser(null); setForm({ ...emptyForm, academicYearId: selectedYearId || '' }); setFormModal(true); }} className="btn-primary flex items-center gap-2 text-sm">
                <FiPlus className="w-4 h-4" /> Register Faculty
              </button>
            </div>
          )}
        </div>

        {/* Search & Filters */}
        <div className="card p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, faculty ID, or department..."
              className="input-field pl-10"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="input-field w-auto text-sm"
              aria-label="Filter by Role"
            >
              <option value="all">All Roles</option>
              <option value="teacher">Teachers</option>
              <option value="guide">Guides</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field w-auto text-sm"
              aria-label="Filter by Status"
            >
              <option value="all">All Status</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div>
        </div>

        {/* Faculty List */}
        {loading ? (
          <div className="card animate-pulse h-64" />
        ) : faculty.length === 0 ? (
          <div className="card text-center py-12">
            <FiUserCheck className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <p className="text-gray-500 dark:text-gray-400 text-sm">No faculty members found for the selected filters.</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="card overflow-x-auto hidden md:block p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400 uppercase">
                    <th className="p-4">Faculty</th>
                    <th className="p-4">Dept / Class</th>
                    <th className="p-4">Expertise</th>
                    <th className="p-4">Workload / Capacity</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                  {faculty.map((u) => (
                    <tr key={u._id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                      <td className="p-4">
                        <button onClick={() => openDetails(u._id)} className="font-semibold text-left hover:text-primary-600">
                          {u.name}
                        </button>
                        <p className="text-xs text-gray-400">{u.email} · {u.facultyId || 'N/A'}</p>
                        <span className="text-[11px] uppercase font-medium text-indigo-600 dark:text-indigo-400">{u.role}</span>
                      </td>
                      <td className="p-4 text-xs text-gray-600 dark:text-gray-300">
                        <p>{u.department || '—'}</p>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {u.assignedClasses?.length > 0 ? (
                            u.assignedClasses.map((c) => (
                              <span key={c._id} className="bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded text-[11px]">
                                {c.name}{c.section ? ` (${c.section})` : ''}
                              </span>
                            ))
                          ) : u.academicClassRef ? (
                            <span className="bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded text-[11px]">
                              {u.academicClassRef.name}{u.academicClassRef.section ? ` (${u.academicClassRef.section})` : ''}
                            </span>
                          ) : u.className ? (
                            <span className="text-gray-400">
                              {u.className}{u.section ? ` (${u.section})` : ''}
                            </span>
                          ) : (
                            <span className="text-gray-400">No class assigned</span>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex flex-wrap gap-1 max-w-[200px]">
                          {(u.expertiseDomains || []).length === 0 ? (
                            <span className="text-xs text-gray-400">—</span>
                          ) : (
                            u.expertiseDomains.slice(0, 3).map((d) => (
                              <span key={d} className="text-[11px] bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded">
                                {d}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-xs">
                        <p className="font-semibold">
                          {u.currentWorkload ?? 0} / {u.maxGroupCapacity != null ? u.maxGroupCapacity : 'Unlimited'}
                        </p>
                        <p className="text-gray-400">
                          Remaining: {u.remainingCapacity != null ? u.remainingCapacity : 'Unlimited'}
                        </p>
                      </td>
                      <td className="p-4">
                        <span className={u.isActive ? 'badge-approved' : 'badge-rejected'}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button onClick={() => openDetails(u._id)} className="btn-secondary p-1.5" title="View Details">
                            <FiEye className="w-4 h-4" />
                          </button>
                          {!isArchived && (
                            <>
                              <button onClick={() => openEdit(u)} className="btn-secondary p-1.5" title="Edit Faculty">
                                <FiEdit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleToggleStatus(u)}
                                className={`p-1.5 rounded-lg border ${u.isActive ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-green-200 text-green-600 hover:bg-green-50'}`}
                                title={u.isActive ? 'Deactivate' : 'Activate'}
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
              {faculty.map((u) => (
                <div key={u._id} className="card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-base">{u.name}</h3>
                      <p className="text-xs text-gray-400">{u.email}</p>
                      <p className="text-xs text-gray-500 mt-0.5 capitalize">{u.role} · {u.department || 'No Dept'}</p>
                    </div>
                    <span className={u.isActive ? 'badge-approved' : 'badge-rejected'}>
                      {u.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs bg-gray-50 dark:bg-gray-800/60 p-2.5 rounded-lg">
                    <div>
                      <p className="text-gray-400">Workload</p>
                      <p className="font-bold">{u.currentWorkload ?? 0}</p>
                    </div>
                    <div>
                      <p className="text-gray-400">Max Cap</p>
                      <p className="font-bold">{u.maxGroupCapacity != null ? u.maxGroupCapacity : 'Unset'}</p>
                    </div>
                    <div>
                      <p className="text-gray-400">Remaining</p>
                      <p className="font-bold">{u.remainingCapacity != null ? u.remainingCapacity : '∞'}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button onClick={() => openDetails(u._id)} className="btn-secondary flex-1 text-xs py-2 flex items-center justify-center gap-1">
                      <FiEye className="w-3.5 h-3.5" /> Details
                    </button>
                    {!isArchived && (
                      <>
                        <button onClick={() => openEdit(u)} className="btn-primary flex-1 text-xs py-2 flex items-center justify-center gap-1">
                          <FiEdit2 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button onClick={() => handleToggleStatus(u)} className="btn-secondary px-3 py-2 text-xs">
                          {u.isActive ? 'Disable' : 'Enable'}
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

      {/* Register / Edit Faculty Modal */}
      <Modal
        isOpen={formModal}
        onClose={() => setFormModal(false)}
        title={editingUser ? `Edit Faculty: ${editingUser.name}` : 'Register Faculty'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Full Name</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="input-field"
                required
              />
            </div>
          </div>

          {!editingUser && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Role</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="input-field"
                  >
                    <option value="teacher">Teacher</option>
                    <option value="guide">Guide</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Faculty ID</label>
                  <input
                    value={form.facultyId}
                    onChange={(e) => setForm({ ...form, facultyId: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/60 p-2.5 rounded-lg">
                Faculty will sign in with the institution temporary password and set a personal password on first login.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Department {!editingUser ? '*' : ''}</label>
              <input
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="e.g. CSE"
                className="input-field"
                required={!editingUser}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Max Group Capacity</label>
              <input
                type="number"
                min={1}
                value={form.maxGroupCapacity}
                onChange={(e) => setForm({ ...form, maxGroupCapacity: e.target.value })}
                placeholder="Leave blank for unlimited"
                className="input-field"
              />
            </div>
          </div>

          {!editingUser && form.role === 'teacher' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1">Academic Year *</label>
                <select
                  value={form.academicYearId}
                  onChange={(e) => setForm({ ...form, academicYearId: e.target.value })}
                  className="input-field"
                >
                  <option value="">Auto (single active year)</option>
                  {(academicYears || []).filter((y) => y.status !== 'Archived').map((y) => (
                    <option key={y._id} value={y._id}>{y.name} ({y.status})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Year (1–4) *</label>
                <select
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: e.target.value })}
                  className="input-field"
                  required
                >
                  <option value="">Select Year</option>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Section *</label>
                <input
                  type="number"
                  min={1}
                  value={form.section}
                  onChange={(e) => setForm({ ...form, section: e.target.value })}
                  placeholder="e.g. 1"
                  className="input-field"
                  required
                />
              </div>
            </div>
          )}

          {form.role === 'teacher' && (
            <div>
              <label className="block text-sm font-medium mb-2">Assigned Classes ({form.assignedClasses.length} selected)</label>
              {classes.length === 0 ? (
                <p className="text-xs text-gray-400">No classes created in the selected academic year yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {classes.map((c) => {
                    const selected = form.assignedClasses.includes(c._id)
                    return (
                      <button
                        type="button"
                        key={c._id}
                        onClick={() => toggleClass(c._id)}
                        className={`text-xs px-2.5 py-1.5 rounded-lg border transition-colors ${
                          selected
                            ? 'bg-primary-600 text-white border-primary-600'
                            : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                        }`}
                      >
                        {c.name}{c.section ? ` (Sec ${c.section})` : ''}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-2">Expertise & Technical Domains</label>
            {!editingUser && (
              <input
                value={form.expertiseText}
                onChange={(e) => setForm({ ...form, expertiseText: e.target.value })}
                placeholder="Optional comma-separated expertise (e.g. Java, DSA, Python)"
                className="input-field text-sm mb-2"
              />
            )}
            <div className="flex flex-wrap gap-2">
              {DOMAINS.map((d) => {
                const selected = form.expertiseDomains.includes(d)
                return (
                  <button
                    type="button"
                    key={d}
                    onClick={() => toggleDomain(d)}
                    className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                      selected
                        ? 'bg-primary-600 text-white border-primary-600'
                        : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                    }`}
                  >
                    {d}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormModal(false)} className="btn-secondary text-sm">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary text-sm">
              {submitting ? 'Saving...' : editingUser ? 'Save Changes' : 'Register Faculty'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Teacher Import Modal */}
      <Modal isOpen={importModal} onClose={() => setImportModal(false)} title="Bulk Import Teachers (Excel / CSV)" size="lg">
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 dark:bg-gray-800/60 p-3 rounded-lg">
            <span className="text-xs text-gray-600 dark:text-gray-300">
              Required columns: Faculty ID, Name, Email, Department, Year, Section. Optional: Expertise.
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={() => downloadTemplate('xlsx')} className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1">
                <FiDownload className="w-3.5 h-3.5" /> .xlsx Template
              </button>
              <button type="button" onClick={() => downloadTemplate('csv')} className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1">
                <FiDownload className="w-3.5 h-3.5" /> .csv Template
              </button>
            </div>
          </div>

          <form onSubmit={handlePreviewImport} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium mb-1">Academic Year *</label>
              <select value={importYearId} onChange={(e) => setImportYearId(e.target.value)} className="input-field text-xs">
                <option value="">Auto (single active year)</option>
                {(academicYears || []).filter((y) => y.status !== 'Archived').map((y) => (
                  <option key={y._id} value={y._id}>{y.name} ({y.status})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Upload File (.xlsx, .xls, .csv) *</label>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="input-field text-xs"
                required
              />
            </div>
            <button type="submit" disabled={previewLoading} className="btn-primary text-xs py-2.5">
              {previewLoading ? 'Validating...' : 'Preview Import'}
            </button>
          </form>

          {importPreview && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Total: <strong>{importPreview.summary?.totalRows || 0}</strong></div>
                <div className="p-2 rounded bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300">Valid: <strong>{importPreview.summary?.validCount || 0}</strong></div>
                <div className="p-2 rounded bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-300">Duplicates: <strong>{importPreview.summary?.duplicateCount || 0}</strong></div>
                <div className="p-2 rounded bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300">Invalid: <strong>{importPreview.summary?.invalidCount || 0}</strong></div>
              </div>

              <div className="max-h-60 overflow-auto border border-gray-100 dark:border-gray-800 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 dark:bg-gray-800 text-left">
                    <tr>
                      <th className="p-2">Faculty ID</th>
                      <th className="p-2">Name</th>
                      <th className="p-2">Email</th>
                      <th className="p-2">Class</th>
                      <th className="p-2">Class Action</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {(importPreview.validRows || []).map((r, i) => (
                      <tr key={`v-${i}`}>
                        <td className="p-2 font-medium">{r.facultyId}</td>
                        <td className="p-2">{r.name}</td>
                        <td className="p-2">{r.email}</td>
                        <td className="p-2">{r.department} Yr {r.year} Sec {r.section}</td>
                        <td className="p-2">{r.classStatus}</td>
                        <td className="p-2 text-green-600 font-medium">Valid</td>
                      </tr>
                    ))}
                    {(importPreview.duplicateRows || []).map((r, i) => (
                      <tr key={`d-${i}`} className="bg-yellow-50/40 dark:bg-yellow-900/10">
                        <td className="p-2">{r.facultyId}</td>
                        <td className="p-2">{r.name}</td>
                        <td className="p-2">{r.email}</td>
                        <td className="p-2">{r.department} Yr {r.year} Sec {r.section}</td>
                        <td className="p-2">—</td>
                        <td className="p-2 text-yellow-700">{r.reason}</td>
                      </tr>
                    ))}
                    {(importPreview.invalidRows || []).map((r, i) => (
                      <tr key={`i-${i}`} className="bg-red-50/40 dark:bg-red-900/10">
                        <td className="p-2">{r.facultyId || '—'}</td>
                        <td className="p-2">{r.name || '—'}</td>
                        <td className="p-2">{r.email || '—'}</td>
                        <td className="p-2">{r.department || '—'}</td>
                        <td className="p-2">—</td>
                        <td className="p-2 text-red-600">{r.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {(importPreview.validRows?.length || 0) > 0 && !importResult && (
                <div className="flex justify-end">
                  <button type="button" onClick={handleConfirmImport} disabled={confirmLoading} className="btn-primary text-xs py-2 px-4">
                    {confirmLoading ? 'Importing...' : `Confirm Import (${importPreview.validRows.length})`}
                  </button>
                </div>
              )}
            </div>
          )}

          {importResult && (
            <div className="p-3 rounded-lg bg-green-50 dark:bg-green-900/20 text-xs text-green-800 dark:text-green-200 space-y-1">
              <p className="font-semibold">{importResult.message}</p>
              <p>
                Imported: {importResult.summary?.importedCount || 0} | Classes Auto-Created: {importResult.summary?.classesCreatedCount || 0} | Classes Reused: {importResult.summary?.classesReusedCount || 0}
              </p>
            </div>
          )}
        </div>
      </Modal>

      {/* Faculty Details Modal */}
      <Modal
        isOpen={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal?.user?.name || 'Faculty Details'}
        size="lg"
      >
        {detailLoading ? (
          <div className="h-32 animate-pulse bg-gray-100 dark:bg-gray-800 rounded" />
        ) : detailModal?.user ? (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 dark:bg-gray-800/60 p-3 rounded-lg">
              <div>
                <p className="text-xs text-gray-400">Role</p>
                <p className="font-semibold capitalize">{detailModal.user.role}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400">Workload</p>
                <p className="font-semibold">{detailModal.workload?.currentWorkload ?? 0}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400">Max Capacity</p>
                <p className="font-semibold">{detailModal.workload?.maxGroupCapacity ?? 'Unlimited'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400">Remaining</p>
                <p className="font-semibold">{detailModal.workload?.remainingCapacity ?? 'Unlimited'}</p>
              </div>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Assigned Groups & Supervision History ({detailModal.assignedGroups?.length || 0})</h4>
              {!detailModal.assignedGroups?.length ? (
                <p className="text-xs text-gray-400">No groups assigned yet.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {detailModal.assignedGroups.map((g) => (
                    <div key={g._id} className="p-3 rounded-lg border border-gray-100 dark:border-gray-800 flex items-center justify-between">
                      <div>
                        <p className="font-medium">{g.groupName}</p>
                        <p className="text-xs text-gray-400">{g.projectDetails?.title || 'No project title'} · {g.projectDetails?.domain || 'N/A'}</p>
                      </div>
                      <span className="badge-info text-xs">{g.guideStatus?.replace('_', ' ')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </PageLayout>
  )
}
