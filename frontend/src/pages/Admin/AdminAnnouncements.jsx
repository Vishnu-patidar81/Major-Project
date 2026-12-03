import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import Modal from '../../components/shared/Modal'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAcademicYear } from '../../context/AcademicYearContext'
import { FiArrowLeft, FiPlus, FiTrash2, FiBell, FiSearch, FiEye, FiPaperclip } from 'react-icons/fi'

const TOPICS = [
  'Submission Deadline',
  'Presentation',
  'Meeting',
  'Evaluation',
  'General Notice',
  'Custom',
]

export default function AdminAnnouncements() {
  const { selectedYearId, selectedYear } = useAcademicYear()
  const [announcements, setAnnouncements] = useState([])
  const [classes, setClasses] = useState([])
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)

  // History filters
  const [search, setSearch] = useState('')
  const [targetFilter, setTargetFilter] = useState('')
  const [topicFilter, setTopicFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  // Create modal
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    title: '',
    topic: 'General Notice',
    customTopic: '',
    targetType: 'year',
    targetClassRef: '',
    targetGroups: [],
    message: '',
    publishDate: '',
    expiryDate: '',
  })
  const [attachments, setAttachments] = useState([])
  const [submitting, setSubmitting] = useState(false)

  // Detail modal
  const [detailModal, setDetailModal] = useState(null)

  const fetchAnnouncements = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (selectedYearId) params.set('academicYearId', selectedYearId)
      if (search.trim()) params.set('search', search.trim())
      if (targetFilter) params.set('targetType', targetFilter)
      if (topicFilter) params.set('topic', topicFilter)
      if (statusFilter) params.set('status', statusFilter)

      const { data } = await api.get(`/announcements?${params.toString()}`)
      setAnnouncements(data.announcements || [])
    } catch {
      toast.error('Failed to load announcements')
    } finally {
      setLoading(false)
    }
  }, [selectedYearId, search, targetFilter, topicFilter, statusFilter])

  const fetchTargets = useCallback(async () => {
    if (!selectedYearId) return
    const [cRes, gRes] = await Promise.allSettled([
      api.get(`/admin/academic-years/${selectedYearId}/classes`),
      api.get(`/groups/all?academicYearId=${selectedYearId}`),
    ])
    if (cRes.status === 'fulfilled') setClasses(cRes.value.data.classes || [])
    if (gRes.status === 'fulfilled') setGroups(gRes.value.data.groups || [])
  }, [selectedYearId])

  useEffect(() => {
    fetchAnnouncements()
  }, [fetchAnnouncements])

  useEffect(() => {
    fetchTargets()
  }, [fetchTargets])

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 3 * 1024 * 1024) {
      return toast.error('Attachment must be under 3 MB')
    }
    const reader = new FileReader()
    reader.onload = () => {
      setAttachments([{ name: file.name, mimeType: file.type, data: reader.result }])
    }
    reader.readAsDataURL(file)
  }

  const toggleGroup = (gid) => {
    setForm((prev) => ({
      ...prev,
      targetGroups: prev.targetGroups.includes(gid)
        ? prev.targetGroups.filter((id) => id !== gid)
        : [...prev.targetGroups, gid],
    }))
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!selectedYearId) return toast.error('Select an academic year first')

    const resolvedTopic = form.topic === 'Custom' ? form.customTopic.trim() : form.topic
    if (!resolvedTopic) return toast.error('Please enter a custom topic')

    if (form.targetType === 'class' && !form.targetClassRef) {
      return toast.error('Please select a target class')
    }
    if (form.targetType === 'groups' && form.targetGroups.length === 0) {
      return toast.error('Please select at least one target group')
    }

    setSubmitting(true)
    try {
      const payload = {
        title: form.title,
        topic: resolvedTopic,
        message: form.message,
        targetType: form.targetType,
        targetAcademicYear: selectedYearId,
        targetClassRef: form.targetType === 'class' ? form.targetClassRef : undefined,
        targetGroups: form.targetType === 'groups' ? form.targetGroups : undefined,
        publishDate: form.publishDate || undefined,
        expiryDate: form.expiryDate || undefined,
        attachments,
      }
      const { data } = await api.post('/announcements', payload)
      toast.success(data.message || 'Announcement created')
      setModalOpen(false)
      setForm({
        title: '', topic: 'General Notice', customTopic: '', targetType: 'year',
        targetClassRef: '', targetGroups: [], message: '', publishDate: '', expiryDate: '',
      })
      setAttachments([])
      fetchAnnouncements()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to post announcement')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this announcement?')) return
    try {
      await api.delete(`/announcements/${id}`)
      toast.success('Announcement deleted')
      fetchAnnouncements()
    } catch {
      toast.error('Failed to delete announcement')
    }
  }

  const targetSummary = (a) => {
    if (a.targetType === 'year') return `Year: ${a.targetAcademicYear?.name || selectedYear?.name || 'All'}`
    if (a.targetType === 'class') return `Class: ${a.targetClassRef?.name || a.targetClass || '—'}${a.targetClassRef?.section || a.targetSection ? ` (${a.targetClassRef?.section || a.targetSection})` : ''}`
    if (a.targetType === 'groups') return `Groups: ${(a.targetGroups || []).map((g) => g.groupName).join(', ') || '—'}`
    return a.targetType
  }

  const statusBadge = (s) => ({
    published: 'badge-approved',
    scheduled: 'badge-pending',
    expired: 'badge-rejected',
  })[s] || 'badge-info'

  const isArchived = selectedYear?.status === 'Archived'

  return (
    <PageLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to={selectedYearId ? `/admin/academic-years/${selectedYearId}` : '/admin/academic-years'}
              className="btn-secondary p-2"
            >
              <FiArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1>Announcements</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {selectedYear ? `Academic Year: ${selectedYear.name}` : 'Select an Academic Year'}
              </p>
            </div>
          </div>

          {!isArchived && selectedYearId && (
            <button onClick={() => setModalOpen(true)} className="btn-primary flex items-center gap-2 self-start sm:self-auto text-sm">
              <FiPlus className="w-4 h-4" /> Create Announcement
            </button>
          )}
        </div>

        {/* Search & Filters */}
        <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, topic, message..."
              className="input-field pl-10 text-xs"
            />
          </div>
          <select value={targetFilter} onChange={(e) => setTargetFilter(e.target.value)} className="input-field text-xs" aria-label="Filter by Target">
            <option value="">All Targets</option>
            <option value="year">Academic Year</option>
            <option value="class">Specific Class</option>
            <option value="groups">Specific Group</option>
          </select>
          <select value={topicFilter} onChange={(e) => setTopicFilter(e.target.value)} className="input-field text-xs" aria-label="Filter by Topic">
            <option value="">All Topics</option>
            {TOPICS.filter((t) => t !== 'Custom').map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field text-xs" aria-label="Filter by Status">
            <option value="">All Statuses</option>
            <option value="published">Published</option>
            <option value="scheduled">Scheduled</option>
            <option value="expired">Expired</option>
          </select>
        </div>

        {/* History Table / Cards */}
        {loading ? (
          <div className="card animate-pulse h-48" />
        ) : announcements.length === 0 ? (
          <div className="card text-center py-12">
            <FiBell className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500">No announcements found.</p>
          </div>
        ) : (
          <>
            <div className="card overflow-x-auto hidden md:block p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400 uppercase">
                    <th className="p-4">Title</th>
                    <th className="p-4">Topic</th>
                    <th className="p-4">Target Audience</th>
                    <th className="p-4">Publish Date</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                  {announcements.map((a) => (
                    <tr key={a._id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                      <td className="p-4 font-medium">{a.title}</td>
                      <td className="p-4 text-xs"><span className="badge-info">{a.topic || 'General Notice'}</span></td>
                      <td className="p-4 text-xs text-gray-600 dark:text-gray-300">{targetSummary(a)}</td>
                      <td className="p-4 text-xs text-gray-500">{new Date(a.publishDate || a.createdAt).toLocaleDateString()}</td>
                      <td className="p-4"><span className={statusBadge(a.effectiveStatus)}>{a.effectiveStatus || 'published'}</span></td>
                      <td className="p-4 text-right space-x-1.5">
                        <button onClick={() => setDetailModal(a)} className="btn-secondary p-1.5" title="View Details">
                          <FiEye className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDelete(a._id)} className="btn-secondary p-1.5 text-red-500" title="Delete">
                          <FiTrash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-3 md:hidden">
              {announcements.map((a) => (
                <div key={a._id} className="card p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-base">{a.title}</h3>
                      <p className="text-xs text-gray-400">{a.topic || 'General Notice'} · {targetSummary(a)}</p>
                    </div>
                    <span className={statusBadge(a.effectiveStatus)}>{a.effectiveStatus || 'published'}</span>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button onClick={() => setDetailModal(a)} className="btn-secondary flex-1 text-xs py-2">View</button>
                    <button onClick={() => handleDelete(a._id)} className="btn-secondary px-3 text-xs py-2 text-red-500">Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Create Modal */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Scoped Announcement" size="lg">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Title</label>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="input-field" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Topic / Category</label>
              <select value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} className="input-field">
                {TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          {form.topic === 'Custom' && (
            <div>
              <label className="block text-sm font-medium mb-1">Custom Topic</label>
              <input value={form.customTopic} onChange={(e) => setForm({ ...form, customTopic: e.target.value })} className="input-field" required />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1">Target Audience</label>
            <select
              value={form.targetType}
              onChange={(e) => setForm({ ...form, targetType: e.target.value, targetClassRef: '', targetGroups: [] })}
              className="input-field"
            >
              <option value="year">Entire Academic Year ({selectedYear?.name})</option>
              <option value="class">Specific Academic Class</option>
              <option value="groups">Specific Group(s)</option>
            </select>
          </div>

          {form.targetType === 'class' && (
            <div>
              <label className="block text-sm font-medium mb-1">Select Class</label>
              <select value={form.targetClassRef} onChange={(e) => setForm({ ...form, targetClassRef: e.target.value })} className="input-field" required>
                <option value="">-- Select Class --</option>
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}{c.section ? ` (Sec ${c.section})` : ''}</option>
                ))}
              </select>
            </div>
          )}

          {form.targetType === 'groups' && (
            <div>
              <label className="block text-sm font-medium mb-1">Select Groups ({form.targetGroups.length} selected)</label>
              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-2 border border-gray-200 dark:border-gray-700 rounded-lg">
                {groups.length === 0 ? (
                  <p className="text-xs text-gray-400">No groups in this academic year.</p>
                ) : (
                  groups.map((g) => (
                    <button
                      type="button"
                      key={g._id}
                      onClick={() => toggleGroup(g._id)}
                      className={`text-xs px-2.5 py-1 rounded-lg border ${
                        form.targetGroups.includes(g._id)
                          ? 'bg-primary-600 text-white border-primary-600'
                          : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                      }`}
                    >
                      {g.groupName}
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1">Message</label>
            <textarea rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="input-field" required />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Publish Date (Optional)</label>
              <input type="datetime-local" value={form.publishDate} onChange={(e) => setForm({ ...form, publishDate: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Expiry Date (Optional)</label>
              <input type="datetime-local" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className="input-field" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Attachment (Optional, max 3MB)</label>
            <input type="file" onChange={handleFileChange} className="input-field text-xs" />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary text-sm">
              {submitting ? 'Publishing...' : 'Publish Announcement'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal isOpen={!!detailModal} onClose={() => setDetailModal(null)} title={detailModal?.title || 'Announcement'}>
        {detailModal && (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="badge-info">{detailModal.topic}</span>
              <span className={statusBadge(detailModal.effectiveStatus)}>{detailModal.effectiveStatus}</span>
              <span className="text-gray-500">{targetSummary(detailModal)}</span>
            </div>
            <p className="whitespace-pre-line bg-gray-50 dark:bg-gray-800/60 p-3 rounded-lg">{detailModal.message}</p>
            {detailModal.attachments?.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-gray-400">Attachments</p>
                {detailModal.attachments.map((att, i) => (
                  <a key={i} href={att.filePath} target="_blank" rel="noreferrer" className="text-xs text-primary-600 hover:underline inline-flex items-center gap-1">
                    <FiPaperclip /> {att.originalName || att.fileName}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </PageLayout>
  )
}
