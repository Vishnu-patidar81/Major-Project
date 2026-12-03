import { useState, useEffect } from 'react'
import PageLayout from '../../components/common/PageLayout'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAuth } from '../../context/AuthContext'
import { FiPlus, FiCalendar, FiDownload, FiFileText } from 'react-icons/fi'
import Modal from '../../components/shared/Modal'

export default function BookMeeting() {
  const { user } = useAuth()
  const [meetings, setMeetings] = useState([])
  const [group, setGroup] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [form, setForm] = useState({
    topic: '',
    nextTask: '',
    completedDate: new Date().toISOString().split('T')[0],
  })

  const fetchData = async () => {
    try {
      const [gRes, mRes] = await Promise.allSettled([
        api.get('/groups/my-group'),
        api.get('/meetings/my-meetings'),
      ])
      if (gRes.status === 'fulfilled') setGroup(gRes.value.data.group)
      if (mRes.status === 'fulfilled') setMeetings(mRes.value.data.meetings || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchData() }, [])

  const isGroupMember = Boolean(
    group &&
    (group.leader?._id === user?._id ||
      (group.members || []).some((m) => (m._id || m) === user?._id))
  )

  const handleAddEntry = async (e) => {
    e.preventDefault()
    if (!form.topic.trim()) return toast.error('Meeting topic is required')
    setSubmitting(true)
    try {
      await api.post('/meetings', {
        groupId: group?._id,
        topic: form.topic,
        nextTask: form.nextTask,
        completedDate: form.completedDate,
      })
      toast.success('Meeting entry added & consolidated report updated!')
      setShowAdd(false)
      setForm({
        topic: '',
        nextTask: '',
        completedDate: new Date().toISOString().split('T')[0],
      })
      fetchData()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add meeting')
    } finally {
      setSubmitting(false)
    }
  }

  const downloadConsolidatedPDF = async () => {
    if (!group?._id) return
    try {
      const { data } = await api.get(`/meetings/group/${group._id}/consolidated-pdf`)
      const byteChars = atob(data.pdfBase64)
      const bytes = new Uint8Array(byteChars.length).map((_, i) => byteChars.charCodeAt(i))
      const blob = new Blob([bytes], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = data.filename || 'consolidated_meetings.pdf'
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Consolidated report not available yet')
    }
  }

  if (loading) return <PageLayout><div className="card animate-pulse h-48" /></PageLayout>

  return (
    <PageLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1>Meeting History &amp; Report</h1>
            {group && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {group.groupName} · {meetings.length} meeting(s) recorded
              </p>
            )}
          </div>
          {group && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={downloadConsolidatedPDF}
                className="btn-secondary flex items-center gap-1.5 text-sm"
              >
                <FiDownload className="w-4 h-4" /> Consolidated Report PDF
              </button>
              {isGroupMember && (
                <button
                  onClick={() => setShowAdd(true)}
                  className="btn-primary flex items-center gap-1.5 text-sm"
                >
                  <FiPlus className="w-4 h-4" /> Add Meeting
                </button>
              )}
            </div>
          )}
        </div>

        {!group ? (
          <div className="card text-center py-10 text-gray-400">No group found.</div>
        ) : meetings.length === 0 ? (
          <div className="card text-center py-10">
            <FiCalendar className="w-10 h-10 text-gray-200 mx-auto mb-3" />
            <p className="text-gray-400">No meetings recorded yet. Add your first meeting entry above.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {meetings.map((m) => {
              const displayDate = m.completedDate || m.scheduledDate
              return (
                <div key={m._id} className="card space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3>Meeting #{m.meetingNumber}</h3>
                      <span className="badge-approved capitalize">{m.status || 'completed'}</span>
                      {m.createdBy && (
                        <span className="text-xs text-gray-400">
                          Added by {m.createdBy.name} ({m.createdByRole})
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-gray-500 flex items-center gap-1">
                      <FiFileText className="w-3.5 h-3.5" />
                      Completed: {displayDate ? new Date(displayDate).toDateString() : 'N/A'}
                    </span>
                  </div>

                  <p className="text-sm text-gray-700 dark:text-gray-200 bg-gray-50 dark:bg-gray-800/60 p-2.5 rounded">
                    <strong>Topic:</strong> {m.topic || m.agenda || '—'}
                  </p>
                  {(m.nextTask || m.meetingReport?.actionItems) && (
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                      <strong>Next Task:</strong> {m.nextTask || m.meetingReport?.actionItems}
                    </p>
                  )}
                  <p className="text-xs text-gray-400">
                    Recorded on: {m.createdAt ? new Date(m.createdAt).toLocaleString() : 'N/A'}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Add Meeting Entry Modal (Topic, Next Task, Completed Date — no Student Availability) */}
      <Modal isOpen={showAdd} onClose={() => setShowAdd(false)} title="Add Meeting Entry">
        <form onSubmit={handleAddEntry} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Topic *</label>
            <input
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              placeholder="What was discussed in this meeting?"
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Next Task</label>
            <textarea
              value={form.nextTask}
              onChange={(e) => setForm({ ...form, nextTask: e.target.value })}
              rows={2}
              placeholder="Next action items or milestone tasks..."
              className="input-field resize-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Completed Date *</label>
            <input
              type="date"
              value={form.completedDate}
              onChange={(e) => setForm({ ...form, completedDate: e.target.value })}
              className="input-field"
              required
            />
          </div>
          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? 'Saving & Updating Report…' : 'Add Meeting Entry'}
          </button>
        </form>
      </Modal>
    </PageLayout>
  )
}
