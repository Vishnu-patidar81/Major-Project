import { useState, useEffect, useCallback } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAcademicYear } from '../../context/AcademicYearContext'
import Modal from '../../components/shared/Modal'
import {
  FiArrowLeft, FiDownload, FiClock, FiFileText, FiExternalLink, FiPlus, FiEdit2, FiLock, FiSave
} from 'react-icons/fi'

const TABS = [
  { id: 'overview', label: '1. Overview' },
  { id: 'members', label: '2. Members' },
  { id: 'project', label: '3. Project & Tech' },
  { id: 'guide', label: '4. Assigned Guide' },
  { id: 'progress', label: '5. Progress' },
  { id: 'meetings', label: '6. Meetings' },
  { id: 'presentation', label: '7. Presentation' },
  { id: 'submissions', label: '8. Submissions' },
  { id: 'marks', label: '9. Marks & Results' },
]

export default function GroupDetails() {
  const { groupId } = useParams()
  const [searchParams] = useSearchParams()
  const classIdFromQuery = searchParams.get('classId') || ''
  const { selectedYearId, selectedYear } = useAcademicYear()

  const [activeTab, setActiveTab] = useState('overview')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Admin Progress Edit state
  const [milestonesDraft, setMilestonesDraft] = useState([])
  const [progressReason, setProgressReason] = useState('')
  const [savingProgress, setSavingProgress] = useState(false)

  // Admin Meeting Add/Edit state
  const [meetingModal, setMeetingModal] = useState(null) // { mode: 'add' | 'edit', meeting?: obj }
  const [meetingForm, setMeetingForm] = useState({ topic: '', nextTask: '', completedDate: '', reason: '' })
  const [savingMeeting, setSavingMeeting] = useState(false)

  // Admin Marks Override state
  const [overrideModal, setOverrideModal] = useState(null)
  const [overrideForm, setOverrideForm] = useState({
    reason: '', entryMode: 'individual', groupMarks: '', studentMarks: [], isFinalized: true,
  })
  const [savingOverride, setSavingOverride] = useState(false)

  const fetchDetails = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const q = selectedYearId ? `?academicYearId=${selectedYearId}` : ''
      const res = await api.get(`/admin/groups/${groupId}/full-details${q}`)
      setData(res.data)
      setMilestonesDraft(res.data?.progress?.milestones || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load group details')
    } finally {
      setLoading(false)
    }
  }, [groupId, selectedYearId])

  useEffect(() => {
    fetchDetails()
  }, [fetchDetails])

  const downloadConsolidatedMeetingPDF = async () => {
    try {
      const { data: pdfRes } = await api.get(`/meetings/group/${groupId}/consolidated-pdf`)
      const byteChars = atob(pdfRes.pdfBase64)
      const bytes = new Uint8Array(byteChars.length).map((_, i) => byteChars.charCodeAt(i))
      const blob = new Blob([bytes], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = pdfRes.filename || 'consolidated_meetings.pdf'
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Consolidated meeting PDF not available')
    }
  }

  const handleSaveProgress = async (e) => {
    e.preventDefault()
    setSavingProgress(true)
    try {
      await api.put(`/progress/group/${groupId}`, {
        milestones: milestonesDraft,
        reason: progressReason || 'Admin progress update',
      })
      toast.success('Project progress updated')
      setProgressReason('')
      fetchDetails()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update progress')
    } finally {
      setSavingProgress(false)
    }
  }

  const openAddMeeting = () => {
    setMeetingModal({ mode: 'add' })
    setMeetingForm({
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
      topic: m.topic || m.agenda || '',
      nextTask: m.nextTask || m.meetingReport?.actionItems || '',
      completedDate: d ? new Date(d).toISOString().split('T')[0] : '',
      reason: '',
    })
  }

  const handleSaveMeeting = async (e) => {
    e.preventDefault()
    if (!meetingForm.topic.trim()) return toast.error('Topic is required')
    setSavingMeeting(true)
    try {
      if (meetingModal.mode === 'add') {
        await api.post('/meetings', {
          groupId,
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
      fetchDetails()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save meeting')
    } finally {
      setSavingMeeting(false)
    }
  }

  const openOverride = (ev) => {
    setOverrideModal(ev)
    setOverrideForm({
      reason: '',
      entryMode: ev.entryMode || 'individual',
      groupMarks: ev.studentMarks?.[0]?.marks !== undefined ? String(ev.studentMarks[0].marks) : '',
      isFinalized: ev.isFinalized,
      studentMarks: (ev.studentMarks || []).map((sm) => ({
        student: sm.student?._id || sm.student,
        name: sm.student?.name || 'Student',
        marks: String(sm.marks),
        remarks: sm.remarks || '',
      })),
    })
  }

  const handleOverrideSubmit = async (e) => {
    e.preventDefault()
    if (!overrideForm.reason.trim()) return toast.error('Modification reason is mandatory')
    setSavingOverride(true)
    try {
      await api.put(`/evaluations/${overrideModal._id}/admin-override`, {
        reason: overrideForm.reason,
        entryMode: overrideForm.entryMode,
        groupMarks: overrideForm.entryMode === 'group' ? Number(overrideForm.groupMarks) : undefined,
        isFinalized: overrideForm.isFinalized,
        expectedVersion: overrideModal.__v,
        studentMarks: overrideForm.studentMarks.map((sm) => ({
          student: sm.student,
          marks: overrideForm.entryMode === 'group' ? Number(overrideForm.groupMarks) : Number(sm.marks),
          remarks: sm.remarks,
        })),
      })
      toast.success('Marks updated with audit trail')
      setOverrideModal(null)
      fetchDetails()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Override failed')
    } finally {
      setSavingOverride(false)
    }
  }

  const handleFinalizeToggle = async (ev, targetFinalized) => {
    try {
      await api.put(`/evaluations/${ev._id}/finalize`, {
        isFinalized: targetFinalized,
        reason: targetFinalized ? 'Finalized by Admin' : 'Reopened by Admin',
      })
      toast.success(targetFinalized ? 'Evaluation finalized' : 'Evaluation reopened')
      fetchDetails()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed')
    }
  }

  const group = data?.group
  const progress = data?.progress
  const meetings = data?.meetings || []
  const submissions = data?.submissions || []
  const evaluations = data?.evaluations || []

  const effectiveClassId = classIdFromQuery || group?.academicClassRef?._id || ''
  const backToGroupsUrl = effectiveClassId ? `/admin/groups?classId=${effectiveClassId}` : '/admin/groups'

  const statusBadge = (s) => ({
    not_submitted: 'badge-info',
    pending: 'badge-pending',
    approved: 'badge-approved',
    rejected: 'badge-rejected',
  })[s] || 'badge-info'

  return (
    <PageLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Breadcrumb & Header */}
        <div className="flex items-center gap-3">
          <Link to={backToGroupsUrl} className="btn-secondary p-2 flex-shrink-0" title="Back to Groups">
            <FiArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
              <Link to={selectedYearId ? `/admin/academic-years/${selectedYearId}` : '/admin/academic-years'} className="hover:underline">
                {group?.academicYearRef?.name || selectedYear?.name || 'Academic Year'}
              </Link>
              {' → '}
              <Link to="/admin/groups" className="hover:underline">Class</Link>
              {' → '}
              <Link to={backToGroupsUrl} className="hover:underline">Groups</Link>
              {' → '}
              <span>{group?.groupName || 'Group Details'}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <h1 className="truncate">{group?.groupName || 'Group Details'}</h1>
              {group && (
                <span className={statusBadge(group.projectStatus)}>
                  {group.projectStatus?.replace('_', ' ')}
                </span>
              )}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="card animate-pulse h-64" />
        ) : error ? (
          <div className="card border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm">
            {error}
          </div>
        ) : !group ? (
          <div className="card text-center py-12 text-sm text-gray-500">Group not found.</div>
        ) : (
          <>
            {/* Mobile-Friendly Horizontal Scrollable Tabs */}
            <div className="flex gap-1.5 overflow-x-auto pb-2 border-b border-gray-200 dark:border-gray-800">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    activeTab === t.id
                      ? 'bg-primary-600 text-white'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* 1. OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div><p className="text-xs text-gray-400">Group Name</p><p className="font-semibold">{group.groupName}</p></div>
                <div><p className="text-xs text-gray-400">Academic Year</p><p className="font-semibold">{group.academicYearRef?.name || group.academicYear || '—'}</p></div>
                <div><p className="text-xs text-gray-400">Class & Section</p><p className="font-semibold">{group.academicClassRef ? `${group.academicClassRef.name} ${group.academicClassRef.section || ''}` : `${group.className || '—'} ${group.section || ''}`}</p></div>
                <div><p className="text-xs text-gray-400">Lifecycle Phase</p><p className="font-semibold capitalize">{group.phase?.replace('_', ' ') || '—'}</p></div>
                <div><p className="text-xs text-gray-400">Project Status</p><p className="font-semibold capitalize">{group.projectStatus?.replace('_', ' ')}</p></div>
                <div><p className="text-xs text-gray-400">Guide Status</p><p className="font-semibold capitalize">{group.guideStatus?.replace('_', ' ')}</p></div>
                <div><p className="text-xs text-gray-400">Members</p><p className="font-semibold">{group.members?.length || 0}</p></div>
                <div><p className="text-xs text-gray-400">Progress</p><p className="font-semibold">{progress?.progressPercentage ?? 0}%</p></div>
                <div><p className="text-xs text-gray-400">Meetings / Submissions / Evals</p><p className="font-semibold">{meetings.length} / {submissions.length} / {evaluations.length}</p></div>
              </div>
            )}

            {/* 2. GROUP MEMBERS */}
            {activeTab === 'members' && (
              <div className="card space-y-3">
                <h2>Group Members ({group.members?.length || 0})</h2>
                {!group.members?.length ? (
                  <p className="text-sm text-gray-400">No members in this group.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {group.members.map((m) => {
                      const isLeader = group.leader?._id === m._id
                      return (
                        <div key={m._id} className="p-3.5 rounded-lg border border-gray-100 dark:border-gray-800 flex items-start justify-between gap-2 text-sm">
                          <div>
                            <p className="font-semibold">{m.name}</p>
                            <p className="text-xs text-gray-400">{m.enrollmentNumber || '—'} · {m.email}</p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {[m.department, m.year ? `Year ${m.year}` : '', m.section ? `Sec ${m.section}` : ''].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          {isLeader && <span className="badge-info">Leader</span>}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 3. PROJECT IDEA & TECHNOLOGIES */}
            {activeTab === 'project' && (
              <div className="card space-y-4 text-sm">
                <h2>Project Idea & Technologies</h2>
                {!group.projectDetails?.title ? (
                  <p className="text-gray-400">Project details have not been submitted yet.</p>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div><p className="text-xs text-gray-400">Title</p><p className="font-semibold">{group.projectDetails.title}</p></div>
                      <div><p className="text-xs text-gray-400">Domain</p><p>{group.projectDetails.domain || '—'}</p></div>
                      <div><p className="text-xs text-gray-400">Category</p><p>{group.projectDetails.category || '—'}</p></div>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-1">Description</p>
                      <p className="bg-gray-50 dark:bg-gray-800/60 p-3 rounded-lg whitespace-pre-line">{group.projectDetails.description || '—'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-1">Technologies</p>
                      <div className="flex flex-wrap gap-1.5">
                        {(group.projectDetails.techStack || []).length === 0 ? (
                          <span className="text-gray-400">None specified</span>
                        ) : (
                          group.projectDetails.techStack.map((t) => (
                            <span key={t} className="text-xs bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 px-2.5 py-1 rounded">
                              {t}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                    {group.adminRemarks && (
                      <div>
                        <p className="text-xs text-gray-400">Remarks</p>
                        <p className="text-gray-600 dark:text-gray-300">{group.adminRemarks}</p>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* 4. ASSIGNED GUIDE */}
            {activeTab === 'guide' && (
              <div className="card space-y-3 text-sm">
                <h2>Assigned Guide</h2>
                {!group.guide ? (
                  <div className="space-y-2">
                    <p className="text-gray-500">No guide has been assigned to this group yet.</p>
                    <Link to="/admin/guide-assign" className="btn-primary inline-block text-xs">
                      Go to Guide Allocation
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div><p className="text-xs text-gray-400">Name</p><p className="font-semibold">{group.guide.name}</p></div>
                      <div><p className="text-xs text-gray-400">Email</p><p>{group.guide.email}</p></div>
                      <div><p className="text-xs text-gray-400">Faculty ID / Dept</p><p>{group.guide.facultyId || '—'} · {group.guide.department || '—'}</p></div>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-1">Consent Status</p>
                      <span className="badge-info capitalize">{group.guideStatus?.replace('_', ' ')}</span>
                    </div>
                    {group.guide.expertiseDomains?.length > 0 && (
                      <div>
                        <p className="text-xs text-gray-400 mb-1">Expertise</p>
                        <div className="flex flex-wrap gap-1.5">
                          {group.guide.expertiseDomains.map((d) => (
                            <span key={d} className="text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded">
                              {d}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 5. PROJECT PROGRESS (Admin Editable + Audit Trail) */}
            {activeTab === 'progress' && (
              <form onSubmit={handleSaveProgress} className="card space-y-4 text-sm">
                <div className="flex items-center justify-between">
                  <h2>Project Progress</h2>
                  <span className="font-bold text-primary-600">{progress?.progressPercentage ?? 0}%</span>
                </div>
                <div className="w-full bg-gray-100 dark:bg-gray-800 rounded-full h-2.5">
                  <div
                    className="bg-primary-600 h-2.5 rounded-full transition-all"
                    style={{ width: `${progress?.progressPercentage ?? 0}%` }}
                  />
                </div>
                <div className="space-y-3">
                  {milestonesDraft.map((m, idx) => (
                    <div key={m.milestoneId} className="p-3 rounded-lg border border-gray-100 dark:border-gray-800 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <p className="font-medium">{m.milestoneId}. {m.title}</p>
                        <select
                          value={m.status}
                          onChange={(e) => {
                            const next = [...milestonesDraft]
                            next[idx] = { ...next[idx], status: e.target.value }
                            setMilestonesDraft(next)
                          }}
                          className="input-field text-xs w-40"
                        >
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </div>
                      <input
                        value={m.remarks || ''}
                        onChange={(e) => {
                          const next = [...milestonesDraft]
                          next[idx] = { ...next[idx], remarks: e.target.value }
                          setMilestonesDraft(next)
                        }}
                        placeholder="Milestone remarks..."
                        className="input-field text-xs"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <input
                    value={progressReason}
                    onChange={(e) => setProgressReason(e.target.value)}
                    placeholder="Reason for progress update (recorded in audit history)"
                    className="input-field text-xs flex-1"
                  />
                  <button type="submit" disabled={savingProgress} className="btn-primary text-xs inline-flex items-center gap-1.5 px-4">
                    <FiSave className="w-3.5 h-3.5" /> {savingProgress ? 'Saving...' : 'Save Progress'}
                  </button>
                </div>
                {progress?.auditHistory?.length > 0 && (
                  <div className="pt-3 border-t border-gray-100 dark:border-gray-800 space-y-1.5">
                    <p className="text-xs font-semibold text-gray-500 uppercase">Progress Audit History</p>
                    {[...progress.auditHistory].reverse().map((a, i) => (
                      <p key={i} className="text-xs text-gray-500">
                        {new Date(a.updatedAt).toLocaleString()} · {a.updatedBy?.name || a.updatedByRole}: {a.previousProgressPercentage}% → {a.newProgressPercentage}% ({a.reason})
                      </p>
                    ))}
                  </div>
                )}
              </form>
            )}

            {/* 6. MEETINGS & CONSOLIDATED MEETING HISTORY */}
            {activeTab === 'meetings' && (
              <div className="card space-y-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2>Consolidated Meeting History ({meetings.length})</h2>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={openAddMeeting} className="btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1">
                      <FiPlus className="w-3.5 h-3.5" /> Add Meeting
                    </button>
                    <button onClick={downloadConsolidatedMeetingPDF} className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1">
                      <FiDownload className="w-3.5 h-3.5" /> Consolidated Report PDF
                    </button>
                  </div>
                </div>
                {meetings.length === 0 ? (
                  <p className="text-gray-400">No meetings recorded for this group yet.</p>
                ) : (
                  <div className="space-y-3">
                    {meetings.map((m) => {
                      const d = m.completedDate || m.scheduledDate
                      return (
                        <div key={m._id} className="p-3.5 rounded-lg border border-gray-100 dark:border-gray-800 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">Meeting #{m.meetingNumber}</span>
                              <span className="badge-info capitalize">{m.status}</span>
                              {m.createdBy && (
                                <span className="text-xs text-gray-400">
                                  By {m.createdBy.name} ({m.createdByRole}) · {new Date(m.createdAt).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                            <button
                              onClick={() => openEditMeeting(m)}
                              className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1"
                            >
                              <FiEdit2 className="w-3 h-3" /> Edit
                            </button>
                          </div>
                          <p className="text-xs"><strong>Topic:</strong> {m.topic || m.agenda || '—'}</p>
                          {(m.nextTask || m.meetingReport?.actionItems) && (
                            <p className="text-xs text-gray-600 dark:text-gray-300">
                              <strong>Next Task:</strong> {m.nextTask || m.meetingReport?.actionItems}
                            </p>
                          )}
                          <p className="text-xs text-gray-400">
                            Completed Date: {d ? new Date(d).toLocaleDateString() : '—'}
                          </p>
                          {m.editHistory?.length > 0 && (
                            <p className="text-[11px] text-amber-600 dark:text-amber-400">
                              Edited {m.editHistory.length} time(s) · Last edit: {m.editHistory[m.editHistory.length - 1].reason}
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 7. PRESENTATION SCHEDULE (PLACEHOLDER) */}
            {activeTab === 'presentation' && (
              <div className="card text-center py-10 space-y-2">
                <FiClock className="w-8 h-8 text-gray-400 mx-auto" />
                <h3>Presentation Schedule</h3>
                <p className="text-sm text-gray-500 max-w-md mx-auto">
                  Presentation scheduling will be integrated here once the dedicated Presentation Scheduler phase is implemented.
                </p>
              </div>
            )}

            {/* 8. SUBMISSIONS */}
            {activeTab === 'submissions' && (
              <div className="card space-y-3 text-sm">
                <h2>Submissions ({submissions.length})</h2>
                {submissions.length === 0 ? (
                  <p className="text-gray-400">No file submissions from this group yet.</p>
                ) : (
                  <div className="space-y-3">
                    {submissions.map((s) => (
                      <div key={s._id} className="p-3.5 rounded-lg border border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold">{s.title}</p>
                          <p className="text-xs text-gray-400">
                            By {s.submittedBy?.name} ({s.submittedBy?.enrollmentNumber}) → {s.submittedTo?.name} ({s.submissionType}) · v{s.versions?.length || 1}
                          </p>
                          {s.review && <p className="text-xs text-gray-500 mt-1">Review: {s.review}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="badge-info">{s.status}</span>
                          {s.fileUrl && (
                            <a href={s.fileUrl} target="_blank" rel="noreferrer" className="btn-secondary p-1.5" title="Open File">
                              <FiExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 9. MARKS & RESULTS */}
            {activeTab === 'marks' && (
              <div className="card space-y-4 text-sm">
                <h2>Marks & Results ({evaluations.length})</h2>
                {evaluations.length === 0 ? (
                  <p className="text-gray-400">No evaluations recorded for this group yet.</p>
                ) : (
                  <div className="space-y-4">
                    {evaluations.map((ev) => (
                      <div key={ev._id} className="p-4 rounded-lg border border-gray-100 dark:border-gray-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-semibold text-base">{ev.milestone} ({ev.milestoneType})</h3>
                            <p className="text-xs text-gray-400">
                              Max Marks: {ev.maxMarks} · Evaluated by Guide: {ev.evaluatedBy?.name || '—'}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={ev.isFinalized ? 'badge-approved' : 'badge-pending'}>
                              {ev.isFinalized ? 'Finalized' : 'Editable'}
                            </span>
                            <button
                              onClick={() => handleFinalizeToggle(ev, !ev.isFinalized)}
                              className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1"
                            >
                              <FiLock className="w-3 h-3" /> {ev.isFinalized ? 'Reopen' : 'Finalize'}
                            </button>
                            <button
                              onClick={() => openOverride(ev)}
                              className="btn-primary text-xs py-1 px-2.5 inline-flex items-center gap-1"
                            >
                              <FiEdit2 className="w-3 h-3" /> Override Marks
                            </button>
                          </div>
                        </div>
                        <div className="divide-y divide-gray-50 dark:divide-gray-800">
                          {(ev.studentMarks || []).map((sm, idx) => {
                            const orig = (ev.originalSubmission?.studentMarks || []).find(
                              (o) => (o.student?._id || o.student)?.toString() === (sm.student?._id || sm.student)?.toString()
                            )
                            return (
                              <div key={idx} className="py-2 flex items-center justify-between gap-2">
                                <div>
                                  <p className="font-medium">{sm.student?.name || 'Student'}</p>
                                  <p className="text-xs text-gray-400">{sm.student?.enrollmentNumber || ''}{sm.remarks ? ` · ${sm.remarks}` : ''}</p>
                                </div>
                                <div className="text-right text-xs">
                                  <p className="text-gray-500">
                                    Guide: <strong>{orig ? `${orig.marks}/${ev.originalSubmission?.maxMarks ?? ev.maxMarks}` : `${sm.marks}/${ev.maxMarks}`}</strong>
                                  </p>
                                  <p className="font-bold text-sm">
                                    Final: {sm.marks} / {ev.maxMarks}
                                  </p>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Add / Edit Meeting Modal */}
      <Modal
        isOpen={!!meetingModal}
        onClose={() => setMeetingModal(null)}
        title={meetingModal?.mode === 'edit' ? `Edit Meeting #${meetingModal.meeting?.meetingNumber}` : 'Add Meeting Entry'}
      >
        {meetingModal && (
          <form onSubmit={handleSaveMeeting} className="space-y-4 text-sm">
            <div>
              <label className="block font-medium mb-1">Topic *</label>
              <input
                value={meetingForm.topic}
                onChange={(e) => setMeetingForm({ ...meetingForm, topic: e.target.value })}
                placeholder="Discussion topic"
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Next Task</label>
              <input
                value={meetingForm.nextTask}
                onChange={(e) => setMeetingForm({ ...meetingForm, nextTask: e.target.value })}
                placeholder="Next milestone or action item"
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
                <label className="block font-medium mb-1">Reason for Edit</label>
                <input
                  value={meetingForm.reason}
                  onChange={(e) => setMeetingForm({ ...meetingForm, reason: e.target.value })}
                  placeholder="Recorded in audit trail"
                  className="input-field"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMeetingModal(null)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={savingMeeting} className="btn-primary">
                {savingMeeting ? 'Saving...' : 'Save & Update Consolidated PDF'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Admin Marks Override Modal */}
      <Modal isOpen={!!overrideModal} onClose={() => setOverrideModal(null)} title={`Admin Marks Override — ${overrideModal?.milestone || ''}`} size="lg">
        {overrideModal && (
          <form onSubmit={handleOverrideSubmit} className="space-y-4 text-sm">
            <div>
              <label className="block font-medium mb-1">Mandatory Correction Reason *</label>
              <input
                value={overrideForm.reason}
                onChange={(e) => setOverrideForm({ ...overrideForm, reason: e.target.value })}
                placeholder="Explain why marks are being updated"
                className="input-field"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOverrideForm((prev) => ({ ...prev, entryMode: 'group' }))}
                className={`p-2 rounded border text-xs font-medium ${
                  overrideForm.entryMode === 'group' ? 'border-primary-600 bg-primary-50 dark:bg-primary-950/30' : 'border-gray-200 dark:border-gray-700'
                }`}
              >
                Entire Group
              </button>
              <button
                type="button"
                onClick={() => setOverrideForm((prev) => ({ ...prev, entryMode: 'individual' }))}
                className={`p-2 rounded border text-xs font-medium ${
                  overrideForm.entryMode === 'individual' ? 'border-primary-600 bg-primary-50 dark:bg-primary-950/30' : 'border-gray-200 dark:border-gray-700'
                }`}
              >
                Individual Members
              </button>
            </div>
            {overrideForm.entryMode === 'group' ? (
              <div>
                <label className="block text-xs font-medium mb-1">Group-Wide Marks (0 - {overrideModal.maxMarks}) *</label>
                <input
                  type="number"
                  min="0"
                  max={overrideModal.maxMarks}
                  value={overrideForm.groupMarks}
                  onChange={(e) => setOverrideForm({ ...overrideForm, groupMarks: e.target.value })}
                  className="input-field w-28 text-center"
                  required
                />
              </div>
            ) : (
              <div className="space-y-2">
                {overrideForm.studentMarks.map((sm, idx) => (
                  <div key={sm.student} className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800 rounded">
                    <span className="flex-1 font-medium">{sm.name}</span>
                    <input
                      type="number"
                      min="0"
                      max={overrideModal.maxMarks}
                      value={sm.marks}
                      onChange={(e) => {
                        const next = [...overrideForm.studentMarks]
                        next[idx] = { ...next[idx], marks: e.target.value }
                        setOverrideForm({ ...overrideForm, studentMarks: next })
                      }}
                      className="input-field w-24 text-center"
                      required
                    />
                  </div>
                ))}
              </div>
            )}
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={overrideForm.isFinalized}
                onChange={(e) => setOverrideForm({ ...overrideForm, isFinalized: e.target.checked })}
              />
              Keep Finalized
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOverrideModal(null)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={savingOverride} className="btn-primary">{savingOverride ? 'Saving...' : 'Save Override'}</button>
            </div>
          </form>
        )}
      </Modal>
    </PageLayout>
  )
}
