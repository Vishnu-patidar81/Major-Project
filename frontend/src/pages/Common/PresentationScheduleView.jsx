import { useState, useEffect } from 'react'
import PageLayout from '../../components/common/PageLayout'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { FiCalendar, FiClock, FiMapPin, FiUsers } from 'react-icons/fi'

export default function PresentationScheduleView() {
  const [schedules, setSchedules] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchMySchedule = async () => {
      try {
        const { data } = await api.get('/presentations/my-schedule')
        setSchedules(data.schedules || [])
      } catch {
        toast.error('Failed to load presentation schedule')
      } finally {
        setLoading(false)
      }
    }
    fetchMySchedule()
  }, [])

  return (
    <PageLayout>
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1>Presentation Schedule</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Published presentation slots scoped to your role and assignments
          </p>
        </div>

        {loading ? (
          <div className="card animate-pulse h-48" />
        ) : schedules.length === 0 ? (
          <div className="card text-center py-12">
            <FiClock className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500">No published presentation schedule available for you yet.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {schedules.map((sch) => (
              <div key={sch._id} className="card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold">{sch.title}</h2>
                    <p className="text-xs text-gray-500">
                      Academic Year: {sch.academicYearRef?.name || 'N/A'} · Version {sch.version}
                    </p>
                  </div>
                  <span className="badge-approved">Published</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(sch.slots || []).map((s, idx) => (
                    <div key={idx} className="p-3.5 rounded-lg border border-gray-100 dark:border-gray-800 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm">{s.group?.groupName || 'Group'}</span>
                        <span className="badge-info">{s.panelName}</span>
                      </div>
                      <p className="text-gray-600 dark:text-gray-300">{s.group?.projectDetails?.title || 'Project Title N/A'}</p>
                      <p className="flex items-center gap-1.5 text-gray-500">
                        <FiCalendar className="w-3.5 h-3.5" /> {s.date} · {s.startTime} – {s.endTime}
                      </p>
                      <p className="flex items-center gap-1.5 text-gray-500">
                        <FiMapPin className="w-3.5 h-3.5" /> Room: {s.room}
                      </p>
                      <p className="flex items-center gap-1.5 text-gray-500">
                        <FiUsers className="w-3.5 h-3.5" /> Panel: {(s.facultyIds || []).map((f) => f.name || f).join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PageLayout>
  )
}
