import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import api from '../services/api'
import { useAuth } from './AuthContext'

const AcademicYearContext = createContext(null)

const STORAGE_KEY = 'projx_selected_academic_year'

export function AcademicYearProvider({ children }) {
  const { user } = useAuth()
  const [academicYears, setAcademicYears] = useState([])
  const [selectedYearId, setSelectedYearId] = useState(() => localStorage.getItem(STORAGE_KEY) || '')
  const [loadingYears, setLoadingYears] = useState(false)

  const refreshAcademicYears = useCallback(async () => {
    if (user?.role !== 'admin') {
      setAcademicYears([])
      return
    }
    setLoadingYears(true)
    try {
      const { data } = await api.get('/admin/academic-years')
      const list = data.academicYears || []
      setAcademicYears(list)

      setSelectedYearId((prev) => {
        if (prev && list.some((y) => y._id === prev)) return prev
        const active = list.find((y) => y.status === 'Active')
        const nextId = active ? active._id : (list[0]?._id || '')
        if (nextId) localStorage.setItem(STORAGE_KEY, nextId)
        else localStorage.removeItem(STORAGE_KEY)
        return nextId
      })
    } catch {
      // Keep existing state on transient error
    } finally {
      setLoadingYears(false)
    }
  }, [user?.role])

  useEffect(() => {
    refreshAcademicYears()
  }, [refreshAcademicYears])

  const selectAcademicYear = (id) => {
    setSelectedYearId(id)
    if (id) localStorage.setItem(STORAGE_KEY, id)
    else localStorage.removeItem(STORAGE_KEY)
  }

  const selectedYear = academicYears.find((y) => y._id === selectedYearId) || null

  return (
    <AcademicYearContext.Provider
      value={{
        academicYears,
        selectedYearId,
        selectedYear,
        selectAcademicYear,
        refreshAcademicYears,
        loadingYears,
      }}
    >
      {children}
    </AcademicYearContext.Provider>
  )
}

export const useAcademicYear = () => {
  const ctx = useContext(AcademicYearContext)
  if (!ctx) throw new Error('useAcademicYear must be used inside AcademicYearProvider')
  return ctx
}
