import { useState, useEffect } from 'react'
import { useSearchParams, useNavigate, Link } from 'react-router-dom'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { FiLock, FiCheckCircle, FiAlertCircle } from 'react-icons/fi'

export default function ActivateAccount() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') || ''

  const [checking, setChecking] = useState(true)
  const [student, setStudent] = useState(null)
  const [error, setError] = useState('')

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [activated, setActivated] = useState(false)

  useEffect(() => {
    if (!token) {
      setError('Missing activation token')
      setChecking(false)
      return
    }
    api.get(`/auth/activate-account/verify?token=${encodeURIComponent(token)}`)
      .then(({ data }) => setStudent(data.student))
      .catch((err) => setError(err.response?.data?.message || 'Activation link is invalid or has expired'))
      .finally(() => setChecking(false))
  }, [token])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (password.length < 6) return toast.error('Password must be at least 6 characters')
    if (password !== confirmPassword) return toast.error('Passwords do not match')

    setSubmitting(true)
    try {
      await api.post('/auth/activate-account', { token, newPassword: password })
      setActivated(true)
      toast.success('Account activated! Redirecting to login...')
      setTimeout(() => navigate('/login'), 1500)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Activation failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-700 to-accent flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 space-y-5">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-primary-50 rounded-xl mb-3">
            <span className="text-primary-700 font-bold">PX</span>
          </div>
          <h1 className="text-xl font-bold text-gray-900">Activate Student Account</h1>
        </div>

        {checking ? (
          <div className="h-24 animate-pulse bg-gray-100 rounded-lg" />
        ) : error ? (
          <div className="text-center space-y-3">
            <FiAlertCircle className="w-10 h-10 text-red-500 mx-auto" />
            <p className="text-sm text-red-600">{error}</p>
            <Link to="/login" className="btn-primary inline-block text-sm">
              Go to Login
            </Link>
          </div>
        ) : activated ? (
          <div className="text-center space-y-3">
            <FiCheckCircle className="w-10 h-10 text-green-500 mx-auto" />
            <p className="text-sm text-green-700 font-medium">Your account is now active. You may log in.</p>
            <Link to="/login" className="btn-primary inline-block text-sm">
              Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="p-3 rounded-lg bg-gray-50 text-xs text-gray-700 space-y-1">
              <p><strong>Student:</strong> {student?.name}</p>
              <p><strong>Enrollment:</strong> {student?.enrollmentNumber}</p>
              <p><strong>Email:</strong> {student?.email}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Set Password</label>
              <div className="relative">
                <FiLock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="input-field pl-10"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Confirm Password</label>
              <input
                type="password"
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                className="input-field"
                required
              />
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
              {submitting ? 'Activating...' : 'Activate Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
