import { useState, useEffect, useCallback } from 'react'
import PageLayout from '../../components/common/PageLayout'
import api from '../../services/api'
import toast from 'react-hot-toast'
import {
  FiUserPlus, FiUploadCloud, FiDownload, FiCheckCircle,
  FiAlertTriangle, FiXCircle, FiUsers
} from 'react-icons/fi'

export default function ManageStudents() {
  const [classes, setClasses] = useState([])
  const [selectedClassId, setSelectedClassId] = useState('')
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)

  const [tab, setTab] = useState('manual') // 'manual' | 'bulk'

  // Manual form
  const [manualForm, setManualForm] = useState({
    name: '',
    enrollmentNumber: '',
    email: '',
    department: '',
    year: '',
    section: '',
  })
  const [manualSubmitting, setManualSubmitting] = useState(false)

  // Bulk import state
  const [file, setFile] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewData, setPreviewData] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [importResult, setImportResult] = useState(null)

  const fetchClassesAndStudents = useCallback(async (classIdToLoad) => {
    setLoading(true)
    try {
      const q = classIdToLoad ? `?academicClassId=${classIdToLoad}` : ''
      const { data } = await api.get(`/teacher/classes${q}`)
      const list = data.classes || []
      setClasses(list)
      if (!classIdToLoad && list.length > 0) {
        const first = list[0]
        const firstId = first._id
        setSelectedClassId(firstId)
        setManualForm((prev) => ({
          ...prev,
          department: first.department || first.name || '',
          year: first.year ? String(first.year) : '',
          section: first.section ? String(first.section) : '',
        }))
        const sRes = await api.get(`/teacher/classes?academicClassId=${firstId}`)
        setStudents(sRes.data.students || [])
      } else {
        setStudents(data.students || [])
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load assigned classes')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchClassesAndStudents('')
  }, [fetchClassesAndStudents])

  const handleClassChange = async (newClassId) => {
    setSelectedClassId(newClassId)
    setPreviewData(null)
    setImportResult(null)
    const clsObj = classes.find((c) => c._id === newClassId)
    if (clsObj) {
      setManualForm((prev) => ({
        ...prev,
        department: clsObj.department || clsObj.name || '',
        year: clsObj.year ? String(clsObj.year) : '',
        section: clsObj.section ? String(clsObj.section) : '',
      }))
    }
    if (newClassId) {
      await fetchClassesAndStudents(newClassId)
    } else {
      setStudents([])
    }
  }

  const handleManualSubmit = async (e) => {
    e.preventDefault()
    if (!selectedClassId && (!manualForm.department || !manualForm.year || !manualForm.section)) {
      return toast.error('Select an authorized class or enter Department, Year, and Section')
    }
    setManualSubmitting(true)
    try {
      await api.post('/teacher/students/manual', {
        ...manualForm,
        academicClassId: selectedClassId || undefined,
      })
      toast.success('Student registered successfully!')
      setManualForm((prev) => ({ ...prev, name: '', enrollmentNumber: '', email: '' }))
      if (selectedClassId) await fetchClassesAndStudents(selectedClassId)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Registration failed')
    } finally {
      setManualSubmitting(false)
    }
  }

  const downloadTemplate = async (format) => {
    try {
      const res = await api.get(`/teacher/students/template?format=${format}`, { responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = format === 'csv' ? 'CollabX_Student_Import_Template.csv' : 'CollabX_Student_Import_Template.xlsx'
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Failed to download template')
    }
  }

  const handlePreview = async (e) => {
    e.preventDefault()
    if (!selectedClassId) return toast.error('Select an authorized class first')
    if (!file) return toast.error('Please select an .xlsx or .csv file')

    setPreviewLoading(true)
    setImportResult(null)
    try {
      const fd = new FormData()
      fd.append('academicClassId', selectedClassId)
      fd.append('file', file)
      const { data } = await api.post('/teacher/students/import/preview', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setPreviewData(data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to validate file')
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleConfirmImport = async () => {
    if (!previewData?.validRows?.length) return
    setConfirming(true)
    try {
      const { data } = await api.post('/teacher/students/import/confirm', {
        academicClassId: selectedClassId,
        rows: previewData.validRows,
      })
      setImportResult(data)
      setPreviewData(null)
      setFile(null)
      toast.success(data.message || 'Students imported')
      await fetchClassesAndStudents(selectedClassId)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Import confirmation failed')
    } finally {
      setConfirming(false)
    }
  }

  const selectedClassObj = classes.find((c) => c._id === selectedClassId)

  return (
    <PageLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1>Manage Students</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Register students manually or bulk import via Excel/CSV into your assigned classes.
            </p>
          </div>

          <div className="sm:w-72">
            <select
              value={selectedClassId}
              onChange={(e) => handleClassChange(e.target.value)}
              className="input-field text-sm"
              aria-label="Select Authorized Class"
            >
              {classes.length === 0 && <option value="">No assigned classes</option>}
              {classes.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}{c.section ? ` (Sec ${c.section})` : ''} — {c.academicYear?.name || ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {classes.length === 0 && !loading ? (
          <div className="card text-center py-12 space-y-2">
            <FiUsers className="w-10 h-10 text-gray-300 mx-auto" />
            <h3>No Assigned Classes</h3>
            <p className="text-sm text-gray-500">
              Contact Admin to assign at least one class to your faculty account before importing students.
            </p>
          </div>
        ) : (
          <>
            {selectedClassObj && (
              <div className="card p-4 bg-primary-50/40 dark:bg-primary-950/20 border-primary-100 dark:border-primary-900/40 text-xs flex flex-wrap gap-4">
                <span><strong>Department:</strong> {selectedClassObj.department || selectedClassObj.name}</span>
                <span><strong>Class:</strong> {selectedClassObj.name}</span>
                {selectedClassObj.year && <span><strong>Year:</strong> {selectedClassObj.year}</span>}
                {selectedClassObj.section && <span><strong>Section:</strong> {selectedClassObj.section}</span>}
                <span><strong>Academic Year:</strong> {selectedClassObj.academicYear?.name || '—'}</span>
              </div>
            )}

            {/* Tabs */}
            <div className="flex gap-2 border-b border-gray-200 dark:border-gray-800 pb-2">
              <button
                onClick={() => setTab('manual')}
                className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 ${
                  tab === 'manual' ? 'bg-primary-600 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <FiUserPlus className="w-4 h-4" /> Manual Registration
              </button>
              <button
                onClick={() => setTab('bulk')}
                className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 ${
                  tab === 'bulk' ? 'bg-primary-600 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <FiUploadCloud className="w-4 h-4" /> Excel / CSV Bulk Import
              </button>
            </div>

            {/* Manual Registration */}
            {tab === 'manual' && (
              <form onSubmit={handleManualSubmit} className="card p-5 space-y-4">
                <h2>Register Single Student</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">Enrollment Number *</label>
                    <input
                      value={manualForm.enrollmentNumber}
                      onChange={(e) => setManualForm({ ...manualForm, enrollmentNumber: e.target.value })}
                      placeholder="0901CS231001"
                      className="input-field uppercase"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Name *</label>
                    <input
                      value={manualForm.name}
                      onChange={(e) => setManualForm({ ...manualForm, name: e.target.value })}
                      placeholder="Mohit Sharma"
                      className="input-field"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Email *</label>
                    <input
                      type="email"
                      value={manualForm.email}
                      onChange={(e) => setManualForm({ ...manualForm, email: e.target.value })}
                      placeholder="mohit@gmail.com"
                      className="input-field"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Department *</label>
                    <input
                      value={manualForm.department}
                      onChange={(e) => setManualForm({ ...manualForm, department: e.target.value })}
                      placeholder="CSE"
                      className="input-field"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Year (1–4) *</label>
                    <select
                      value={manualForm.year}
                      onChange={(e) => setManualForm({ ...manualForm, year: e.target.value })}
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
                      value={manualForm.section}
                      onChange={(e) => setManualForm({ ...manualForm, section: e.target.value })}
                      placeholder="1"
                      className="input-field"
                      required
                    />
                  </div>
                </div>
                <p className="text-xs text-gray-500">
                  Student will sign in using their Enrollment Number and the institution temporary password, and set a personal password on first login.
                </p>
                <button type="submit" disabled={manualSubmitting} className="btn-primary text-sm">
                  {manualSubmitting ? 'Registering...' : 'Register Student'}
                </button>
              </form>
            )}

            {/* Bulk Import */}
            {tab === 'bulk' && (
              <div className="card p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2>Bulk Import Students</h2>
                    <p className="text-xs text-gray-500">Required columns: Enrollment Number, Name, Email, Department, Year, Section</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => downloadTemplate('xlsx')} className="btn-secondary text-xs flex items-center gap-1.5">
                      <FiDownload className="w-3.5 h-3.5" /> .xlsx Template
                    </button>
                    <button type="button" onClick={() => downloadTemplate('csv')} className="btn-secondary text-xs flex items-center gap-1.5">
                      <FiDownload className="w-3.5 h-3.5" /> .csv Template
                    </button>
                  </div>
                </div>

                <form onSubmit={handlePreview} className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                  <input
                    type="file"
                    accept=".xlsx,.csv,.xls"
                    onChange={(e) => { setFile(e.target.files?.[0] || null); setPreviewData(null); setImportResult(null) }}
                    className="input-field text-sm"
                  />
                  <button type="submit" disabled={previewLoading || !file} className="btn-primary text-sm whitespace-nowrap">
                    {previewLoading ? 'Validating...' : 'Validate & Preview'}
                  </button>
                </form>

                {previewData && (
                  <div className="space-y-4 pt-2 border-t border-gray-100 dark:border-gray-800">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs">
                      <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800">
                        <p className="text-gray-400">Total Rows</p>
                        <p className="text-lg font-bold">{previewData.summary.totalRows}</p>
                      </div>
                      <div className="p-3 rounded-lg bg-green-50 dark:bg-green-950/30 text-green-700">
                        <p>Valid</p>
                        <p className="text-lg font-bold">{previewData.summary.validCount}</p>
                      </div>
                      <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-700">
                        <p>Duplicates</p>
                        <p className="text-lg font-bold">{previewData.summary.duplicateCount}</p>
                      </div>
                      <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 text-red-700">
                        <p>Invalid</p>
                        <p className="text-lg font-bold">{previewData.summary.invalidCount}</p>
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-72 border border-gray-100 dark:border-gray-800 rounded-lg">
                      <table className="w-full text-xs">
                        <thead className="bg-gray-50 dark:bg-gray-800 text-left">
                          <tr>
                            <th className="p-2.5">Row</th>
                            <th className="p-2.5">Enrollment Number</th>
                            <th className="p-2.5">Name</th>
                            <th className="p-2.5">Email</th>
                            <th className="p-2.5">Department</th>
                            <th className="p-2.5">Year</th>
                            <th className="p-2.5">Section</th>
                            <th className="p-2.5">Preview Check</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                          {previewData.validRows.map((r) => (
                            <tr key={`v-${r.rowNumber}`} className="bg-green-50/40 dark:bg-green-950/10">
                              <td className="p-2.5">{r.rowNumber}</td>
                              <td className="p-2.5 font-mono">{r.enrollmentNumber}</td>
                              <td className="p-2.5">{r.name}</td>
                              <td className="p-2.5">{r.email}</td>
                              <td className="p-2.5">{r.department}</td>
                              <td className="p-2.5">{r.year}</td>
                              <td className="p-2.5">{r.section}</td>
                              <td className="p-2.5 text-green-700 font-semibold inline-flex items-center gap-1"><FiCheckCircle /> Valid</td>
                            </tr>
                          ))}
                          {previewData.duplicateRows.map((r) => (
                            <tr key={`d-${r.rowNumber}`} className="bg-amber-50/40 dark:bg-amber-950/10">
                              <td className="p-2.5">{r.rowNumber}</td>
                              <td className="p-2.5 font-mono">{r.enrollmentNumber || '—'}</td>
                              <td className="p-2.5">{r.name || '—'}</td>
                              <td className="p-2.5">{r.email || '—'}</td>
                              <td className="p-2.5">{r.department || '—'}</td>
                              <td className="p-2.5">{r.year || '—'}</td>
                              <td className="p-2.5">{r.section || '—'}</td>
                              <td className="p-2.5 text-amber-700">
                                <span className="font-semibold inline-flex items-center gap-1"><FiAlertTriangle /> Duplicate</span>
                                {r.reason ? `: ${r.reason}` : ''}
                              </td>
                            </tr>
                          ))}
                          {previewData.invalidRows.map((r) => (
                            <tr key={`i-${r.rowNumber}`} className="bg-red-50/40 dark:bg-red-950/10">
                              <td className="p-2.5">{r.rowNumber}</td>
                              <td className="p-2.5 font-mono">{r.enrollmentNumber || '—'}</td>
                              <td className="p-2.5">{r.name || '—'}</td>
                              <td className="p-2.5">{r.email || '—'}</td>
                              <td className="p-2.5">{r.department || '—'}</td>
                              <td className="p-2.5">{r.year || '—'}</td>
                              <td className="p-2.5">{r.section || '—'}</td>
                              <td className="p-2.5 text-red-700">
                                <span className="font-semibold inline-flex items-center gap-1"><FiXCircle /> Invalid</span>
                                {r.reason ? `: ${r.reason}` : ''}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {previewData.validRows.length > 0 && (
                      <div className="flex justify-end">
                        <button onClick={handleConfirmImport} disabled={confirming} className="btn-primary text-sm">
                          {confirming ? 'Importing...' : `Confirm & Import ${previewData.validRows.length} Valid Student(s)`}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {importResult && (
                  <div className="p-4 rounded-xl bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 text-sm space-y-1">
                    <p className="font-semibold text-green-800 dark:text-green-300">{importResult.message}</p>
                    <p className="text-xs text-green-700 dark:text-green-400">
                      Imported: {importResult.summary.importedCount} · Skipped: {importResult.summary.skippedCount} · Duplicates: {importResult.summary.duplicateCount} · Invalid: {importResult.summary.invalidCount}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Class Student List */}
            <div className="card p-5 space-y-3">
              <h2>Students in Selected Class ({students.length})</h2>
              {loading ? (
                <div className="h-32 animate-pulse bg-gray-100 dark:bg-gray-800 rounded" />
              ) : students.length === 0 ? (
                <p className="text-sm text-gray-400">No students in this class yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400 uppercase">
                        <th className="pb-2">Enrollment Number</th>
                        <th className="pb-2">Name</th>
                        <th className="pb-2">Email</th>
                        <th className="pb-2">Department</th>
                        <th className="pb-2">Year</th>
                        <th className="pb-2">Section</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                      {students.map((s) => (
                        <tr key={s._id}>
                          <td className="py-2.5 text-xs font-mono">{s.enrollmentNumber}</td>
                          <td className="py-2.5 font-medium">{s.name}</td>
                          <td className="py-2.5 text-xs text-gray-500">{s.email}</td>
                          <td className="py-2.5 text-xs">{s.department || '—'}</td>
                          <td className="py-2.5 text-xs">{s.year || '—'}</td>
                          <td className="py-2.5 text-xs">{s.section || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </PageLayout>
  )
}
