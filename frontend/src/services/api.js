/**
 * api.js - Centralised Axios instance with request/response interceptors
 * All API calls go through this instance for consistent auth header injection
 */

import axios from 'axios'

const api = axios.create({
  baseURL: '/api',          // Proxied to http://localhost:5000/api via Vite
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

// Request interceptor: attach token from localStorage if present
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('projx_token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Response interceptor: global 401 & PASSWORD_CHANGE_REQUIRED handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const code = error.response?.data?.code

    if (status === 401) {
      localStorage.removeItem('projx_token')
      localStorage.removeItem('projx_user')
      localStorage.removeItem('projx_mode')
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    } else if (status === 403 && code === 'PASSWORD_CHANGE_REQUIRED') {
      try {
        const storedUser = localStorage.getItem('projx_user')
        if (storedUser) {
          const parsed = JSON.parse(storedUser)
          parsed.mustChangePassword = true
          localStorage.setItem('projx_user', JSON.stringify(parsed))
        }
      } catch {
        // Ignore parse error
      }
      if (window.location.pathname !== '/change-password' && window.location.pathname !== '/login') {
        window.location.href = '/change-password'
      }
    }
    return Promise.reject(error)
  }
)

export default api
