import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { getDashboardPath } from '../../components/common/ProtectedRoute'
import toast from 'react-hot-toast'
import { FiUser, FiMail, FiLock, FiShield } from 'react-icons/fi'

export default function Register() {
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    facultyId: '',
    adminSetupKey: '',
  })
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (form.password !== form.confirmPassword) return toast.error('Passwords do not match')
    if (form.password.length < 6) return toast.error('Password must be at least 6 characters')

    setLoading(true)
    try {
      const { data } = await api.post('/auth/register', {
        ...form,
        role: 'admin',
      })
      login(data.user, data.token)
      toast.success('Admin setup complete!')
      navigate(getDashboardPath(data.user), { replace: true })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Admin setup failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-700 to-accent flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-5 sm:p-8 space-y-5">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center mx-auto">
            <FiShield className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-gray-900">Admin System Setup</h1>
          <p className="text-xs text-gray-500">
            Public Student, Teacher, and Guide registration is disabled. Students are registered by Teachers, and Faculty accounts are created by Admin.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Admin Name</label>
            <div className="relative">
              <FiUser className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input name="name" value={form.name} onChange={handleChange} placeholder="Full name" className="input-field pl-9" required />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Admin Email</label>
            <div className="relative">
              <FiMail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input type="email" name="email" value={form.email} onChange={handleChange} placeholder="admin@institution.edu" className="input-field pl-9" required />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Faculty ID</label>
              <input name="facultyId" value={form.facultyId} onChange={handleChange} placeholder="ADM001" className="input-field" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Admin Setup Key</label>
              <input type="password" name="adminSetupKey" value={form.adminSetupKey} onChange={handleChange} placeholder="Setup key" className="input-field" required />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Password</label>
            <div className="relative">
              <FiLock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input type="password" name="password" value={form.password} onChange={handleChange} placeholder="Min 6 characters" minLength={6} className="input-field pl-9" required />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Confirm Password</label>
            <input type="password" name="confirmPassword" value={form.confirmPassword} onChange={handleChange} placeholder="Confirm password" minLength={6} className="input-field" required />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
            {loading ? 'Setting up…' : 'Complete Admin Setup'}
          </button>
        </form>

        <p className="text-center text-xs text-gray-500">
          Already have an account?{' '}
          <Link to="/login" className="text-primary-600 font-medium hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  )
}
