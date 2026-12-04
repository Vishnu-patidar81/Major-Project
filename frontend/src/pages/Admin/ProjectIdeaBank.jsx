import { useState, useEffect, useCallback } from 'react'
import PageLayout from '../../components/common/PageLayout'
import Modal from '../../components/shared/Modal'
import api from '../../services/api'
import toast from 'react-hot-toast'
import {
  FiPlus, FiEdit2, FiTrash2, FiDownload, FiUploadCloud, FiCheckCircle, FiXCircle, FiAlertTriangle,
} from 'react-icons/fi'

const emptyForm = { problemStatement: '', description: '' }

export default function ProjectIdeaBank() {
  const [ideas, setIdeas] = useState([])
  const [loading, setLoading] = useState(true)

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingIdea, setEditingIdea] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [submitting, setSubmitting] = useState(false)

  // Excel import state
  const [importOpen, setImportOpen] = useState(false)
  const [file, setFile] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewData, setPreviewData] = useState(null)
  const [confirming, setConfirming] = useState(false)

  const fetchIdeas = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/projects/ideas')
      setIdeas(data.ideas || [])
    } catch {
      toast.error('Failed to load project ideas')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchIdeas()
  }, [fetchIdeas])

  const openAdd = () => {
    setEditingIdea(null)
    setForm(emptyForm)
    setModalOpen(true)
  }

  const openEdit = (idea) => {
    setEditingIdea(idea)
    setForm({
      problemStatement: idea.problemStatement || '',
      description: idea.description || '',
    })
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      if (editingIdea) {
        await api.put(`/projects/ideas/${editingIdea._id}`, form)
        toast.success('Project idea updated')
      } else {
        await api.post('/projects/ideas', form)
        toast.success('Project idea added')
      }
      setModalOpen(false)
      fetchIdeas()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save idea')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (idea) => {
    if (!window.confirm(`Delete "${idea.problemStatement}"?`)) return
    try {
      const { data } = await api.delete(`/projects/ideas/${idea._id}`)
      toast.success(data.message || 'Project idea deleted')
      fetchIdeas()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete idea')
    }
  }

  const downloadTemplate = async () => {
    try {
      const res = await api.get('/projects/ideas/template', { responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = 'CollabX_Project_Ideas_Template.xlsx'
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Failed to download template')
    }
  }

  const handlePreviewImport = async (e) => {
    e.preventDefault()
    if (!file) return toast.error('Select an Excel file first')
    setPreviewLoading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const { data } = await api.post('/projects/ideas/import/preview', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setPreviewData(data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to parse Excel file')
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleConfirmImport = async () => {
    if (!previewData?.validRows?.length) return
    setConfirming(true)
    try {
      const { data } = await api.post('/projects/ideas/import/confirm', {
        rows: previewData.validRows,
      })
      toast.success(data.message || 'Ideas imported')
      setImportOpen(false)
      setFile(null)
      setPreviewData(null)
      fetchIdeas()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to confirm import')
    } finally {
      setConfirming(false)
    }
  }

  return (
    <PageLayout>
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1>Project Idea Bank</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Manage project ideas (Problem Statement &amp; Description) for student groups.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => { setFile(null); setPreviewData(null); setImportOpen(true) }}
              className="btn-secondary flex items-center gap-1.5 text-sm"
            >
              <FiUploadCloud className="w-4 h-4" /> Import Excel
            </button>
            <button onClick={openAdd} className="btn-primary flex items-center gap-1.5 text-sm">
              <FiPlus className="w-4 h-4" /> Add Idea
            </button>
          </div>
        </div>

        {loading ? (
          <div className="card animate-pulse h-48" />
        ) : ideas.length === 0 ? (
          <div className="card text-center py-12 text-sm text-gray-500">
            No project ideas added yet. Click <strong>Add Idea</strong> or <strong>Import Excel</strong> to get started.
          </div>
        ) : (
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400 uppercase">
                  <th className="p-4 w-1/3">Problem Statement</th>
                  <th className="p-4">Description</th>
                  <th className="p-4 text-right w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                {ideas.map((idea) => (
                  <tr key={idea._id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                    <td className="p-4 font-semibold align-top">{idea.problemStatement}</td>
                    <td className="p-4 text-xs text-gray-600 dark:text-gray-300 align-top whitespace-pre-line">
                      {idea.description}
                    </td>
                    <td className="p-4 text-right align-top">
                      <div className="flex items-center justify-end gap-1.5">
                        <button onClick={() => openEdit(idea)} className="btn-secondary p-1.5" title="Update Idea">
                          <FiEdit2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDelete(idea)} className="btn-secondary p-1.5 text-red-600" title="Delete Idea">
                          <FiTrash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Idea Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingIdea ? 'Update Project Idea' : 'Add Project Idea'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Problem Statement *</label>
            <input
              value={form.problemStatement}
              onChange={(e) => setForm({ ...form, problemStatement: e.target.value })}
              placeholder="e.g. Smart Campus Parking & Slot Detection"
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Description *</label>
            <textarea
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Include project details and suggested technologies/tech stack students should use."
              className="input-field resize-none"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary text-sm">
              {submitting ? 'Saving...' : editingIdea ? 'Update Idea' : 'Add Idea'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Excel Import Modal */}
      <Modal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Project Ideas via Excel"
        size="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 text-xs">
            <span>Excel template has exact columns: <strong>Problem Statement</strong>, <strong>Description</strong></span>
            <button type="button" onClick={downloadTemplate} className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5">
              <FiDownload className="w-3.5 h-3.5" /> Download Template
            </button>
          </div>

          <form onSubmit={handlePreviewImport} className="flex flex-col sm:flex-row gap-2">
            <input
              type="file"
              accept=".xlsx,.csv,.xls"
              onChange={(e) => { setFile(e.target.files?.[0] || null); setPreviewData(null) }}
              className="input-field text-sm"
            />
            <button type="submit" disabled={!file || previewLoading} className="btn-primary text-sm whitespace-nowrap">
              {previewLoading ? 'Validating...' : 'Preview Rows'}
            </button>
          </form>

          {previewData && (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="p-2 rounded bg-gray-50 dark:bg-gray-800">Total: <strong>{previewData.summary.totalRows}</strong></div>
                <div className="p-2 rounded bg-green-50 dark:bg-green-950/30 text-green-700">Valid: <strong>{previewData.summary.validCount}</strong></div>
                <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-700">Duplicates: <strong>{previewData.summary.duplicateCount}</strong></div>
                <div className="p-2 rounded bg-red-50 dark:bg-red-950/30 text-red-700">Invalid: <strong>{previewData.summary.invalidCount}</strong></div>
              </div>

              <div className="max-h-64 overflow-y-auto border border-gray-100 dark:border-gray-800 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 dark:bg-gray-800 text-left">
                    <tr>
                      <th className="p-2">Row</th>
                      <th className="p-2">Problem Statement</th>
                      <th className="p-2">Description</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {previewData.validRows.map((r) => (
                      <tr key={`v-${r.rowNumber}`} className="bg-green-50/40 dark:bg-green-950/10">
                        <td className="p-2">{r.rowNumber}</td>
                        <td className="p-2 font-medium">{r.problemStatement}</td>
                        <td className="p-2">{r.description}</td>
                        <td className="p-2 text-green-700 inline-flex items-center gap-1"><FiCheckCircle /> Valid</td>
                      </tr>
                    ))}
                    {previewData.duplicateRows.map((r) => (
                      <tr key={`d-${r.rowNumber}`} className="bg-amber-50/40 dark:bg-amber-950/10">
                        <td className="p-2">{r.rowNumber}</td>
                        <td className="p-2">{r.problemStatement}</td>
                        <td className="p-2">{r.description}</td>
                        <td className="p-2 text-amber-700 inline-flex items-center gap-1"><FiAlertTriangle /> {r.reason}</td>
                      </tr>
                    ))}
                    {previewData.invalidRows.map((r) => (
                      <tr key={`i-${r.rowNumber}`} className="bg-red-50/40 dark:bg-red-950/10">
                        <td className="p-2">{r.rowNumber}</td>
                        <td className="p-2">{r.problemStatement || '—'}</td>
                        <td className="p-2">{r.description || '—'}</td>
                        <td className="p-2 text-red-700 inline-flex items-center gap-1"><FiXCircle /> {r.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {previewData.validRows.length > 0 && (
                <div className="flex justify-end">
                  <button type="button" onClick={handleConfirmImport} disabled={confirming} className="btn-primary text-sm">
                    {confirming ? 'Importing...' : `Confirm Import (${previewData.validRows.length})`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>
    </PageLayout>
  )
}
