import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAcademicYear } from '../../context/AcademicYearContext'
import Modal from '../../components/shared/Modal'
import { FiArrowLeft, FiCalendar, FiFileText, FiPlus, FiEdit2 } from 'react-icons/fi'

export default function AdminMeetings() {
  const { selectedYearId, selectedYear } = useAcademicYear()
  const [meetings, setMeetings] = useState([])
  const [groups, setGroups] = useState([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [meetingModal, setMeetingModal] = useState(null)
  const [meetingForm, setMeetingForm] = useState({ groupId: '', topic: '', nextTask: '', completedDate: '', reason: '' })
  const [saving, setSaving] = useState(false)

  const fetchMeetings = useCallback(async () => {
    setLoading(true)
    try {
      const q = selectedYearId ? `?academicYearId=${selectedYearId}` : ''
      const [mRes, gRes] = await Promise.allSettled([
        api.get(`/meetings/all${q}`),
        api.get(`/groups/all${q}`),
      ])
      if (mRes.status === 'fulfilled') setMeetings(mRes.value.data.meetings || [])
      if (gRes.status === 'fulfilled') setGroups(gRes.value.data.groups || [])
    } catch {
      toast.error('Failed to load meetings')
    } finally {
      setLoading(false)
    }
  }, [selectedYearId])

  const openAddMeeting = () => {
    setMeetingModal({ mode: 'add' })
    setMeetingForm({
      groupId: groups[0]?._id || '',
      topic: '',
      nextTask: '',
      completedDate: new Date().toISOString().split('T')[0],
      reason: '',
    })
  }

  const openEditMeeting = (m) => {
    setMeetingModal({ mode: 'edit', meeting: m })
    const d = m.completedDate || m.scheduledDate
    setMeetingForm({
      groupId: m.group?._id || '',
      topic: m.topic || m.agenda || '',
      nextTask: m.nextTask || m.meetingReport?.actionItems || '',
      completedDate: d ? new Date(d).toISOString().split('T')[0] : '',
      reason: '',
    })
  }

  const handleSaveMeeting = async (e) => {
    e.preventDefault()
    if (!meetingForm.topic.trim()) return toast.error('Topic is required')
    setSaving(true)
    try {
      if (meetingModal.mode === 'add') {
        await api.post('/meetings', {
          groupId: meetingForm.groupId,
          topic: meetingForm.topic,
          nextTask: meetingForm.nextTask,
          completedDate: meetingForm.completedDate,
        })
        toast.success('Meeting added to consolidated history')
      } else {
        await api.put(`/meetings/${meetingModal.meeting._id}`, {
          topic: meetingForm.topic,
          nextTask: meetingForm.nextTask,
          completedDate: meetingForm.completedDate,
          reason: meetingForm.reason || 'Admin correction',
        })
        toast.success('Meeting updated with audit trail')
      }
      setMeetingModal(null)
      fetchMeetings()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save meeting')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    fetchMeetings()
  }, [fetchMeetings])

  const downloadPDF = async (meetingId) => {
    try {
      const { data } = await api.get(`/meetings/${meetingId}/pdf`)
      const byteChars = atob(data.pdfBase64)
      const bytes = new Uint8Array(byteChars.length).map((_, i) => byteChars.charCodeAt(i))
      const blob = new Blob([bytes], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = data.filename || 'meeting.pdf'
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Meeting PDF not generated yet')
    }
  }

  const downloadConsolidatedPDF = async (groupId) => {
    if (!groupId) return
    try {
      const { data } = await api.get(`/meetings/group/${groupId}/consolidated-pdf`)
      const byteChars = atob(data.pdfBase64)
      const bytes = new Uint8Array(byteChars.length).map((_, i) => byteChars.charCodeAt(i))
      const blob = new Blob([bytes], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = data.filename || 'consolidated_meetings.pdf'
      a.click()
      URL.revokeObjectURL(url)
      if (data.isStale) toast('Showing last valid consolidated PDF', { icon: '⚠️' })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to download consolidated PDF')
    }
  }

  const filtered = meetings.filter((m) => statusFilter === 'all' || m.status === statusFilter)

  const statusBadge = (s) => ({
    pending: 'badge-pending',
    accepted: 'badge-info',
    completed: 'badge-approved',
    rejected: 'badge-rejected',
    cancelled: 'badge-rejected',
  })[s] || 'badge-info'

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
              <h1>Meetings & Reviews</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {selectedYear ? `Academic Year: ${selectedYear.name}` : 'All Academic Years'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 overflow-x-auto pb-1">
            {groups.length > 0 && (
              <button onClick={openAddMeeting} className="btn-primary text-xs px-3 py-1.5 inline-flex items-center gap-1 whitespace-nowrap">
                <FiPlus className="w-3.5 h-3.5" /> Add Meeting
              </button>
            )}
            {['all', 'pending', 'accepted', 'completed', 'cancelled'].map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium capitalize whitespace-nowrap ${
                  statusFilter === s
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="card animate-pulse h-56" />
        ) : filtered.length === 0 ? (
          <div className="card text-center py-12">
            <FiCalendar className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500">No meetings found for this filter.</p>
          </div>
        ) : (
          <>
            <div className="card overflow-x-auto hidden md:block p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400 uppercase">
                    <th className="p-4">Group</th>
                    <th className="p-4">Guide</th>
                    <th className="p-4">Date & Mode</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Report</th>
                    <th className="p-4 text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                  {filtered.map((m) => (
                    <tr key={m._id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                      <td className="p-4">
                        <p className="font-medium">{m.group?.groupName || '—'}</p>
                        <p className="text-xs text-gray-400">Meeting #{m.meetingNumber}</p>
                      </td>
                      <td className="p-4 text-xs">{m.guide?.name || '—'}</td>
                      <td className="p-4 text-xs">
                        <p>{new Date(m.scheduledDate).toLocaleDateString()} · {m.scheduledTime}</p>
                        <p className="text-gray-400">{m.mode}</p>
                      </td>
                      <td className="p-4">
                        <span className={statusBadge(m.status)}>{m.status}</span>
                      </td>
                      <td className="p-4 text-xs">
                        {m.meetingReport?.isReportFilled ? (
                          <span className="text-green-600 font-medium">{m.verificationStatus || 'Filled'}</span>
                        ) : (
                          <span className="text-gray-400">Pending</span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            onClick={() => openEditMeeting(m)}
                            className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1"
                            title="Edit Meeting Record"
                          >
                            <FiEdit2 className="w-3.5 h-3.5" /> Edit
                          </button>
                          {m.group?._id && (
                            <button
                              onClick={() => downloadConsolidatedPDF(m.group._id)}
                              className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1"
                              title="Download Consolidated Group Meeting Report"
                            >
                              <FiFileText className="w-3.5 h-3.5" /> Consolidated PDF
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-3 md:hidden">
              {filtered.map((m) => (
                <div key={m._id} className="card p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-sm">{m.group?.groupName || '—'} (#{m.meetingNumber})</h3>
                      <p className="text-xs text-gray-400">Guide: {m.guide?.name || '—'}</p>
                    </div>
                    <span className={statusBadge(m.status)}>{m.status}</span>
                  </div>
                  <p className="text-xs text-gray-500">
                    {new Date(m.scheduledDate).toLocaleDateString()} at {m.scheduledTime} ({m.mode})
                  </p>
                  <div className="flex flex-col gap-2">
                    {m.pdfGenerated && (
                      <button
                        onClick={() => downloadPDF(m._id)}
                        className="btn-secondary w-full text-xs py-2 flex items-center justify-center gap-1"
                      >
                        <FiDownload className="w-3.5 h-3.5" /> Download Meeting PDF
                      </button>
                    )}
                    {m.group?._id && (
                      <button
                        onClick={() => downloadConsolidatedPDF(m.group._id)}
                        className="btn-secondary w-full text-xs py-2 flex items-center justify-center gap-1"
                      >
                        <FiFileText className="w-3.5 h-3.5" /> Consolidated Group PDF
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <Modal
        isOpen={!!meetingModal}
        onClose={() => setMeetingModal(null)}
        title={meetingModal?.mode === 'edit' ? `Edit Meeting #${meetingModal.meeting?.meetingNumber}` : 'Add Meeting Entry'}
      >
        {meetingModal && (
          <form onSubmit={handleSaveMeeting} className="space-y-4 text-sm">
            {meetingModal.mode === 'add' && (
              <div>
                <label className="block font-medium mb-1">Group *</label>
                <select
                  value={meetingForm.groupId}
                  onChange={(e) => setMeetingForm({ ...meetingForm, groupId: e.target.value })}
                  className="input-field"
                  required
                >
                  <option value="">Select Group</option>
                  {groups.map((g) => (
                    <option key={g._id} value={g._id}>{g.groupName}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block font-medium mb-1">Topic *</label>
              <input
                value={meetingForm.topic}
                onChange={(e) => setMeetingForm({ ...meetingForm, topic: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Next Task</label>
              <input
                value={meetingForm.nextTask}
                onChange={(e) => setMeetingForm({ ...meetingForm, nextTask: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Completed Date *</label>
              <input
                type="date"
                value={meetingForm.completedDate}
                onChange={(e) => setMeetingForm({ ...meetingForm, completedDate: e.target.value })}
                className="input-field"
                required
              />
            </div>
            {meetingModal.mode === 'edit' && (
              <div>
                <label className="block font-medium mb-1">Edit Reason</label>
                <input
                  value={meetingForm.reason}
                  onChange={(e) => setMeetingForm({ ...meetingForm, reason: e.target.value })}
                  placeholder="Recorded in audit history"
                  className="input-field"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMeetingModal(null)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? 'Saving...' : 'Save & Update Consolidated PDF'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </PageLayout>
  )
}
