import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { getDashboardPath } from '../../components/common/ProtectedRoute'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { FiMail, FiHash, FiLock, FiEye, FiEyeOff } from 'react-icons/fi'

export default function Login() {
  const [loginMode, setLoginMode] = useState('student') // 'student' | 'faculty'
  const [form, setForm] = useState({ enrollmentNumber: '', email: '', password: '' })
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleChange = (e) => {
    setErrorMsg('')
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleModeSwitch = (mode) => {
    setLoginMode(mode)
    setErrorMsg('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    if (!form.password) {
      const msg = 'Password is required'
      setErrorMsg(msg)
      return toast.error(msg)
    }

    let payload
    if (loginMode === 'student') {
      const normalizedEnr = form.enrollmentNumber.trim().toUpperCase()
      if (!normalizedEnr) {
        const msg = 'Enrollment number is required'
        setErrorMsg(msg)
        return toast.error(msg)
      }
      if (/\s/.test(normalizedEnr)) {
        const msg = 'Enrollment number cannot contain internal spaces'
        setErrorMsg(msg)
        return toast.error(msg)
      }
      payload = { enrollmentNumber: normalizedEnr, password: form.password }
    } else {
      const normalizedEmail = form.email.trim().toLowerCase()
      if (!normalizedEmail) {
        const msg = 'Registered email is required'
        setErrorMsg(msg)
        return toast.error(msg)
      }
      payload = { email: normalizedEmail, password: form.password }
    }

    setLoading(true)
    try {
      const { data } = await api.post('/auth/login', payload)
      login(data.user, data.token)

      if (data.mustChangePassword || data.user?.mustChangePassword) {
        toast('Please set a new password before continuing.', { icon: '🔐' })
        navigate('/change-password', { replace: true })
        return
      }

      toast.success(`Welcome back, ${data.user.name}!`)
      navigate(getDashboardPath(data.user), { replace: true })
    } catch (err) {
      const msg = err.response?.data?.message || 'Login failed'
      setErrorMsg(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-700 to-accent flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6 sm:mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 bg-white rounded-2xl shadow-lg mb-3 sm:mb-4">
            <span className="text-primary-700 font-bold text-lg sm:text-xl">CX</span>
          </div>
          <h1 className="text-white text-2xl font-bold">CollabX</h1>
          <p className="text-primary-200 text-xs sm:text-sm mt-1">Collaborative Academic Project Management System</p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-5 sm:p-8">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Sign In</h2>

          {/* Role Identifier Switch */}
          <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => handleModeSwitch('student')}
              className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                loginMode === 'student'
                  ? 'bg-white text-primary-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              Student
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('faculty')}
              className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                loginMode === 'faculty'
                  ? 'bg-white text-primary-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              Teacher / Guide / Admin
            </button>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 break-words">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {loginMode === 'student' ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Enrollment Number
                </label>
                <div className="relative">
                  <FiHash className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <input
                    type="text"
                    name="enrollmentNumber"
                    value={form.enrollmentNumber}
                    onChange={handleChange}
                    placeholder="e.g. 0818CS231222"
                    autoComplete="username"
                    className="input-field pl-10 uppercase"
                    required
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Registered Email
                </label>
                <div className="relative">
                  <FiMail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <input
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="you@institution.edu"
                    autoComplete="username"
                    className="input-field pl-10"
                    required
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
              <div className="relative">
                <FiLock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type={showPass ? 'text' : 'password'}
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="input-field pl-10 pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPass ? <FiEyeOff className="w-4 h-4" /> : <FiEye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end">
              <Link to="/forgot-password" className="text-xs text-primary-600 hover:underline">
                Forgot password?
              </Link>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-xs text-gray-500 mt-5 leading-relaxed">
            Student accounts are created by your assigned Teacher. Faculty accounts are created by Admin.
          </p>
        </div>
      </div>
    </div>
  )
}
