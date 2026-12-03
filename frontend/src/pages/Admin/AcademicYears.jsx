import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import Modal from '../../components/shared/Modal'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAcademicYear } from '../../context/AcademicYearContext'
import { FiCalendar, FiPlus, FiTrash2, FiArrowRight, FiCheckCircle, FiAlertTriangle } from 'react-icons/fi'

const STATUS_BADGES = {
  Active: 'badge-approved',
  Completed: 'badge-info',
  Archived: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
}

const SESSION_OPTIONS = ['2025-26', '2026-27', '2027-28', '2028-29', '2029-30', '2030-31']
const STUDY_YEAR_OPTIONS = ['1', '2', '3', '4']

export default function AcademicYears() {
  const navigate = useNavigate()
  const { academicYears, selectedYearId, selectAcademicYear, refreshAcademicYears, loadingYears } = useAcademicYear()
  const [statusFilter, setStatusFilter] = useState('All')
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedName, setSelectedName] = useState('')
  const [studyYears, setStudyYears] = useState(['1', '2', '3', '4'])
  const [submitting, setSubmitting] = useState(false)
  const [busyId, setBusyId] = useState(null)

  // Permanent deletion modal state
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deletePreview, setDeletePreview] = useState(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [deletingPerm, setDeletingPerm] = useState(false)

  useEffect(() => {
    refreshAcademicYears()
  }, [refreshAcademicYears])

  const existingNames = useMemo(
    () => new Set(academicYears.map((y) => String(y.name || '').trim().toLowerCase())),
    [academicYears]
  )

  const availableOptions = useMemo(
    () => SESSION_OPTIONS.filter((opt) => !existingNames.has(opt.toLowerCase())),
    [existingNames]
  )

  const openCreateModal = () => {
    setSelectedName(availableOptions[0] || '')
    setStudyYears([])
    setModalOpen(true)
  }

  const toggleStudyYear = (y) => {
    setStudyYears((prev) =>
      prev.includes(y) ? prev.filter((x) => x !== y) : [...prev, y].sort()
    )
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!selectedName) return toast.error('No available Academic Year selected')
    if (studyYears.length === 0) return toast.error('Select at least one Study Year')

    setSubmitting(true)
    try {
      const { data } = await api.post('/admin/academic-years', {
        name: selectedName,
        studyYears,
        status: 'Completed',
      })
      toast.success(`Academic Session ${selectedName} created`)
      if (data.academicYear?._id) {
        selectAcademicYear(data.academicYear._id)
      }
      setModalOpen(false)
      await refreshAcademicYears()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create Academic Session')
    } finally {
      setSubmitting(false)
    }
  }

  const handleStatusChange = async (yr, nextStatus) => {
    setBusyId(yr._id)
    try {
      await api.put(`/admin/academic-years/${yr._id}`, { status: nextStatus })
      toast.success(`${yr.name} marked as ${nextStatus}`)
      await refreshAcademicYears()
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to mark ${nextStatus}`)
    } finally {
      setBusyId(null)
    }
  }

  const openDeleteModal = async (yr) => {
    setDeleteTarget(yr)
    setDeletePreview(null)
    setConfirmText('')
    setLoadingPreview(true)
    try {
      const { data } = await api.get(`/admin/academic-years/${yr._id}/delete-preview`)
      setDeletePreview(data.counts)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load deletion preview')
      setDeleteTarget(null)
    } finally {
      setLoadingPreview(false)
    }
  }

  const handlePermanentDelete = async (e) => {
    e.preventDefault()
    if (!deleteTarget) return
    const expected = `DELETE ${deleteTarget.name}`
    if (confirmText.trim() !== expected) {
      return toast.error(`Type "${expected}" to confirm`)
    }
    setDeletingPerm(true)
    try {
      const { data } = await api.delete(`/admin/academic-years/${deleteTarget._id}/permanent`, {
        data: { confirmationText: confirmText.trim() },
      })
      toast.success(data.message || `Academic Session ${deleteTarget.name} permanently deleted`)
      setDeleteTarget(null)
      setDeletePreview(null)
      setConfirmText('')
      await refreshAcademicYears()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Permanent deletion failed')
    } finally {
      setDeletingPerm(false)
    }
  }

  const filtered = academicYears.filter((y) => statusFilter === 'All' || y.status === statusFilter)

  return (
    <PageLayout>
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1>Academic Years</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Manage Academic Sessions and their applicable Study Years.
            </p>
          </div>
          <button onClick={openCreateModal} className="btn-primary flex items-center gap-1.5 text-sm self-start sm:self-auto">
            <FiPlus className="w-4 h-4" /> Create Academic Year
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {['All', 'Active', 'Completed', 'Archived'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        {loadingYears && academicYears.length === 0 ? (
          <div className="card animate-pulse h-40" />
        ) : filtered.length === 0 ? (
          <div className="card text-center py-10 text-sm text-gray-500">
            <FiCalendar className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            No academic sessions found.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((yr) => {
              const isSelected = yr._id === selectedYearId
              const yrStudy = (yr.studyYears?.length ? yr.studyYears : STUDY_YEAR_OPTIONS).map((y) => `Year ${y}`).join(', ')
              return (
                <div
                  key={yr._id}
                  className={`card p-4 flex flex-col justify-between gap-4 ${
                    isSelected ? 'ring-2 ring-primary-500 border-primary-300' : ''
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-base text-gray-900 dark:text-white">{yr.name}</h3>
                      <span className={STATUS_BADGES[yr.status] || 'badge-info'}>{yr.status}</span>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      <span className="text-gray-400">Study Years:</span> {yrStudy}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-gray-100 dark:border-gray-800">
                    <button
                      type="button"
                      onClick={() => { selectAcademicYear(yr._id); navigate(`/admin/academic-years/${yr._id}`) }}
                      className="btn-primary text-xs py-1.5 px-2.5 inline-flex items-center gap-1"
                    >
                      Open <FiArrowRight className="w-3.5 h-3.5" />
                    </button>
                    {yr.status !== 'Active' && (
                      <button
                        type="button"
                        disabled={busyId === yr._id}
                        onClick={() => handleStatusChange(yr, 'Active')}
                        className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300"
                      >
                        <FiCheckCircle className="w-3.5 h-3.5" /> Mark Active
                      </button>
                    )}
                    {yr.status !== 'Completed' && (
                      <button
                        type="button"
                        disabled={busyId === yr._id}
                        onClick={() => handleStatusChange(yr, 'Completed')}
                        className="btn-secondary text-xs py-1.5 px-2.5"
                      >
                        Mark Completed
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === yr._id}
                      onClick={() => openDeleteModal(yr)}
                      className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1 text-red-600 border-red-200 dark:border-red-900/50 ml-auto"
                    >
                      <FiTrash2 className="w-3.5 h-3.5" /> Delete Session &amp; All Data
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Simplified Create Academic Year Modal */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Academic Year">
        {availableOptions.length === 0 ? (
          <div className="space-y-4 text-sm">
            <p className="text-gray-600 dark:text-gray-300">
              All predefined Academic Year options ({SESSION_OPTIONS.join(', ')}) already exist in the system.
            </p>
            <div className="flex justify-end">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary text-sm">
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Academic Year</label>
              <select
                value={selectedName}
                onChange={(e) => setSelectedName(e.target.value)}
                className="input-field"
                required
              >
                {availableOptions.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Applicable Study Years</label>
              <div className="grid grid-cols-2 gap-2">
                {STUDY_YEAR_OPTIONS.map((y) => {
                  const checked = studyYears.includes(y)
                  return (
                    <label
                      key={y}
                      className="flex items-center gap-2 p-2.5 rounded-lg border border-gray-200 dark:border-gray-700 text-sm cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/60"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleStudyYear(y)}
                        className="rounded"
                      />
                      <span>Year {y}</span>
                    </label>
                  )
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary text-sm">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="btn-primary text-sm">
                {submitting ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Permanent Delete Session & All Data Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deletingPerm && setDeleteTarget(null)}
        title={`Delete Session & All Data — ${deleteTarget?.name || ''}`}
      >
        <form onSubmit={handlePermanentDelete} className="space-y-4">
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
            <FiAlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Permanent Deletion Warning</p>
              <p className="mt-0.5">
                This will permanently delete Academic Session <strong>{deleteTarget?.name}</strong> and all exclusive records listed below. Shared user accounts linked to other sessions and global Project Ideas will be preserved.
              </p>
            </div>
          </div>

          {loadingPreview ? (
            <div className="h-24 animate-pulse bg-gray-100 dark:bg-gray-800 rounded-lg" />
          ) : deletePreview && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Classes: <strong>{deletePreview.classes}</strong></div>
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Students: <strong>{deletePreview.students}</strong></div>
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Teachers: <strong>{deletePreview.teachers}</strong></div>
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Groups: <strong>{deletePreview.groups}</strong></div>
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Meetings: <strong>{deletePreview.meetings}</strong></div>
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Submissions: <strong>{deletePreview.submissions}</strong></div>
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Progress: <strong>{deletePreview.progressRecords}</strong></div>
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Evaluations: <strong>{deletePreview.evaluations}</strong></div>
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Reports: <strong>{deletePreview.allocationReports}</strong></div>
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Schedules: <strong>{deletePreview.presentationSchedules}</strong></div>
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Announcements: <strong>{deletePreview.announcements}</strong></div>
              <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Notifications: <strong>{deletePreview.notifications}</strong></div>
              {deletePreview.sharedUsersPreserved > 0 && (
                <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 col-span-2 sm:col-span-3">
                  Shared accounts preserved (other sessions): <strong>{deletePreview.sharedUsersPreserved}</strong>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1">
              Type <strong className="font-mono">DELETE {deleteTarget?.name}</strong> to confirm:
            </label>
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={`DELETE ${deleteTarget?.name || ''}`}
              className="input-field font-mono text-sm"
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={deletingPerm}
              onClick={() => setDeleteTarget(null)}
              className="btn-secondary text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deletingPerm || loadingPreview || confirmText.trim() !== `DELETE ${deleteTarget?.name}`}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deletingPerm ? 'Deleting...' : 'Delete Everything'}
            </button>
          </div>
        </form>
      </Modal>
    </PageLayout>
  )
}
