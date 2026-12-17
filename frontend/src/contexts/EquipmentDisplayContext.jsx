import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react'
import api from '../utils/api'
import { useAuth } from './AuthContext'
import { EQUIPMENT_DISPLAY_FIELDS, buildVisibleFieldsMap } from '../utils/equipmentDisplay'

const EquipmentDisplayContext = createContext(null)

export function EquipmentDisplayProvider({ children }) {
  const { user } = useAuth()
  const [hiddenFields, setHiddenFields] = useState([])
  const [fieldsCatalog, setFieldsCatalog] = useState(EQUIPMENT_DISPLAY_FIELDS)
  const [updatedBy, setUpdatedBy] = useState('')
  const [updatedAt, setUpdatedAt] = useState(null)
  const [loading, setLoading] = useState(false)

  const applyServerPayload = useCallback((payload) => {
    if (!payload) return
    setHiddenFields(Array.isArray(payload.hiddenFields) ? payload.hiddenFields : [])
    if (Array.isArray(payload.fieldsCatalog) && payload.fieldsCatalog.length > 0) {
      setFieldsCatalog(payload.fieldsCatalog)
    }
    setUpdatedBy(payload.updatedBy || '')
    setUpdatedAt(payload.updatedAt || null)
  }, [])

  const refreshDisplaySettings = useCallback(async () => {
    if (!user) {
      setHiddenFields([])
      return
    }
    setLoading(true)
    try {
      const res = await api.get('/settings/equipment-display')
      if (res.data?.success && res.data.data) {
        applyServerPayload(res.data.data)
      }
    } catch {
      // Keep default visibility cleanly if offline or endpoint unreachable
    } finally {
      setLoading(false)
    }
  }, [user, applyServerPayload])

  useEffect(() => {
    refreshDisplaySettings()
  }, [refreshDisplaySettings])

  const updateDisplaySettings = useCallback(async (nextHiddenFields) => {
    const res = await api.put('/settings/equipment-display', { hiddenFields: nextHiddenFields })
    if (res.data?.success && res.data.data) {
      applyServerPayload(res.data.data)
    }
    return res.data
  }, [applyServerPayload])

  const resetDisplaySettings = useCallback(async () => {
    const res = await api.post('/settings/equipment-display/reset')
    if (res.data?.success && res.data.data) {
      applyServerPayload(res.data.data)
    }
    return res.data
  }, [applyServerPayload])

  const value = useMemo(() => {
    const visibleFields = buildVisibleFieldsMap(hiddenFields)
    const isFieldVisible = (key) => visibleFields[key] !== false
    return {
      hiddenFields,
      visibleFields,
      fieldsCatalog,
      updatedBy,
      updatedAt,
      loading,
      isFieldVisible,
      refreshDisplaySettings,
      updateDisplaySettings,
      resetDisplaySettings
    }
  }, [hiddenFields, fieldsCatalog, updatedBy, updatedAt, loading, refreshDisplaySettings, updateDisplaySettings, resetDisplaySettings])

  return (
    <EquipmentDisplayContext.Provider value={value}>
      {children}
    </EquipmentDisplayContext.Provider>
  )
}

export function useEquipmentDisplay() {
  const ctx = useContext(EquipmentDisplayContext)
  if (!ctx) {
    return {
      hiddenFields: [],
      visibleFields: buildVisibleFieldsMap([]),
      fieldsCatalog: EQUIPMENT_DISPLAY_FIELDS,
      updatedBy: '',
      updatedAt: null,
      loading: false,
      isFieldVisible: () => true,
      refreshDisplaySettings: async () => {},
      updateDisplaySettings: async () => {},
      resetDisplaySettings: async () => {}
    }
  }
  return ctx
}
