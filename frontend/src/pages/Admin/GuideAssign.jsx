import { useState, useEffect, useCallback } from 'react'
import PageLayout from '../../components/common/PageLayout'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { FiUserCheck, FiZap, FiClock, FiCheckCircle, FiAlertCircle, FiFileText, FiDownload } from 'react-icons/fi'
import Modal from '../../components/shared/Modal'
import { useAuth } from '../../context/AuthContext'
import { useAcademicYear } from '../../context/AcademicYearContext'

export default function GuideAssign() {
  const { user } = useAuth()
  const { selectedYearId } = useAcademicYear()
  const [groups, setGroups] = useState([])
  const [guides, setGuides] = useState([])
  const [loading, setLoading] = useState(true)

  const [assignModal, setAssignModal] = useState(null)
  const [selectedGuide, setSelectedGuide] = useState('')
  const [remarks, setRemarks] = useState('')

  const [previewModal, setPreviewModal] = useState(null)
  const [historyModal, setHistoryModal] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // Consolidated Guide Allocation PDF state
  const [pdfStudyYear, setPdfStudyYear] = useState('3')
  const [reportStatus, setReportStatus] = useState(null)
  const [finalizingPdf, setFinalizingPdf] = useState(false)

  const fetchReportStatus = useCallback(async () => {
    if (user?.role !== 'admin' || !selectedYearId) {
      setReportStatus(null)
      return
    }
    try {
      const { data } = await api.get(
        `/guides/allocation-report/status?academicYearId=${selectedYearId}&studyYear=${pdfStudyYear}`
      )
      setReportStatus(data)
    } catch {
      setReportStatus(null)
    }
  }, [user?.role, selectedYearId, pdfStudyYear])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const yearParam = user?.role === 'admin' && selectedYearId ? `?academicYearId=${selectedYearId}` : ''
      const [gRes, guRes] = await Promise.allSettled([
        api.get(`/groups/all${yearParam}`),
        api.get('/guides/available'),
      ])
      if (gRes.status === 'fulfilled') setGroups(gRes.value.data.groups || [])
      if (guRes.status === 'fulfilled') setGuides(guRes.value.data.guides || [])
    } finally {
      setLoading(false)
    }
  }, [user?.role, selectedYearId])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    fetchReportStatus()
  }, [fetchReportStatus])

  const handleFinalizePdf = async () => {
    if (!selectedYearId) return toast.error('Select an Academic Session first')
    setFinalizingPdf(true)
    try {
      const { data } = await api.post('/guides/allocation-report/finalize', {
        academicYearId: selectedYearId,
        studyYear: pdfStudyYear,
      })
      toast.success(data.message || 'Consolidated Guide Allocation PDF generated!')
      fetchReportStatus()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot finalize Guide Allocation PDF')
    } finally {
      setFinalizingPdf(false)
    }
  }

  const handleDownloadPdf = async (reportId) => {
    try {
      const { data } = await api.get(`/guides/allocation-reports/${reportId}/pdf`)
      const byteChars = atob(data.pdfBase64)
      const bytes = new Uint8Array(byteChars.length).map((_, i) => byteChars.charCodeAt(i))
      const blob = new Blob([bytes], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = data.fileName || 'Guide_Allocation.pdf'
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to download PDF')
    }
  }

  const handleManualAssign = async () => {
    if (!selectedGuide || !assignModal) return toast.error('Select a guide')
    setSubmitting(true)
    try {
      await api.put('/guides/assign', {
        groupId: assignModal._id,
        guideId: selectedGuide,
        remarks,
      })
      toast.success('Guide assigned!')
      setAssignModal(null)
      setSelectedGuide('')
      setRemarks('')
      fetchData()
      fetchReportStatus()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to assign guide')
    } finally {
      setSubmitting(false)
    }
  }

  const handleOpenPreview = async () => {
    setSubmitting(true)
    try {
      const payload = user?.role === 'admin' && selectedYearId ? { academicYearId: selectedYearId } : {}
      const { data } = await api.post('/guides/auto-assign-preview', payload)
      setPreviewModal(data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate preview')
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmAutoAssign = async () => {
    if (!previewModal?.proposals?.length) return
    setSubmitting(true)
    try {
      const { data } = await api.post('/guides/auto-assign-confirm', {
        proposals: previewModal.proposals,
      })
      toast.success(data.message || 'Auto-allocation confirmed!')
      setPreviewModal(null)
      fetchData()
      fetchReportStatus()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to confirm auto-allocation')
    } finally {
      setSubmitting(false)
    }
  }

  const guideStatusBadge = (s) => ({
    not_assigned: 'badge-info',
    pending_consent: 'badge-pending',
    accepted: 'badge-approved',
    rejected: 'badge-rejected',
  })[s] || 'badge-info'

  return (
    <PageLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1>Guide Allocation</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Assign guides manually or preview smart expertise &amp; capacity-based allocation.
            </p>
          </div>
          <button
            onClick={handleOpenPreview}
            disabled={submitting || groups.length === 0}
            className="btn-primary flex items-center gap-2 text-sm"
          >
            <FiZap className="w-4 h-4" /> Smart Auto-Allocate (Preview)
          </button>
        </div>

        {/* Consolidated Guide Allocation PDF Bar (Admin) */}
        {user?.role === 'admin' && selectedYearId && (
          <div className="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FiFileText className="w-4 h-4 text-primary-600" />
                <span className="font-semibold text-sm">Consolidated Guide Allocation PDF</span>
                <select
                  value={pdfStudyYear}
                  onChange={(e) => setPdfStudyYear(e.target.value)}
                  className="input-field py-1 px-2 text-xs w-28"
                  aria-label="Study Year for Allocation PDF"
                >
                  <option value="1">Year 1</option>
                  <option value="2">Year 2</option>
                  <option value="3">Year 3</option>
                  <option value="4">Year 4</option>
                </select>
              </div>
              {reportStatus && (
                <p className="text-xs text-gray-500">
                  Assigned Guides: <strong>{reportStatus.acceptedCount}/{reportStatus.totalApprovedGroups}</strong>
                  {' · '}Unassigned: <strong>{reportStatus.unassignedCount}</strong>
                  {reportStatus.report?.isFinalized && ` · Latest: v${reportStatus.report.version}`}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {reportStatus?.report?.isFinalized && (
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(reportStatus.report._id)}
                  className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
                >
                  <FiDownload className="w-3.5 h-3.5" /> Download PDF (v{reportStatus.report.version})
                </button>
              )}
              <button
                type="button"
                disabled={finalizingPdf || !reportStatus?.canFinalize}
                onClick={handleFinalizePdf}
                className="btn-primary text-xs py-2 px-3 inline-flex items-center gap-1.5 disabled:opacity-50"
                title={!reportStatus?.canFinalize ? 'All approved groups in this Study Year must have an accepted Guide first' : ''}
              >
                <FiCheckCircle className="w-3.5 h-3.5" />
                {finalizingPdf ? 'Generating PDF...' : 'Finalize & Distribute PDF'}
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">{[1, 2].map((i) => <div key={i} className="card animate-pulse h-28" />)}</div>
        ) : groups.length === 0 ? (
          <div className="card text-center py-12">
            <p className="text-gray-400">No approved projects found for guide allocation.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((g) => (
              <div key={g._id} className="card space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{g.groupName}</h3>
                    <p className="text-sm text-gray-600 dark:text-gray-300">{g.projectDetails?.title}</p>
                    <p className="text-xs text-gray-400">
                      Domain: {g.projectDetails?.domain || 'N/A'}
                      {g.projectDetails?.techStack?.length > 0 ? ` · Tech: ${g.projectDetails.techStack.join(', ')}` : ''}
                    </p>
                  </div>
                  <span className={guideStatusBadge(g.guideStatus)}>
                    {g.guideStatus?.replace('_', ' ')}
                  </span>
                </div>

                {g.guide && (
                  <div className="bg-gray-50 dark:bg-gray-800/60 rounded-lg p-3 text-sm">
                    <p className="text-xs text-gray-400">Assigned Guide</p>
                    <p className="font-medium">{g.guide.name}</p>
                    <p className="text-xs text-gray-500">{g.guide.email}</p>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => { setAssignModal(g); setSelectedGuide(g.guide?._id || ''); setRemarks('') }}
                    className="btn-primary flex items-center gap-1.5 text-xs py-2 px-3"
                  >
                    <FiUserCheck className="w-3.5 h-3.5" /> {g.guide ? 'Reassign Guide' : 'Assign Guide'}
                  </button>
                  {g.guideAssignmentHistory?.length > 0 && (
                    <button
                      onClick={() => setHistoryModal(g)}
                      className="btn-secondary flex items-center gap-1.5 text-xs py-2 px-3"
                    >
                      <FiClock className="w-3.5 h-3.5" /> History ({g.guideAssignmentHistory.length})
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Available Guides Reference */}
        <div className="card">
          <h2 className="mb-4">Available Faculty Guides</h2>
          <div className="overflow-x-auto hidden md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400">
                  <th className="pb-2">Name</th>
                  <th className="pb-2">Faculty ID</th>
                  <th className="pb-2">Department</th>
                  <th className="pb-2">Expertise</th>
                  <th className="pb-2">Workload / Capacity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                {guides.map((g) => {
                  const isFull = g.maxGroupCapacity != null && g.currentWorkload >= g.maxGroupCapacity
                  return (
                    <tr key={g._id}>
                      <td className="py-2.5 font-medium">{g.name}</td>
                      <td className="py-2.5 text-gray-500">{g.facultyId}</td>
                      <td className="py-2.5 text-gray-500">{g.department || '—'}</td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {g.expertiseDomains?.slice(0, 3).map((d) => (
                            <span key={d} className="text-xs bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded">{d}</span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5">
                        <span className={`font-medium ${isFull ? 'text-red-500' : 'text-green-600'}`}>
                          {g.currentWorkload} / {g.maxGroupCapacity != null ? g.maxGroupCapacity : '∞'}
                          {isFull ? ' (Full)' : ''}
                        </span>
                        {g.remainingCapacity != null && (
                          <span className="block text-xs text-gray-400">Remaining: {g.remainingCapacity}</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="block md:hidden space-y-3">
            {guides.map((g) => {
              const isFull = g.maxGroupCapacity != null && g.currentWorkload >= g.maxGroupCapacity
              return (
                <div key={g._id} className="p-4 bg-gray-50 dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 text-sm space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-semibold">{g.name}</p>
                      <p className="text-xs text-gray-400">ID: {g.facultyId} · {g.department || '—'}</p>
                    </div>
                    <span className={`text-xs font-semibold ${isFull ? 'text-red-500' : 'text-green-600'}`}>
                      {g.currentWorkload} / {g.maxGroupCapacity ?? '∞'} {isFull ? 'Full' : ''}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Manual Assign / Reassign Modal */}
      <Modal
        isOpen={!!assignModal}
        onClose={() => { setAssignModal(null); setSelectedGuide(''); setRemarks('') }}
        title={`${assignModal?.guide ? 'Reassign' : 'Assign'} Guide — ${assignModal?.groupName}`}
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-500">
            Project Domain: <strong>{assignModal?.projectDetails?.domain || 'N/A'}</strong>
          </p>
          <div>
            <label className="block text-sm font-medium mb-1">Select Guide</label>
            <select value={selectedGuide} onChange={(e) => setSelectedGuide(e.target.value)} className="input-field">
              <option value="">-- Select a guide --</option>
              {guides.map((g) => {
                const isFull = g.maxGroupCapacity != null && g.currentWorkload >= g.maxGroupCapacity
                return (
                  <option key={g._id} value={g._id} disabled={isFull}>
                    {g.name} ({g.department || 'No dept'}) — {g.currentWorkload}/{g.maxGroupCapacity ?? '∞'} {isFull ? '[FULL]' : ''}
                  </option>
                )
              })}
            </select>
          </div>
          {selectedGuide && (
            <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 text-xs space-y-1">
              {guides.filter((g) => g._id === selectedGuide).map((g) => (
                <div key={g._id}>
                  <p className="font-semibold text-sm">{g.name}</p>
                  <p>Expertise: {g.expertiseDomains?.join(', ') || 'N/A'}</p>
                  <p>Workload: {g.currentWorkload} / {g.maxGroupCapacity ?? 'Unlimited'} · Remaining: {g.remainingCapacity ?? 'Unlimited'}</p>
                </div>
              ))}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium mb-1">Remarks / Reason (Optional)</label>
            <input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Reason for assignment or reassignment"
              className="input-field"
            />
          </div>
          <div className="flex gap-3">
            <button onClick={handleManualAssign} disabled={!selectedGuide || submitting} className="btn-primary flex-1">
              {submitting ? 'Assigning…' : 'Confirm Assignment'}
            </button>
            <button onClick={() => { setAssignModal(null); setSelectedGuide(''); setRemarks('') }} className="btn-secondary flex-1">Cancel</button>
          </div>
        </div>
      </Modal>

      {/* Auto-Allocate Preview Modal */}
      <Modal
        isOpen={!!previewModal}
        onClose={() => setPreviewModal(null)}
        title="Smart Auto-Allocation Preview"
        size="lg"
      >
        {previewModal && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded bg-gray-50 dark:bg-gray-800">
                <p className="text-gray-400">Eligible Groups</p>
                <p className="text-lg font-bold">{previewModal.summary?.eligibleGroups ?? 0}</p>
              </div>
              <div className="p-2.5 rounded bg-green-50 dark:bg-green-950/30 text-green-700">
                <p>Proposed</p>
                <p className="text-lg font-bold">{previewModal.summary?.proposedCount ?? 0}</p>
              </div>
              <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-700">
                <p>Unassigned</p>
                <p className="text-lg font-bold">{previewModal.summary?.unassignedCount ?? 0}</p>
              </div>
            </div>

            {previewModal.proposals?.length > 0 && (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                <h4 className="font-semibold text-xs uppercase text-gray-400">Proposed Assignments</h4>
                {previewModal.proposals.map((p) => (
                  <div key={p.groupId} className="p-3 rounded-lg border border-gray-100 dark:border-gray-800 text-xs space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>{p.groupName} ({p.projectTitle})</span>
                      <span className="text-primary-600 inline-flex items-center gap-1"><FiCheckCircle /> {p.guideName}</span>
                    </div>
                    <p className="text-gray-500">
                      Load: {p.currentWorkload}/{p.maxGroupCapacity ?? '∞'} (Remaining after: {p.remainingCapacityAfter ?? '∞'}) · {p.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {previewModal.unassigned?.length > 0 && (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                <h4 className="font-semibold text-xs uppercase text-amber-600">Could Not Assign</h4>
                {previewModal.unassigned.map((u) => (
                  <div key={u.groupId} className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/20 text-xs flex items-start gap-2">
                    <FiAlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">{u.groupName} ({u.projectTitle})</p>
                      <p className="text-amber-700 dark:text-amber-400">{u.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setPreviewModal(null)} className="btn-secondary text-sm">Cancel</button>
              {previewModal.proposals?.length > 0 && (
                <button onClick={handleConfirmAutoAssign} disabled={submitting} className="btn-primary text-sm">
                  {submitting ? 'Applying...' : `Confirm & Apply (${previewModal.proposals.length})`}
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Assignment History Modal */}
      <Modal
        isOpen={!!historyModal}
        onClose={() => setHistoryModal(null)}
        title={`Assignment History — ${historyModal?.groupName || ''}`}
      >
        {historyModal && (
          <div className="space-y-2.5 max-h-80 overflow-y-auto text-xs">
            {[...(historyModal.guideAssignmentHistory || [])].reverse().map((h, i) => (
              <div key={i} className="p-3 rounded-lg border border-gray-100 dark:border-gray-800 space-y-1">
                <div className="flex justify-between font-semibold">
                  <span className="capitalize">{h.method?.replace('_', ' ')}</span>
                  <span className="badge-info">{h.status?.replace('_', ' ')}</span>
                </div>
                <p>
                  {h.previousGuide?.name ? `${h.previousGuide.name} → ` : ''}
                  <strong>{h.newGuide?.name || 'Unassigned'}</strong>
                </p>
                {h.remarks && <p className="text-gray-500">Remarks: {h.remarks}</p>}
                <p className="text-gray-400">
                  By: {h.assignedBy?.name || 'System'} · {new Date(h.assignedAt).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </PageLayout>
  )
}
