import { Link } from 'react-router-dom'
import PageLayout from '../../components/common/PageLayout'
import { useAcademicYear } from '../../context/AcademicYearContext'
import { FiArrowLeft, FiClock } from 'react-icons/fi'

export default function PresentationPlaceholder() {
  const { selectedYearId, selectedYear } = useAcademicYear()

  return (
    <PageLayout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <Link
            to={selectedYearId ? `/admin/academic-years/${selectedYearId}` : '/admin/academic-years'}
            className="btn-secondary p-2"
            title="Back to Year Dashboard"
          >
            <FiArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1>Presentation Scheduler</h1>
            {selectedYear && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Academic Year: {selectedYear.name}
              </p>
            )}
          </div>
        </div>

        <div className="card text-center py-12 space-y-3">
          <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 flex items-center justify-center mx-auto">
            <FiClock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold">Scheduled for Dedicated Phase</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto">
            Automatic presentation slot generation, conflict detection, and schedule publishing will be implemented in the dedicated Presentation Scheduler phase.
          </p>
          <div className="pt-2">
            <Link
              to={selectedYearId ? `/admin/academic-years/${selectedYearId}` : '/admin/academic-years'}
              className="btn-primary inline-block text-sm"
            >
              Return to Dashboard
            </Link>
          </div>
        </div>
      </div>
    </PageLayout>
  )
}
