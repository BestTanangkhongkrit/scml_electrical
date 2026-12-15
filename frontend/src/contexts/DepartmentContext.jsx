import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react'
import api from '../utils/api'
import {
  DEPARTMENTS as DEFAULT_CODES,
  DEPT_NAMES as DEFAULT_NAMES,
  DEPT_SHORT_NAMES as DEFAULT_SHORT_NAMES,
  DEPT_COLORS as DEFAULT_BADGE_COLORS
} from '../utils/constants'

const DEFAULT_HEX_COLORS = {
  PD: '#3b82f6',
  HR: '#ec4899',
  MT1: '#f97316',
  UT: '#eab308',
  MT2: '#22c55e',
  QAQC: '#a855f7',
  SCWH: '#6366f1'
}

const EXTRA_BADGE_COLORS = [
  'bg-teal-500',
  'bg-rose-500',
  'bg-cyan-500',
  'bg-amber-500',
  'bg-violet-500',
  'bg-lime-600',
  'bg-fuchsia-500'
]

const EXTRA_HEX_COLORS = [
  '#14b8a6',
  '#f43f5e',
  '#06b6d4',
  '#f59e0b',
  '#8b5cf6',
  '#65a30d',
  '#d946ef'
]

function hashCodeIndex(code, mod) {
  const str = String(code || '')
  let hash = 0
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  }
  return mod > 0 ? hash % mod : 0
}

export function getDeptColor(code) {
  const norm = String(code || '').trim().toUpperCase()
  if (DEFAULT_BADGE_COLORS[norm]) return DEFAULT_BADGE_COLORS[norm]
  if (!norm) return 'bg-slate-500'
  return EXTRA_BADGE_COLORS[hashCodeIndex(norm, EXTRA_BADGE_COLORS.length)]
}

export function getDeptHexColor(code) {
  const norm = String(code || '').trim().toUpperCase()
  if (DEFAULT_HEX_COLORS[norm]) return DEFAULT_HEX_COLORS[norm]
  if (!norm) return '#64748b'
  return EXTRA_HEX_COLORS[hashCodeIndex(norm, EXTRA_HEX_COLORS.length)]
}

const FALLBACK_DEPARTMENTS = DEFAULT_CODES.map((code, index) => ({
  id: code,
  code,
  name: DEFAULT_NAMES[code] || code,
  shortName: DEFAULT_SHORT_NAMES[code] || DEFAULT_NAMES[code] || code,
  isBuiltin: true,
  sortOrder: index + 1,
  isActive: true
}))

const DepartmentContext = createContext(null)

export function DepartmentProvider({ children }) {
  const [departments, setDepartments] = useState(FALLBACK_DEPARTMENTS)
  const [loading, setLoading] = useState(true)

  const refreshDepartments = useCallback(async () => {
    try {
      const res = await api.get('/departments')
      if (res.data?.success && Array.isArray(res.data.data) && res.data.data.length > 0) {
        setDepartments(res.data.data)
      }
    } catch {
      // Keep current or fallback catalog when offline / initializing
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshDepartments()
  }, [refreshDepartments])

  const value = useMemo(() => {
    const deptCodes = departments.map(d => d.code)
    const deptNameMap = { ...DEFAULT_NAMES }
    const deptShortNameMap = { ...DEFAULT_SHORT_NAMES }

    for (const dept of departments) {
      if (!dept?.code) continue
      deptNameMap[dept.code] = dept.name || dept.code
      deptShortNameMap[dept.code] = dept.shortName || dept.name || dept.code
    }

    const getDeptName = (code, explicitFallback) => {
      const norm = String(code || '').trim().toUpperCase()
      return deptNameMap[norm] || explicitFallback || code || '-'
    }

    const getDeptShortName = (code, explicitFallback) => {
      const norm = String(code || '').trim().toUpperCase()
      return deptShortNameMap[norm] || deptNameMap[norm] || explicitFallback || code || '-'
    }

    return {
      departments,
      deptCodes,
      deptNameMap,
      deptShortNameMap,
      getDeptName,
      getDeptShortName,
      getDeptColor,
      getDeptHexColor,
      loading,
      refreshDepartments
    }
  }, [departments, loading, refreshDepartments])

  return (
    <DepartmentContext.Provider value={value}>
      {children}
    </DepartmentContext.Provider>
  )
}

export function useDepartments() {
  const ctx = useContext(DepartmentContext)
  if (!ctx) {
    return {
      departments: FALLBACK_DEPARTMENTS,
      deptCodes: DEFAULT_CODES,
      deptNameMap: DEFAULT_NAMES,
      deptShortNameMap: DEFAULT_SHORT_NAMES,
      getDeptName: (code, explicitFallback) => DEFAULT_NAMES[code] || explicitFallback || code || '-',
      getDeptShortName: (code, explicitFallback) => DEFAULT_SHORT_NAMES[code] || DEFAULT_NAMES[code] || explicitFallback || code || '-',
      getDeptColor,
      getDeptHexColor,
      loading: false,
      refreshDepartments: async () => {}
    }
  }
  return ctx
}
