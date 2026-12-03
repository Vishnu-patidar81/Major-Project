import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { FiPlus, FiDownload, FiFileText, FiLock, FiEdit2, FiClock, FiCheckCircle, FiSliders, FiTrash2 } from 'react-icons/fi'
import Modal from '../../components/shared/Modal'
import { useAuth } from '../../context/AuthContext'
import { useAcademicYear } from '../../context/AcademicYearContext'

const MILESTONE_TYPES = [
  'Progress Review 1', 'Progress Review 2', 'Mid-Term',
  'Pre-Final', 'Final Presentation', 'Viva', 'Report Submission', 'Custom',
]

const downloadBase64PDF = (pdfBase64, filename) => {
  const byteChars = atob(pdfBase64)
  const bytes = new Uint8Array(byteChars.length).map((_, i) => byteChars.charCodeAt(i))
  const blob = new Blob([bytes], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export default function MarksManagement() {
  const { user } = useAuth()
  const { selectedYearId, selectedYear } = useAcademicYear()
  const isAdmin = user?.role === 'admin'

  const [adminTab, setAdminTab] = useState('results') // 'results' | 'evaluations'
  const [groups, setGroups] = useState([])
  const [evaluations, setEvals] = useState([])
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)

  // Admin results filters
  const [resFilters, setResFilters] = useState({
    department: '', className: '', year: '', section: '', groupId: '', status: '',
  })

  // Teacher/Admin marks entry modal
  const [marksModal, setMarksModal] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({
    milestone: '', milestoneType: 'Custom', maxMarks: '100',
    entryMode: 'group', groupMarks: '',
    overallComments: '', studentMarks: [],
  })
  const [progressInfo, setProgressInfo] = useState(null)
  const [progressLoading, setProgressLoading] = useState(false)

  // Admin Override & Audit History modals
  const [overrideModal, setOverrideModal] = useState(null)
  const [overrideForm, setOverrideForm] = useState({
    reason: '', entryMode: 'individual', groupMarks: '', studentMarks: [], isFinalized: true,
  })
  const [auditModal, setAuditModal] = useState(null)

  // Grade Configuration state
  const [gradeConfig, setGradeConfig] = useState(null)
  const [gradeForm, setGradeForm] = useState({ maxMarks: 100, ranges: [], note: '' })
  const [savingGradeConfig, setSavingGradeConfig] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const yearParam = isAdmin && selectedYearId ? `?academicYearId=${selectedYearId}` : ''
      const groupsEndpoint = isAdmin ? `/groups/all${yearParam}` : '/groups/guide-groups'
      const [gRes, eRes] = await Promise.allSettled([
        api.get(groupsEndpoint),
        api.get(`/evaluations/all${yearParam}`),
      ])
      if (gRes.status === 'fulfilled') setGroups(gRes.value.data.groups || [])
      if (eRes.status === 'fulfilled') setEvals(eRes.value.data.evaluations || [])
    } finally {
      setLoading(false)
    }
  }, [isAdmin, selectedYearId])

  const fetchAdminResults = useCallback(async () => {
    if (!isAdmin) return
    try {
      const params = new URLSearchParams()
      if (selectedYearId) params.set('academicYearId', selectedYearId)
      if (resFilters.department.trim()) params.set('department', resFilters.department.trim())
      if (resFilters.className.trim()) params.set('className', resFilters.className.trim())
      if (resFilters.year) params.set('year', resFilters.year)
      if (resFilters.section) params.set('section', resFilters.section)
      if (resFilters.groupId) params.set('groupId', resFilters.groupId)
      if (resFilters.status) params.set('status', resFilters.status)

      const { data } = await api.get(`/evaluations/results?${params.toString()}`)
      setResults(data.results || [])
    } catch {
      toast.error('Failed to load results')
    }
  }, [isAdmin, selectedYearId, resFilters])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    fetchAdminResults()
  }, [fetchAdminResults])

  const fetchGradeConfig = useCallback(async () => {
    try {
      const { data } = await api.get('/evaluations/grade-config')
      if (data.gradeConfig) {
        setGradeConfig(data.gradeConfig)
        setGradeForm({
          maxMarks: data.gradeConfig.maxMarks ?? 100,
          ranges: data.gradeConfig.ranges || [],
          note: '',
        })
      }
    } catch {
      // silent fallback
    }
  }, [])

  useEffect(() => {
    fetchGradeConfig()
  }, [fetchGradeConfig])

  const handleSaveGradeConfig = async (e) => {
    e.preventDefault()
    setSavingGradeConfig(true)
    try {
      const { data } = await api.put('/evaluations/grade-config', {
        maxMarks: Number(gradeForm.maxMarks),
        ranges: gradeForm.ranges.map((r) => ({
          grade: r.grade,
          minPercentage: Number(r.minPercentage),
          maxPercentage: Number(r.maxPercentage),
          description: r.description || '',
        })),
        note: gradeForm.note,
      })
      toast.success(data.message || 'Grade configuration saved')
      setGradeConfig(data.gradeConfig)
      setGradeForm({
        maxMarks: data.gradeConfig.maxMarks,
        ranges: data.gradeConfig.ranges,
        note: '',
      })
      fetchAdminResults()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid grade configuration')
    } finally {
      setSavingGradeConfig(false)
    }
  }

  const handlePublishToggle = async (ev) => {
    const nextState = !ev.isPublished
    try {
      const { data } = await api.put(`/evaluations/${ev._id}/publish`, { isPublished: nextState })
      toast.success(data.message || (nextState ? 'Results published' : 'Results unpublished'))
      fetchData()
      fetchAdminResults()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update publish status')
    }
  }

  const openMarksModal = async (group) => {
    setMarksModal(group)
    setProgressInfo(null)
    setProgressLoading(true)
    const defaultMax = String(gradeConfig?.maxMarks ?? 100)
    setForm({
      milestone: '', milestoneType: 'Custom', maxMarks: defaultMax,
      entryMode: 'group', groupMarks: '', overallComments: '',
      studentMarks: (group.members || []).map((m) => ({
        student: m._id, name: m.name, enrollment: m.enrollmentNumber, marks: '', remarks: '',
      })),
    })
    try {
      const { data } = await api.get(`/progress/group/${group._id}`)
      setProgressInfo(data)
    } catch {
      // non-fatal
    } finally {
      setProgressLoading(false)
    }
  }

  const handleMarkChange = (idx, field, val) => {
    setForm((prev) => {
      const sm = [...prev.studentMarks]
      sm[idx] = { ...sm[idx], [field]: val }
      return { ...prev, studentMarks: sm }
    })
  }

  const handleSubmitMarks = async (e) => {
    e.preventDefault()
    if (!form.milestone) return toast.error('Milestone name is required')
    const maxM = Number(form.maxMarks)
    if (!Number.isFinite(maxM) || maxM <= 0) return toast.error('Max marks must be positive')

    if (form.entryMode === 'group') {
      const gm = Number(form.groupMarks)
      if (form.groupMarks === '' || !Number.isFinite(gm) || gm < 0 || gm > maxM) {
        return toast.error(`Group marks must be between 0 and ${maxM}`)
      }
    } else {
      for (const sm of form.studentMarks) {
        const m = Number(sm.marks)
        if (sm.marks === '' || !Number.isFinite(m) || m < 0 || m > maxM) {
          return toast.error(`Marks for ${sm.name} must be between 0 and ${maxM}`)
        }
      }
    }

    setSubmitting(true)
    try {
      await api.post('/evaluations', {
        groupId: marksModal._id,
        milestone: form.milestone,
        milestoneType: form.milestoneType,
        maxMarks: maxM,
        entryMode: form.entryMode,
        groupMarks: form.entryMode === 'group' ? Number(form.groupMarks) : undefined,
        overallComments: form.overallComments,
        studentMarks: form.studentMarks.map((sm) => ({
          student: sm.student,
          marks: form.entryMode === 'group' ? Number(form.groupMarks) : (parseFloat(sm.marks) || 0),
          remarks: sm.remarks,
        })),
      })
      toast.success('Marks saved!')
      setMarksModal(null)
      fetchData()
      fetchAdminResults()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handleFinalize = async (evalId, targetFinalized = true) => {
    const confirmMsg = targetFinalized
      ? 'Finalize this evaluation? Guides will no longer be able to edit it.'
      : 'Reopen this finalized evaluation? This action will be recorded in audit history.'
    if (!window.confirm(confirmMsg)) return
    try {
      await api.put(`/evaluations/${evalId}/finalize`, {
        isFinalized: targetFinalized,
        reason: targetFinalized ? 'Finalized' : 'Reopened by Admin',
      })
      toast.success(targetFinalized ? 'Evaluation finalized' : 'Evaluation reopened')
      fetchData()
      fetchAdminResults()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed')
    }
  }

  const openOverrideModal = (ev) => {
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
    setSubmitting(true)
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
      toast.success('Marks updated with audit history')
      setOverrideModal(null)
      fetchData()
      fetchAdminResults()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Override failed')
    } finally {
      setSubmitting(false)
    }
  }

  const downloadGroupMeetingReport = async (groupId) => {
    try {
      const { data } = await api.get(`/meetings/group/${groupId}/consolidated-pdf`)
      downloadBase64PDF(data.pdfBase64, data.filename || 'consolidated_meetings.pdf')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Consolidated meeting report not available')
    }
  }

  const downloadStructuredPDF = async (reportType, extraParams = {}) => {
    try {
      const params = new URLSearchParams({ reportType })
      if (selectedYearId) params.set('academicYearId', selectedYearId)
      for (const [k, v] of Object.entries(extraParams)) {
        if (v) params.set(k, v)
      }
      const { data } = await api.get(`/evaluations/reports/pdf?${params.toString()}`)
      downloadBase64PDF(data.pdfBase64, data.filename)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate PDF report')
    }
  }

  const exportCSV = async () => {
    try {
      const params = new URLSearchParams()
      if (isAdmin && selectedYearId) params.set('academicYearId', selectedYearId)
      if (isAdmin) {
        if (resFilters.department.trim()) params.set('department', resFilters.department.trim())
        if (resFilters.className.trim()) params.set('className', resFilters.className.trim())
        if (resFilters.year) params.set('year', resFilters.year)
        if (resFilters.section) params.set('section', resFilters.section)
        if (resFilters.groupId) params.set('groupId', resFilters.groupId)
        if (resFilters.status) params.set('status', resFilters.status)
      }
      const qs = params.toString()
      const res = await api.get(`/evaluations/export/csv${qs ? `?${qs}` : ''}`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }))
      const a = document.createElement('a')
      a.href = url
      a.download = 'evaluations.csv'
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Export failed')
    }
  }

  const exportPDF = async () => {
    try {
      const q = isAdmin && selectedYearId ? `?academicYearId=${selectedYearId}` : ''
      const { data } = await api.get(`/evaluations/export/pdf${q}`)
      downloadBase64PDF(data.pdfBase64, data.filename)
    } catch {
      toast.error('Export failed')
    }
  }

  return (
    <PageLayout>
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1>{isAdmin ? 'Results & Reports' : 'Marks Management'}</h1>
            {isAdmin && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {selectedYear ? `Academic Year: ${selectedYear.name}` : 'All Academic Years'}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={exportCSV} className="btn-secondary flex items-center gap-1.5 text-xs py-2 px-3">
              <FiDownload className="w-3.5 h-3.5" /> CSV
            </button>
            <button onClick={exportPDF} className="btn-secondary flex items-center gap-1.5 text-xs py-2 px-3">
              <FiFileText className="w-3.5 h-3.5" /> Grade Sheet PDF
            </button>
            {isAdmin && selectedYearId && (
              <button
                onClick={() => downloadStructuredPDF('year')}
                className="btn-primary flex items-center gap-1.5 text-xs py-2 px-3"
              >
                <FiFileText className="w-3.5 h-3.5" /> Complete Year PDF
              </button>
            )}
          </div>
        </div>

        {isAdmin && (
          <div className="flex gap-2 border-b border-gray-200 dark:border-gray-800 pb-2">
            <button
              onClick={() => setAdminTab('results')}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${
                adminTab === 'results' ? 'bg-primary-600 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              Results &amp; PDF Reports ({results.length})
            </button>
            <button
              onClick={() => setAdminTab('evaluations')}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${
                adminTab === 'evaluations' ? 'bg-primary-600 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              Evaluations &amp; Overrides ({evaluations.length})
            </button>
            <button
              onClick={() => setAdminTab('grade-config')}
              className={`px-4 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 ${
                adminTab === 'grade-config' ? 'bg-primary-600 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              <FiSliders className="w-4 h-4" /> Grade Configuration
            </button>
          </div>
        )}

        {/* ADMIN RESULTS & REPORTS TAB */}
        {isAdmin && adminTab === 'results' && (
          <div className="space-y-4">
            <div className="card p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <input value={resFilters.department} onChange={(e) => setResFilters({ ...resFilters, department: e.target.value })} placeholder="Dept (CSE)" className="input-field text-xs" />
                <input value={resFilters.className} onChange={(e) => setResFilters({ ...resFilters, className: e.target.value })} placeholder="Class (CS)" className="input-field text-xs" />
                <select value={resFilters.year} onChange={(e) => setResFilters({ ...resFilters, year: e.target.value })} className="input-field text-xs" aria-label="Year">
                  <option value="">All Years (1-4)</option>
                  <option value="1">Year 1</option>
                  <option value="2">Year 2</option>
                  <option value="3">Year 3</option>
                  <option value="4">Year 4</option>
                </select>
                <input type="number" min="1" value={resFilters.section} onChange={(e) => setResFilters({ ...resFilters, section: e.target.value })} placeholder="Section" className="input-field text-xs" />
                <select value={resFilters.groupId} onChange={(e) => setResFilters({ ...resFilters, groupId: e.target.value })} className="input-field text-xs" aria-label="Group">
                  <option value="">All Groups</option>
                  {groups.map((g) => <option key={g._id} value={g._id}>{g.groupName}</option>)}
                </select>
                <select value={resFilters.status} onChange={(e) => setResFilters({ ...resFilters, status: e.target.value })} className="input-field text-xs" aria-label="Evaluation Status">
                  <option value="">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Editable">Editable</option>
                  <option value="Finalized">Finalized</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => downloadStructuredPDF('class', resFilters)}
                  className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1"
                >
                  <FiFileText className="w-3.5 h-3.5" /> Class Grade Sheet PDF
                </button>
                {resFilters.groupId && (
                  <button
                    onClick={() => downloadStructuredPDF('group', { groupId: resFilters.groupId })}
                    className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1"
                  >
                    <FiFileText className="w-3.5 h-3.5" /> Selected Group PDF
                  </button>
                )}
              </div>
            </div>

            {results.length === 0 ? (
              <div className="card text-center py-10 text-sm text-gray-500">No student result records match the selected filters.</div>
            ) : (
              <>
                <div className="card overflow-x-auto hidden md:block p-0">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-gray-400 uppercase">
                        <th className="p-3.5">Student</th>
                        <th className="p-3.5">Enrollment</th>
                        <th className="p-3.5">Group / Project</th>
                        <th className="p-3.5">Guide</th>
                        <th className="p-3.5">Guide Marks</th>
                        <th className="p-3.5">Admin Final</th>
                        <th className="p-3.5">%</th>
                        <th className="p-3.5">Grade</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                      {results.map((r) => (
                        <tr key={r.studentId} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                          <td className="p-3.5 font-medium">{r.studentName}</td>
                          <td className="p-3.5 font-mono">{r.enrollmentNumber}</td>
                          <td className="p-3.5">
                            {r.groupId ? (
                              <Link to={`/admin/groups/${r.groupId}`} className="font-medium text-primary-600 hover:underline">
                                {r.groupName}
                              </Link>
                            ) : (
                              <p className="font-medium">{r.groupName}</p>
                            )}
                            <p className="text-gray-400 truncate max-w-[180px]">{r.projectTitle}</p>
                          </td>
                          <td className="p-3.5">{r.guideName}</td>
                          <td className="p-3.5 text-gray-600 dark:text-gray-300">
                            {r.guideObtainedMarks != null ? `${r.guideObtainedMarks} / ${r.guideMaxMarks}` : 'Pending'}
                          </td>
                          <td className="p-3.5 font-semibold">
                            {r.evaluationStatus === 'Pending' ? 'Pending' : `${r.obtainedMarks} / ${r.maxMarks}`}
                            {r.hasAdminOverride && (
                              <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400">(Overridden)</span>
                            )}
                          </td>
                          <td className="p-3.5">{r.percentage != null ? `${r.percentage}%` : 'Pending'}</td>
                          <td className="p-3.5 font-semibold">{r.grade || '—'}</td>
                          <td className="p-3.5 space-x-1">
                            <span className={r.evaluationStatus === 'Finalized' ? 'badge-approved' : r.evaluationStatus === 'Editable' ? 'badge-info' : 'badge-pending'}>
                              {r.evaluationStatus}
                            </span>
                            {r.isPublished && (
                              <span className="badge-approved">Published</span>
                            )}
                          </td>
                          <td className="p-3.5 text-right space-x-1">
                            <button
                              onClick={() => downloadStructuredPDF('student', { studentId: r.studentId })}
                              className="btn-secondary p-1.5"
                              title="Student Result PDF"
                            >
                              <FiFileText className="w-3.5 h-3.5" />
                            </button>
                            {r.groupId && (
                              <button
                                onClick={() => downloadStructuredPDF('group', { groupId: r.groupId })}
                                className="btn-secondary p-1.5"
                                title="Group Result PDF"
                              >
                                <FiDownload className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 gap-3 md:hidden">
                  {results.map((r) => (
                    <div key={r.studentId} className="card p-4 space-y-2 text-xs">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-semibold text-sm">{r.studentName}</p>
                          <p className="text-gray-400">{r.enrollmentNumber} · {r.groupName}</p>
                        </div>
                        <span className={r.evaluationStatus === 'Finalized' ? 'badge-approved' : 'badge-pending'}>
                          {r.evaluationStatus}
                        </span>
                      </div>
                      <p>
                        Guide Marks: <strong>{r.guideObtainedMarks != null ? `${r.guideObtainedMarks}/${r.guideMaxMarks}` : 'Pending'}</strong>
                        {' · '}
                        Admin Final: <strong>{r.evaluationStatus === 'Pending' ? 'Pending' : `${r.obtainedMarks}/${r.maxMarks} (${r.percentage}%)`}</strong>
                      </p>
                      <button
                        onClick={() => downloadStructuredPDF('student', { studentId: r.studentId })}
                        className="btn-secondary w-full py-1.5 text-xs"
                      >
                        Download Student PDF
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* GROUPS & EVALUATIONS SECTION (TEACHER ALWAYS, ADMIN ON TAB 2) */}
        {(!isAdmin || adminTab === 'evaluations') && (
          <>
            <div className="card">
              <h2 className="mb-4">Groups</h2>
              {loading ? (
                <div className="animate-pulse space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-10 bg-gray-100 rounded" />)}</div>
              ) : (
                <>
                  <div className="overflow-x-auto hidden md:block">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400">
                          <th className="pb-2">Group</th>
                          <th className="pb-2">Project</th>
                          <th className="pb-2">Members</th>
                          <th className="pb-2">Evaluations</th>
                          <th className="pb-2">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                        {groups.map((g) => {
                          const groupEvals = evaluations.filter((ev) => ev.group?._id === g._id)
                          const finalizedCount = groupEvals.filter((ev) => ev.isFinalized).length
                          return (
                            <tr key={g._id}>
                              <td className="py-2.5 font-medium">
                                {isAdmin ? (
                                  <Link to={`/admin/groups/${g._id}`} className="text-primary-600 hover:underline">{g.groupName}</Link>
                                ) : (
                                  g.groupName
                                )}
                              </td>
                              <td className="py-2.5 text-gray-500">{g.projectDetails?.title || '—'}</td>
                              <td className="py-2.5">
                                <span className="font-medium">{g.members?.length || 0}</span>
                                <span className="block text-xs text-gray-400">
                                  {(g.members || []).map((m) => m.name).join(', ')}
                                </span>
                              </td>
                              <td className="py-2.5">
                                <span>{groupEvals.length} milestone(s)</span>
                                {groupEvals.length > 0 && (
                                  <span className="block text-xs text-gray-400">
                                    {finalizedCount}/{groupEvals.length} finalized
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5">
                                <div className="flex flex-wrap gap-1.5">
                                  {!isAdmin && (
                                    <button onClick={() => openMarksModal(g)} className="btn-primary text-xs py-1 px-3 inline-flex items-center gap-1">
                                      <FiPlus className="w-3 h-3" /> Add/Update
                                    </button>
                                  )}
                                  <button
                                    onClick={() => downloadGroupMeetingReport(g._id)}
                                    className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1"
                                    title="Consolidated Meeting Report PDF"
                                  >
                                    <FiFileText className="w-3 h-3" /> Meeting Report
                                  </button>
                                  {isAdmin && (
                                    <Link to={`/admin/groups/${g._id}`} className="btn-secondary text-xs py-1 px-2.5">
                                      Open Group
                                    </Link>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="block md:hidden space-y-3">
                    {groups.map((g) => (
                      <div key={g._id} className="p-4 bg-gray-50 dark:bg-gray-800 rounded-xl text-sm space-y-2">
                        <div className="flex justify-between items-center">
                          <div>
                            <p className="font-semibold">{g.groupName}</p>
                            <p className="text-xs text-gray-400">{g.projectDetails?.title || '—'}</p>
                          </div>
                          {!isAdmin ? (
                            <button onClick={() => openMarksModal(g)} className="btn-primary text-xs py-1.5 px-3">Add</button>
                          ) : (
                            <Link to={`/admin/groups/${g._id}`} className="btn-secondary text-xs py-1.5 px-3">Open</Link>
                          )}
                        </div>
                        <button
                          onClick={() => downloadGroupMeetingReport(g._id)}
                          className="btn-secondary w-full text-xs py-1.5 inline-flex items-center justify-center gap-1"
                        >
                          <FiFileText className="w-3 h-3" /> Consolidated Meeting Report
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="card">
              <h2 className="mb-4">All Evaluations</h2>
              {evaluations.length === 0 ? (
                <p className="text-gray-400 text-sm text-center py-4">No evaluations recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {evaluations.map((ev) => (
                    <div key={ev._id} className="p-3.5 border border-gray-100 dark:border-gray-800 rounded-lg space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-medium text-sm">{ev.group?.groupName}</span>
                          <span className="text-gray-400 text-xs mx-2">·</span>
                          <span className="text-sm text-gray-600 dark:text-gray-300">{ev.milestone}</span>
                          <span className={`ml-2 ${ev.isFinalized ? 'badge-approved' : 'badge-pending'}`}>
                            {ev.isFinalized ? 'Finalized' : 'Draft'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {!ev.isFinalized && (
                            <button onClick={() => handleFinalize(ev._id, true)} className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1">
                              <FiLock className="w-3 h-3" /> Finalize
                            </button>
                          )}
                          {isAdmin && ev.isFinalized && (
                            <button onClick={() => handleFinalize(ev._id, false)} className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1">
                              Reopen
                            </button>
                          )}
                          {isAdmin && ev.isFinalized && (
                            <button
                              onClick={() => handlePublishToggle(ev)}
                              className={`text-xs py-1 px-2.5 rounded-lg border inline-flex items-center gap-1 ${
                                ev.isPublished
                                  ? 'border-amber-300 text-amber-700 dark:text-amber-300'
                                  : 'border-emerald-300 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              <FiCheckCircle className="w-3 h-3" /> {ev.isPublished ? 'Unpublish' : 'Publish'}
                            </button>
                          )}
                          {isAdmin && (
                            <button onClick={() => openOverrideModal(ev)} className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1">
                              <FiEdit2 className="w-3 h-3" /> Admin Override
                            </button>
                          )}
                          {ev.auditHistory?.length > 0 && (
                            <button onClick={() => setAuditModal(ev)} className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1">
                              <FiClock className="w-3 h-3" /> Audit ({ev.auditHistory.length})
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {ev.studentMarks?.map((sm) => (
                          <span key={sm._id} className="text-xs bg-gray-50 dark:bg-gray-800 px-2 py-1 rounded">
                            {sm.student?.name}: <strong>{sm.marks}/{ev.maxMarks}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ADMIN GRADE CONFIGURATION TAB */}
        {isAdmin && adminTab === 'grade-config' && (
          <div className="space-y-4">
            <form onSubmit={handleSaveGradeConfig} className="card space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2>Grading Scale &amp; Max Marks Configuration</h2>
                  <p className="text-xs text-gray-500">
                    Active Version: <strong>v{gradeConfig?.version || 1}</strong> · Updating this scale never alters already-published results.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setGradeForm((prev) => ({
                      ...prev,
                      ranges: [...prev.ranges, { grade: '', minPercentage: 0, maxPercentage: 0, description: '' }],
                    }))
                  }
                  className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1"
                >
                  <FiPlus className="w-3.5 h-3.5" /> Add Grade Row
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Default Max Marks</label>
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    value={gradeForm.maxMarks}
                    onChange={(e) => setGradeForm({ ...gradeForm, maxMarks: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Revision Note (optional)</label>
                  <input
                    value={gradeForm.note}
                    onChange={(e) => setGradeForm({ ...gradeForm, note: e.target.value })}
                    placeholder="e.g. Updated distinction cutoff"
                    className="input-field"
                  />
                </div>
              </div>

              <div className="space-y-2">
                {gradeForm.ranges.map((r, idx) => (
                  <div key={idx} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center bg-gray-50 dark:bg-gray-800/60 p-2.5 rounded-lg">
                    <input
                      value={r.grade}
                      onChange={(e) => {
                        const next = [...gradeForm.ranges]
                        next[idx] = { ...next[idx], grade: e.target.value }
                        setGradeForm({ ...gradeForm, ranges: next })
                      }}
                      placeholder="Grade (A+)"
                      className="input-field text-xs sm:col-span-2"
                      required
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={r.minPercentage}
                      onChange={(e) => {
                        const next = [...gradeForm.ranges]
                        next[idx] = { ...next[idx], minPercentage: e.target.value }
                        setGradeForm({ ...gradeForm, ranges: next })
                      }}
                      placeholder="Min %"
                      className="input-field text-xs sm:col-span-2"
                      required
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={r.maxPercentage}
                      onChange={(e) => {
                        const next = [...gradeForm.ranges]
                        next[idx] = { ...next[idx], maxPercentage: e.target.value }
                        setGradeForm({ ...gradeForm, ranges: next })
                      }}
                      placeholder="Max %"
                      className="input-field text-xs sm:col-span-2"
                      required
                    />
                    <input
                      value={r.description || ''}
                      onChange={(e) => {
                        const next = [...gradeForm.ranges]
                        next[idx] = { ...next[idx], description: e.target.value }
                        setGradeForm({ ...gradeForm, ranges: next })
                      }}
                      placeholder="Description"
                      className="input-field text-xs sm:col-span-5"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setGradeForm((prev) => ({
                          ...prev,
                          ranges: prev.ranges.filter((_, i) => i !== idx),
                        }))
                      }
                      className="btn-secondary p-2 text-red-600 sm:col-span-1 justify-self-end"
                      title="Remove range"
                    >
                      <FiTrash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button type="submit" disabled={savingGradeConfig} className="btn-primary text-sm">
                  {savingGradeConfig ? 'Validating & Saving...' : 'Save Grade Configuration'}
                </button>
              </div>
            </form>

            {gradeConfig?.history?.length > 0 && (
              <div className="card space-y-2">
                <h3>Version History ({gradeConfig.history.length})</h3>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {[...gradeConfig.history].reverse().map((h) => (
                    <div key={h.version} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          v{h.version} · Max Marks: {h.maxMarks} {h.note ? `— ${h.note}` : ''}
                        </p>
                        <p className="text-gray-500">
                          {h.ranges.map((x) => `${x.grade}: ${x.minPercentage}-${x.maxPercentage}%`).join(' | ')}
                        </p>
                      </div>
                      <span className="text-gray-400">{new Date(h.updatedAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Marks Entry Modal */}
      <Modal isOpen={!!marksModal} onClose={() => setMarksModal(null)} title={`Enter Marks — ${marksModal?.groupName}`} size="lg">
        {marksModal && (
          <form onSubmit={handleSubmitMarks} className="space-y-4">
            {!progressLoading && progressInfo && (
              <div className="bg-gray-50 dark:bg-gray-800 p-3 rounded-lg text-xs flex justify-between">
                <span>Progress: <strong>{progressInfo.progress?.progressPercentage || 0}%</strong></span>
                <span>Completed Meetings: <strong>{progressInfo.activity?.completedMeetings || 0}</strong></span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1">Milestone Name *</label>
                <input value={form.milestone} onChange={(e) => setForm({ ...form, milestone: e.target.value })} placeholder="e.g. Mid-Term Review" className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Type</label>
                <select value={form.milestoneType} onChange={(e) => setForm({ ...form, milestoneType: e.target.value })} className="input-field">
                  {MILESTONE_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Max Marks</label>
              <input type="number" value={form.maxMarks} onChange={(e) => setForm({ ...form, maxMarks: e.target.value })} className="input-field w-32" min="1" max="10000" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Marks Entry Mode</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, entryMode: 'group' }))}
                  className={`p-2.5 rounded-lg border text-xs font-medium text-left transition-colors ${
                    form.entryMode === 'group'
                      ? 'border-primary-600 bg-primary-50 dark:bg-primary-950/30 text-primary-700 dark:text-primary-300'
                      : 'border-gray-200 dark:border-gray-700'
                  }`}
                >
                  <p className="font-semibold">Option 1: Entire Group</p>
                  <p className="text-[11px] opacity-75">Apply same marks to all members</p>
                </button>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, entryMode: 'individual' }))}
                  className={`p-2.5 rounded-lg border text-xs font-medium text-left transition-colors ${
                    form.entryMode === 'individual'
                      ? 'border-primary-600 bg-primary-50 dark:bg-primary-950/30 text-primary-700 dark:text-primary-300'
                      : 'border-gray-200 dark:border-gray-700'
                  }`}
                >
                  <p className="font-semibold">Option 2: Individual Members</p>
                  <p className="text-[11px] opacity-75">Enter separate marks per student</p>
                </button>
              </div>
            </div>
            {form.entryMode === 'group' ? (
              <div className="p-3 bg-primary-50/50 dark:bg-primary-950/20 border border-primary-200 dark:border-primary-800 rounded-lg space-y-2">
                <label className="block text-xs font-semibold text-primary-700 dark:text-primary-300">
                  Group-Wide Evaluation Marks (applied to all {form.studentMarks.length} member(s)) *
                </label>
                <input
                  type="number"
                  value={form.groupMarks}
                  onChange={(e) => setForm({ ...form, groupMarks: e.target.value })}
                  placeholder={`0 - ${form.maxMarks}`}
                  className="input-field w-36 text-center"
                  min="0"
                  max={form.maxMarks}
                  required
                />
              </div>
            ) : (
              <div className="space-y-2">
                {form.studentMarks.map((sm, idx) => (
                  <div key={sm.student} className="flex flex-col sm:flex-row sm:items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
                    <div className="flex-1 text-sm font-medium">{sm.name} <span className="text-xs text-gray-400">{sm.enrollment}</span></div>
                    <div className="flex gap-2">
                      <input type="number" value={sm.marks} onChange={(e) => handleMarkChange(idx, 'marks', e.target.value)} placeholder="Marks" className="input-field w-24 text-center" min="0" max={form.maxMarks} required />
                      <input value={sm.remarks} onChange={(e) => handleMarkChange(idx, 'remarks', e.target.value)} placeholder="Remarks" className="input-field flex-1 text-sm" />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <textarea value={form.overallComments} onChange={(e) => setForm({ ...form, overallComments: e.target.value })} rows={2} className="input-field" placeholder="Overall feedback…" />
            <button type="submit" disabled={submitting} className="btn-primary w-full">{submitting ? 'Saving…' : 'Save Marks'}</button>
          </form>
        )}
      </Modal>

      {/* Admin Override Modal */}
      <Modal isOpen={!!overrideModal} onClose={() => setOverrideModal(null)} title={`Admin Marks Override — ${overrideModal?.milestone || ''}`} size="lg">
        {overrideModal && (
          <form onSubmit={handleOverrideSubmit} className="space-y-4 text-sm">
            <div>
              <label className="block font-medium mb-1">Mandatory Correction Reason *</label>
              <input
                value={overrideForm.reason}
                onChange={(e) => setOverrideForm({ ...overrideForm, reason: e.target.value })}
                placeholder="Explain why marks are being corrected"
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
                Entire Group Override
              </button>
              <button
                type="button"
                onClick={() => setOverrideForm((prev) => ({ ...prev, entryMode: 'individual' }))}
                className={`p-2 rounded border text-xs font-medium ${
                  overrideForm.entryMode === 'individual' ? 'border-primary-600 bg-primary-50 dark:bg-primary-950/30' : 'border-gray-200 dark:border-gray-700'
                }`}
              >
                Individual Member Override
              </button>
            </div>
            {overrideForm.entryMode === 'group' ? (
              <div className="p-2.5 bg-gray-50 dark:bg-gray-800 rounded">
                <label className="block text-xs font-medium mb-1">Group-Wide Override Marks (0 - {overrideModal.maxMarks}) *</label>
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
              <button type="button" onClick={() => setOverrideModal(null)} className="btn-secondary text-sm">Cancel</button>
              <button type="submit" disabled={submitting} className="btn-primary text-sm">{submitting ? 'Saving...' : 'Save Override'}</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Audit History Modal */}
      <Modal isOpen={!!auditModal} onClose={() => setAuditModal(null)} title={`Audit History — ${auditModal?.milestone || ''}`}>
        {auditModal && (
          <div className="space-y-3 max-h-80 overflow-y-auto text-xs">
            {auditModal.originalSubmission?.evaluatedBy && (
              <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 space-y-1">
                <p className="font-semibold text-blue-800 dark:text-blue-200">Original Teacher Submission</p>
                <p className="text-gray-600 dark:text-gray-300">
                  By: {auditModal.originalSubmission.evaluatedBy?.name || 'Faculty'} ·{' '}
                  {auditModal.originalSubmission.evaluationDate
                    ? new Date(auditModal.originalSubmission.evaluationDate).toLocaleString()
                    : 'N/A'}
                </p>
                <div className="text-gray-700 dark:text-gray-200">
                  Original Marks:{' '}
                  {(auditModal.originalSubmission.studentMarks || [])
                    .map((m) => `${m.student?.name ? m.student.name + ': ' : ''}${m.marks}/${auditModal.originalSubmission.maxMarks ?? auditModal.maxMarks}`)
                    .join(', ')}
                </div>
              </div>
            )}
            {[...(auditModal.auditHistory || [])].reverse().map((a, i) => (
              <div key={i} className="p-3 rounded-lg border border-gray-100 dark:border-gray-800 space-y-1">
                <p className="font-semibold">Reason: {a.reason}</p>
                <p className="text-gray-500">By: {a.updatedBy?.name || 'Admin'} · {new Date(a.updatedAt).toLocaleString()}</p>
                <p>Finalized: {String(a.previousFinalized)} → {String(a.newFinalized)}</p>
                <div className="text-gray-500">
                  Previous Marks: {(a.previousMarks || []).map((m) => m.marks).join(', ')}
                </div>
                <div className="text-gray-600 dark:text-gray-300">
                  New Marks: {(a.newMarks || []).map((m) => m.marks).join(', ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </PageLayout>
  )
}
