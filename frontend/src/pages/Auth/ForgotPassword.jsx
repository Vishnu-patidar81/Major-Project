import { useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { FiMail, FiHash, FiKey, FiLock, FiEye, FiEyeOff } from 'react-icons/fi'

export default function ForgotPassword() {
  const [mode, setMode] = useState('student') // 'student' | 'faculty'
  const [step, setStep] = useState(1) // 1=identifier, 2=otp+new password, 3=done
  const [enrollmentNumber, setEnrollmentNumber] = useState('')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [newPass, setNewPass] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)

  const sendOtp = async (e) => {
    e.preventDefault()
    const payload = mode === 'student'
      ? { enrollmentNumber: enrollmentNumber.trim().toUpperCase() }
      : { email: email.trim().toLowerCase() }

    if (mode === 'student' && !payload.enrollmentNumber) return toast.error('Enter your enrollment number')
    if (mode === 'faculty' && !payload.email) return toast.error('Enter your registered email')

    setLoading(true)
    try {
      const { data } = await api.post('/auth/forgot-password', payload)
      toast.success(data.message)
      if (data.otp) toast(`Dev OTP: ${data.otp}`, { icon: '🔑', duration: 10000 })
      setStep(2)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send OTP')
    } finally {
      setLoading(false)
    }
  }

  const resetPassword = async (e) => {
    e.preventDefault()
    if (!otp || !newPass) return toast.error('OTP and new password are required')
    if (newPass.length < 6) return toast.error('Password must be at least 6 characters')

    const payload = mode === 'student'
      ? { enrollmentNumber: enrollmentNumber.trim().toUpperCase(), otp, newPassword: newPass }
      : { email: email.trim().toLowerCase(), otp, newPassword: newPass }

    setLoading(true)
    try {
      await api.post('/auth/reset-password', payload)
      toast.success('Password reset! You can now login.')
      setStep(3)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Reset failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-900 to-accent flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-5 sm:p-8">
        <div className="text-center mb-5">
          <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-3">
            <FiKey className="w-6 h-6 text-primary-600" />
          </div>
          <h2 className="text-xl font-semibold text-gray-800">Reset Password</h2>
        </div>

        {step === 1 && (
          <form onSubmit={sendOtp} className="space-y-4">
            <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setMode('student')}
                className={`py-2 px-2 rounded-lg text-xs font-medium transition-colors ${
                  mode === 'student' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600'
                }`}
              >
                Student
              </button>
              <button
                type="button"
                onClick={() => setMode('faculty')}
                className={`py-2 px-2 rounded-lg text-xs font-medium transition-colors ${
                  mode === 'faculty' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600'
                }`}
              >
                Teacher / Guide / Admin
              </button>
            </div>

            <p className="text-xs sm:text-sm text-gray-500">
              {mode === 'student'
                ? 'Enter your Enrollment Number. An OTP will be sent to your registered email.'
                : 'Enter your registered email to receive an OTP.'}
            </p>

            {mode === 'student' ? (
              <div className="relative">
                <FiHash className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  value={enrollmentNumber}
                  onChange={(e) => setEnrollmentNumber(e.target.value)}
                  placeholder="e.g. 0818CS231222"
                  className="input-field pl-10 uppercase"
                  required
                />
              </div>
            ) : (
              <div className="relative">
                <FiMail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@institution.edu"
                  className="input-field pl-10"
                  required
                />
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
              {loading ? 'Sending…' : 'Send OTP'}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={resetPassword} className="space-y-4">
            <p className="text-xs sm:text-sm text-gray-500">
              Enter the OTP sent to the registered email for{' '}
              <strong>{mode === 'student' ? enrollmentNumber.trim().toUpperCase() : email}</strong>
            </p>
            <div className="relative">
              <FiKey className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="6-digit OTP"
                className="input-field pl-10"
                required
              />
            </div>
            <div className="relative">
              <FiLock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                type={showPass ? 'text' : 'password'}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="New password (min 6 chars)"
                minLength={6}
                className="input-field pl-10 pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
              >
                {showPass ? <FiEyeOff className="w-4 h-4" /> : <FiEye className="w-4 h-4" />}
              </button>
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
              {loading ? 'Resetting…' : 'Reset Password'}
            </button>
          </form>
        )}

        {step === 3 && (
          <div className="text-center space-y-4">
            <div className="text-4xl">✅</div>
            <p className="text-gray-700 font-medium">Password reset successfully!</p>
            <Link to="/login" className="btn-primary inline-block px-8">Back to Login</Link>
          </div>
        )}

        <p className="text-center text-sm text-gray-400 mt-6">
          <Link to="/login" className="text-primary-600 hover:underline">← Back to Login</Link>
        </p>
      </div>
    </div>
  )
}
