import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

export function getDashboardPath(user) {
  if (!user) return '/login'
  if (user.mustChangePassword) return '/change-password'
  if (user.role === 'admin') return '/admin/academic-years'
  if (user.role === 'teacher') return '/teacher/dashboard'
  if (user.role === 'guide') return '/guide/dashboard'
  return '/student/dashboard'
}

export default function ProtectedRoute({ allowedRoles, passwordChangeOnly = false }) {
  const { user, loading } = useAuth()

  if (loading) return null

  if (!user) return <Navigate to="/login" replace />

  if (user.mustChangePassword) {
    if (!passwordChangeOnly) {
      return <Navigate to="/change-password" replace />
    }
    return <Outlet />
  }

  if (passwordChangeOnly) {
    return <Navigate to={getDashboardPath(user)} replace />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPath(user)} replace />
  }

  return <Outlet />
}
