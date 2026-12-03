/**
 * AuthContext.jsx - Global authentication state
 * Stores user info and JWT token, persists to localStorage
 */

import { createContext, useContext, useState, useEffect } from 'react'
import api from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeMode, setActiveMode] = useState(null)

  const clearAuthStorage = () => {
    setUser(null)
    setToken(null)
    setActiveMode(null)
    localStorage.removeItem('projx_token')
    localStorage.removeItem('projx_user')
    localStorage.removeItem('projx_mode')
    delete api.defaults.headers.common['Authorization']
  }

  // Rehydrate from localStorage on app mount
  useEffect(() => {
    const storedToken = localStorage.getItem('projx_token')
    const storedUser = localStorage.getItem('projx_user')
    const storedMode = localStorage.getItem('projx_mode')

    const initializeAuth = async () => {
      if (storedToken && storedUser) {
        try {
          const parsedUser = JSON.parse(storedUser)
          setToken(storedToken)
          setUser(parsedUser)
          setActiveMode(storedMode || parsedUser.role)
          api.defaults.headers.common['Authorization'] = `Bearer ${storedToken}`

          const { data } = await api.get('/auth/me')
          if (data && data.user) {
            setUser(data.user)
            localStorage.setItem('projx_user', JSON.stringify(data.user))
            if (data.user.role === 'teacher' && !data.user.isAlsoGuide && storedMode === 'guide') {
              setActiveMode('teacher')
              localStorage.setItem('projx_mode', 'teacher')
            }
          }
        } catch (error) {
          const status = error.response?.status
          if (status === 401 || status === 403) {
            clearAuthStorage()
          }
        }
      }
      setLoading(false)
    }

    initializeAuth()
  }, [])

  const login = (userData, jwtToken) => {
    setUser(userData)
    setToken(jwtToken)
    setActiveMode(userData.role)
    localStorage.setItem('projx_token', jwtToken)
    localStorage.setItem('projx_user', JSON.stringify(userData))
    localStorage.setItem('projx_mode', userData.role)
    api.defaults.headers.common['Authorization'] = `Bearer ${jwtToken}`
  }

  const completePasswordChange = (userData, freshToken) => {
    const updated = { ...userData, mustChangePassword: false }
    setUser(updated)
    setToken(freshToken)
    setActiveMode(updated.role)
    localStorage.setItem('projx_token', freshToken)
    localStorage.setItem('projx_user', JSON.stringify(updated))
    localStorage.setItem('projx_mode', updated.role)
    api.defaults.headers.common['Authorization'] = `Bearer ${freshToken}`
  }

  const logout = () => {
    if (localStorage.getItem('projx_token')) {
      api.post('/auth/logout').catch(() => {})
    }
    clearAuthStorage()
  }

  const toggleMode = () => {
    if (user?.role === 'teacher' && user?.isAlsoGuide) {
      const newMode = activeMode === 'teacher' ? 'guide' : 'teacher'
      setActiveMode(newMode)
      localStorage.setItem('projx_mode', newMode)
    }
  }

  const updateUser = (updatedUser) => {
    setUser(updatedUser)
    localStorage.setItem('projx_user', JSON.stringify(updatedUser))
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        activeMode,
        login,
        completePasswordChange,
        logout,
        updateUser,
        toggleMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
