import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import Modal from '../../components/shared/Modal'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { useAcademicYear } from '../../context/AcademicYearContext'
import {
  FiArrowLeft, FiCalendar, FiClock, FiPlus, FiTrash2, FiEdit2,
  FiCheckCircle, FiAlertTriangle, FiSend, FiRefreshCw
} from 'react-icons/fi'

export default function PresentationScheduler() {
  const { selectedYearId, selectedYear, academicYears } = useAcademicYear()
  const [yearId, setYearId] = useState(selectedYearId || '')
  const [facultyList, setFacultyList] = useState([])
  const [schedules, setSchedules] = useState([])
  const [activeSchedule, setActiveSchedule] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  // Explicit admin configuration state (no assumed values)
  const [title, setTitle] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [dailyStartTime, setDailyStartTime] = useState('09:00')
  const [dailyEndTime, setDailyEndTime] = useState('17:00')
  const [durationMinutes, setDurationMinutes] = useState('')
  const [bufferMinutes, setBufferMinutes] = useState('0')

  const [roomInput, setRoomInput] = useState('')
  const [rooms, setRooms] = useState([])

  const [breakDraft, setBreakDraft] = useState({ startTime: '13:00', endTime: '14:00', label: 'Lunch Break' })
  const [breakWindows, setBreakWindows] = useState([])

  const [panelDraft, setPanelDraft] = useState({ name: '', facultyIds: [] })
  const [panels, setPanels] = useState([])

  const [facultyAvailability, setFacultyAvailability] = useState([])
  const [availDraft, setAvailDraft] = useState({ facultyId: '', dateInput: '', blockStart: '', blockEnd: '' })

  // Modals
  const [editSlotModal, setEditSlotModal] = useState(null) // { index, slot }
  const [slotForm, setSlotForm] = useState({ date: '', startTime: '', endTime: '', room: '', panelName: '' })
  const [historyModal, setHistoryModal] = useState(false)

  useEffect(() => {
    if (selectedYearId && !yearId) setYearId(selectedYearId)
  }, [selectedYearId, yearId])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [facRes, schRes] = await Promise.allSettled([
        api.get('/guides/available'),
        api.get(`/presentations${yearId ? `?academicYearId=${yearId}` : ''}`)
      ])
      if (facRes.status === 'fulfilled') {
        setFacultyList(facRes.value.data.guides || facRes.value.data.faculty || [])
      }
      if (schRes.status === 'fulfilled') {
        const list = schRes.value.data.schedules || []
        setSchedules(list)
        if (list.length > 0) {
          selectSchedule(list[0])
        } else {
          setActiveSchedule(null)
        }
      }
    } finally {
      setLoading(false)
    }
  }, [yearId])

  useEffect(() => {
    loadData()
  }, [loadData])

  const selectSchedule = (sch) => {
    setActiveSchedule(sch)
    if (!sch?.config) return
    setTitle(sch.title || '')
    setStartDate(sch.config.startDate || '')
    setEndDate(sch.config.endDate || '')
    setDailyStartTime(sch.config.dailyStartTime || '09:00')
    setDailyEndTime(sch.config.dailyEndTime || '17:00')
    setDurationMinutes(String(sch.config.durationMinutes ?? ''))
    setBufferMinutes(String(sch.config.bufferMinutes ?? 0))
    setRooms(sch.config.rooms || [])
    setBreakWindows(sch.config.breakWindows || [])
    setPanels(
      (sch.config.panels || []).map((p) => ({
        name: p.name,
        facultyIds: (p.facultyIds || []).map((f) => (f._id ? f._id : f)),
      }))
    )
    setFacultyAvailability(
      (sch.config.facultyAvailability || []).map((fa) => ({
        facultyId: fa.facultyId?._id || fa.facultyId,
        availableDates: fa.availableDates || [],
        blockedWindows: fa.blockedWindows || [],
      }))
    )
  }

  const addRoom = () => {
    const r = roomInput.trim()
    if (!r) return
    if (rooms.some((x) => x.toLowerCase() === r.toLowerCase())) return toast.error('Duplicate room')
    setRooms([...rooms, r])
    setRoomInput('')
  }

  const addBreak = () => {
    if (!breakDraft.startTime || !breakDraft.endTime) return
    setBreakWindows([...breakWindows, { ...breakDraft }])
  }

  const togglePanelFaculty = (fid) => {
    setPanelDraft((prev) => ({
      ...prev,
      facultyIds: prev.facultyIds.includes(fid)
        ? prev.facultyIds.filter((x) => x !== fid)
        : [...prev.facultyIds, fid],
    }))
  }

  const addPanel = () => {
    if (!panelDraft.name.trim()) return toast.error('Panel name is required')
    if (panelDraft.facultyIds.length === 0) return toast.error('Select at least one faculty member')
    setPanels([...panels, { name: panelDraft.name.trim(), facultyIds: panelDraft.facultyIds }])
    setPanelDraft({ name: '', facultyIds: [] })
  }

  const addAvailableDate = () => {
    if (!availDraft.facultyId || !availDraft.dateInput) return toast.error('Select faculty and date')
    setFacultyAvailability((prev) => {
      const idx = prev.findIndex((x) => x.facultyId === availDraft.facultyId)
      if (idx === -1) {
        return [...prev, { facultyId: availDraft.facultyId, availableDates: [availDraft.dateInput], blockedWindows: [] }]
      }
      const next = [...prev]
      if (!next[idx].availableDates.includes(availDraft.dateInput)) {
        next[idx] = { ...next[idx], availableDates: [...next[idx].availableDates, availDraft.dateInput] }
      }
      return next
    })
  }

  const addBlockedWindow = () => {
    if (!availDraft.facultyId || !availDraft.dateInput || !availDraft.blockStart || !availDraft.blockEnd) {
      return toast.error('Select faculty, date, and blocked start/end time')
    }
    setFacultyAvailability((prev) => {
      const idx = prev.findIndex((x) => x.facultyId === availDraft.facultyId)
      const win = { date: availDraft.dateInput, startTime: availDraft.blockStart, endTime: availDraft.blockEnd }
      if (idx === -1) {
        return [...prev, { facultyId: availDraft.facultyId, availableDates: [], blockedWindows: [win] }]
      }
      const next = [...prev]
      next[idx] = { ...next[idx], blockedWindows: [...(next[idx].blockedWindows || []), win] }
      return next
    })
  }

  const buildConfigPayload = () => ({
    academicYearId: yearId,
    title: title.trim() || undefined,
    config: {
      startDate,
      endDate,
      dailyStartTime,
      dailyEndTime,
      durationMinutes: Number(durationMinutes),
      bufferMinutes: Number(bufferMinutes || 0),
      breakWindows,
      rooms,
      panels,
      facultyAvailability,
    },
  })

  const handleGenerate = async (regenerateExisting = false) => {
    if (!yearId) return toast.error('Select an Academic Year')
    if (!startDate || !endDate || !durationMinutes) {
      return toast.error('Start date, end date, and duration are required')
    }
    setSubmitting(true)
    try {
      const payload = buildConfigPayload()
      if (regenerateExisting && activeSchedule?._id) payload.scheduleId = activeSchedule._id
      const { data } = await api.post('/presentations/generate', payload)
      toast.success('Schedule preview generated!')
      setActiveSchedule(data.schedule)
      loadData()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate schedule')
    } finally {
      setSubmitting(false)
    }
  }

  const openEditSlot = (slot, index) => {
    setEditSlotModal({ slot, index })
    setSlotForm({
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      room: slot.room,
      panelName: slot.panelName,
    })
  }

  const handleSaveSlot = async (e) => {
    e.preventDefault()
    if (!activeSchedule || !editSlotModal) return
    setSubmitting(true)
    try {
      const { data } = await api.put(`/presentations/${activeSchedule._id}/slots/${editSlotModal.index}`, {
        ...slotForm,
        expectedVersion: activeSchedule.version,
        expectedDocVersion: activeSchedule.__v,
      })
      toast.success('Slot updated and schedule revalidated!')
      setActiveSchedule(data.schedule)
      setEditSlotModal(null)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Slot update rejected due to conflict')
    } finally {
      setSubmitting(false)
    }
  }

  const handlePublish = async () => {
    if (!activeSchedule) return
    setSubmitting(true)
    try {
      const { data } = await api.post(`/presentations/${activeSchedule._id}/publish`)
      toast.success(`Schedule published! (${data.notificationsSent} notifications sent)`)
      setActiveSchedule(data.schedule)
      loadData()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot publish schedule')
    } finally {
      setSubmitting(false)
    }
  }

  const getFacultyName = (fid) => facultyList.find((f) => f._id === fid)?.name || fid

  return (
    <PageLayout>
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to={selectedYearId ? `/admin/academic-years/${selectedYearId}` : '/admin/academic-years'}
              className="btn-secondary p-2"
            >
              <FiArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1>Presentation Scheduler</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {selectedYear ? `Academic Year: ${selectedYear.name}` : 'Configure, preview, adjust, and publish presentation slots'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={yearId}
              onChange={(e) => setYearId(e.target.value)}
              className="input-field w-48 text-sm"
            >
              <option value="">Select Academic Year</option>
              {(academicYears || []).map((y) => (
                <option key={y._id} value={y._id}>{y.name}</option>
              ))}
            </select>
            {activeSchedule && (
              <button onClick={() => setHistoryModal(true)} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1">
                <FiClock className="w-3.5 h-3.5" /> History (v{activeSchedule.version})
              </button>
            )}
          </div>
        </div>

        {/* Configuration Card */}
        <div className="card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Schedule Configuration</h2>
            {schedules.length > 0 && (
              <select
                value={activeSchedule?._id || ''}
                onChange={(e) => {
                  const found = schedules.find((s) => s._id === e.target.value)
                  if (found) selectSchedule(found)
                }}
                className="input-field w-64 text-xs"
              >
                {schedules.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.title} (v{s.version} · {s.status})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-sm">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Schedule Title</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Final Viva 2025-26" className="input-field" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Start Date *</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input-field" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">End Date *</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input-field" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Daily Start *</label>
              <input type="time" value={dailyStartTime} onChange={(e) => setDailyStartTime(e.target.value)} className="input-field" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Daily End *</label>
              <input type="time" value={dailyEndTime} onChange={(e) => setDailyEndTime(e.target.value)} className="input-field" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Duration (mins) *</label>
              <input type="number" min="1" value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} placeholder="20" className="input-field" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Buffer (mins)</label>
              <input type="number" min="0" value={bufferMinutes} onChange={(e) => setBufferMinutes(e.target.value)} className="input-field" />
            </div>
          </div>

          {/* Rooms & Breaks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-100 dark:border-gray-800">
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase text-gray-500">Rooms *</label>
              <div className="flex gap-2">
                <input value={roomInput} onChange={(e) => setRoomInput(e.target.value)} placeholder="e.g. Room 301" className="input-field text-sm" />
                <button type="button" onClick={addRoom} className="btn-secondary text-xs px-3 inline-flex items-center gap-1">
                  <FiPlus /> Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {rooms.map((r, i) => (
                  <span key={i} className="text-xs bg-gray-100 dark:bg-gray-800 px-2.5 py-1 rounded inline-flex items-center gap-1.5">
                    {r}
                    <button type="button" onClick={() => setRooms(rooms.filter((_, idx) => idx !== i))} className="text-red-500">
                      <FiTrash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase text-gray-500">Break Windows</label>
              <div className="flex flex-wrap gap-2">
                <input type="time" value={breakDraft.startTime} onChange={(e) => setBreakDraft({ ...breakDraft, startTime: e.target.value })} className="input-field w-28 text-xs" />
                <input type="time" value={breakDraft.endTime} onChange={(e) => setBreakDraft({ ...breakDraft, endTime: e.target.value })} className="input-field w-28 text-xs" />
                <input value={breakDraft.label} onChange={(e) => setBreakDraft({ ...breakDraft, label: e.target.value })} placeholder="Label" className="input-field flex-1 text-xs" />
                <button type="button" onClick={addBreak} className="btn-secondary text-xs px-3">Add</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {breakWindows.map((bw, i) => (
                  <span key={i} className="text-xs bg-yellow-50 dark:bg-yellow-900/20 text-yellow-800 dark:text-yellow-300 px-2.5 py-1 rounded inline-flex items-center gap-1.5">
                    {bw.label}: {bw.startTime}-{bw.endTime}
                    <button type="button" onClick={() => setBreakWindows(breakWindows.filter((_, idx) => idx !== i))} className="text-red-500">
                      <FiTrash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Panels & Explicit Faculty Availability */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-100 dark:border-gray-800">
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase text-gray-500">Faculty Panels *</label>
              <div className="flex gap-2">
                <input value={panelDraft.name} onChange={(e) => setPanelDraft({ ...panelDraft, name: e.target.value })} placeholder="Panel A" className="input-field text-sm" />
                <button type="button" onClick={addPanel} className="btn-secondary text-xs px-3 inline-flex items-center gap-1">
                  <FiPlus /> Add Panel
                </button>
              </div>
              <div className="max-h-28 overflow-y-auto border border-gray-100 dark:border-gray-800 rounded p-2 grid grid-cols-2 gap-1 text-xs">
                {facultyList.map((f) => (
                  <label key={f._id} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={panelDraft.facultyIds.includes(f._id)}
                      onChange={() => togglePanelFaculty(f._id)}
                    />
                    <span className="truncate">{f.name}</span>
                  </label>
                ))}
              </div>
              <div className="space-y-1">
                {panels.map((p, i) => (
                  <div key={i} className="text-xs bg-gray-50 dark:bg-gray-800 p-2 rounded flex items-center justify-between">
                    <span><strong>{p.name}:</strong> {p.facultyIds.map(getFacultyName).join(', ')}</span>
                    <button type="button" onClick={() => setPanels(panels.filter((_, idx) => idx !== i))} className="text-red-500">
                      <FiTrash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase text-gray-500">Explicit Faculty Availability *</label>
              <div className="flex flex-wrap gap-2">
                <select value={availDraft.facultyId} onChange={(e) => setAvailDraft({ ...availDraft, facultyId: e.target.value })} className="input-field flex-1 text-xs">
                  <option value="">Select Faculty</option>
                  {facultyList.map((f) => <option key={f._id} value={f._id}>{f.name}</option>)}
                </select>
                <input type="date" value={availDraft.dateInput} onChange={(e) => setAvailDraft({ ...availDraft, dateInput: e.target.value })} className="input-field w-36 text-xs" />
                <button type="button" onClick={addAvailableDate} className="btn-secondary text-xs px-2.5">+ Avail Date</button>
              </div>
              <div className="flex flex-wrap gap-2">
                <input type="time" value={availDraft.blockStart} onChange={(e) => setAvailDraft({ ...availDraft, blockStart: e.target.value })} className="input-field w-28 text-xs" />
                <input type="time" value={availDraft.blockEnd} onChange={(e) => setAvailDraft({ ...availDraft, blockEnd: e.target.value })} className="input-field w-28 text-xs" />
                <button type="button" onClick={addBlockedWindow} className="btn-secondary text-xs px-2.5">+ Block Window</button>
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1">
                {facultyAvailability.map((fa, i) => (
                  <div key={i} className="text-xs bg-gray-50 dark:bg-gray-800 p-2 rounded flex items-center justify-between gap-2">
                    <div>
                      <strong>{getFacultyName(fa.facultyId)}:</strong>{' '}
                      Dates [{fa.availableDates.join(', ') || 'None'}]
                      {fa.blockedWindows?.length > 0 && ` | Blocked: ${fa.blockedWindows.map((b) => `${b.date} ${b.startTime}-${b.endTime}`).join(', ')}`}
                    </div>
                    <button type="button" onClick={() => setFacultyAvailability(facultyAvailability.filter((_, idx) => idx !== i))} className="text-red-500">
                      <FiTrash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button onClick={() => handleGenerate(false)} disabled={submitting} className="btn-primary text-sm inline-flex items-center gap-1.5">
              <FiCalendar className="w-4 h-4" /> Generate New Preview
            </button>
            {activeSchedule && (
              <button onClick={() => handleGenerate(true)} disabled={submitting} className="btn-secondary text-sm inline-flex items-center gap-1.5">
                <FiRefreshCw className="w-4 h-4" /> Regenerate Current
              </button>
            )}
            {activeSchedule && (
              <button
                onClick={handlePublish}
                disabled={submitting || (activeSchedule.conflicts?.length || 0) > 0 || (activeSchedule.slots?.length || 0) === 0}
                className="btn-success text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <FiSend className="w-4 h-4" /> Publish Schedule (v{activeSchedule.version})
              </button>
            )}
          </div>
        </div>

        {/* Active Schedule Preview / Results */}
        {!loading && activeSchedule && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold">{activeSchedule.title}</h2>
                <span className={activeSchedule.status === 'published' ? 'badge-approved' : 'badge-pending'}>
                  {activeSchedule.status} · v{activeSchedule.version}
                </span>
              </div>
              <span className="text-xs text-gray-500">
                Scheduled: {activeSchedule.slots?.length || 0} | Unscheduled: {activeSchedule.unscheduledGroups?.length || 0}
              </span>
            </div>

            {activeSchedule.conflicts?.length > 0 && (
              <div className="card border border-red-200 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-xs space-y-1">
                <p className="font-semibold flex items-center gap-1"><FiAlertTriangle /> Unresolved Conflicts ({activeSchedule.conflicts.length})</p>
                {activeSchedule.conflicts.map((c, i) => <p key={i}>• {c.message}</p>)}
              </div>
            )}

            <div className="card overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 text-left text-xs text-gray-400 uppercase">
                    <th className="p-3">Date & Time</th>
                    <th className="p-3">Group</th>
                    <th className="p-3">Project</th>
                    <th className="p-3">Room</th>
                    <th className="p-3">Panel & Faculty</th>
                    <th className="p-3 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                  {(activeSchedule.slots || []).map((s, idx) => (
                    <tr key={idx}>
                      <td className="p-3 text-xs">
                        <p className="font-medium">{s.date}</p>
                        <p className="text-gray-500">{s.startTime} – {s.endTime}</p>
                      </td>
                      <td className="p-3 text-xs font-medium">{s.group?.groupName || '—'}</td>
                      <td className="p-3 text-xs">{s.group?.projectDetails?.title || '—'}</td>
                      <td className="p-3 text-xs">{s.room}</td>
                      <td className="p-3 text-xs">
                        <p className="font-medium">{s.panelName}</p>
                        <p className="text-gray-500">{(s.facultyIds || []).map((f) => f.name || f).join(', ')}</p>
                      </td>
                      <td className="p-3 text-right">
                        <button onClick={() => openEditSlot(s, idx)} className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1">
                          <FiEdit2 className="w-3 h-3" /> Adjust
                        </button>
                      </td>
                    </tr>
                  ))}
                  {(activeSchedule.slots || []).length === 0 && (
                    <tr><td colSpan="6" className="p-6 text-center text-xs text-gray-400">No slots assigned yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {activeSchedule.unscheduledGroups?.length > 0 && (
              <div className="card space-y-2">
                <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-400">Unscheduled Groups ({activeSchedule.unscheduledGroups.length})</h3>
                <div className="space-y-1.5 text-xs">
                  {activeSchedule.unscheduledGroups.map((ug, i) => (
                    <div key={i} className="p-2 rounded bg-amber-50 dark:bg-amber-900/20 flex justify-between gap-2">
                      <span className="font-medium">{ug.groupName || ug.group?.groupName || 'Group'}</span>
                      <span className="text-gray-600 dark:text-gray-300">{ug.reason}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit Slot Modal */}
      <Modal isOpen={!!editSlotModal} onClose={() => setEditSlotModal(null)} title={`Adjust Slot — ${editSlotModal?.slot?.group?.groupName || ''}`}>
        {editSlotModal && (
          <form onSubmit={handleSaveSlot} className="space-y-3 text-sm">
            <div>
              <label className="block text-xs font-medium mb-1">Date</label>
              <input type="date" value={slotForm.date} onChange={(e) => setSlotForm({ ...slotForm, date: e.target.value })} className="input-field" required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Start Time</label>
                <input type="time" value={slotForm.startTime} onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })} className="input-field" required />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">End Time</label>
                <input type="time" value={slotForm.endTime} onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })} className="input-field" required />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Room</label>
              <select value={slotForm.room} onChange={(e) => setSlotForm({ ...slotForm, room: e.target.value })} className="input-field" required>
                {rooms.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Panel</label>
              <select value={slotForm.panelName} onChange={(e) => setSlotForm({ ...slotForm, panelName: e.target.value })} className="input-field" required>
                {panels.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditSlotModal(null)} className="btn-secondary text-xs">Cancel</button>
              <button type="submit" disabled={submitting} className="btn-primary text-xs inline-flex items-center gap-1">
                <FiCheckCircle /> Validate & Save
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Version History Modal */}
      <Modal isOpen={historyModal} onClose={() => setHistoryModal(false)} title="Schedule Version History">
        <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
          {[...(activeSchedule?.history || [])].reverse().map((h, i) => (
            <div key={i} className="p-3 rounded border border-gray-100 dark:border-gray-800 space-y-1">
              <p className="font-semibold">Version {h.version} — {h.action}</p>
              <p className="text-gray-500">{new Date(h.timestamp).toLocaleString()}</p>
              <p>Slots: {h.slots?.length || 0} | Unscheduled: {h.unscheduledGroups?.length || 0}</p>
            </div>
          ))}
        </div>
      </Modal>
    </PageLayout>
  )
}
