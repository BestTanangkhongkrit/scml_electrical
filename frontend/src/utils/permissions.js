export const PERMISSION_DURATIONS = [
  { key: 'permanent', label: 'ถาวร (ไม่จำกัดเวลา)', shortLabel: 'ถาวร', ms: null },
  { key: '1h', label: 'ชั่วคราว 1 ชั่วโมง', shortLabel: '1 ชม.', ms: 1 * 60 * 60 * 1000 },
  { key: '2h', label: 'ชั่วคราว 2 ชั่วโมง', shortLabel: '2 ชม.', ms: 2 * 60 * 60 * 1000 },
  { key: '1d', label: 'ชั่วคราว 1 วัน', shortLabel: '1 วัน', ms: 24 * 60 * 60 * 1000 },
  { key: '1w', label: 'ชั่วคราว 1 อาทิตย์', shortLabel: '1 อาทิตย์', ms: 7 * 24 * 60 * 60 * 1000 },
  { key: '1m', label: 'ชั่วคราว 1 เดือน', shortLabel: '1 เดือน', ms: 30 * 24 * 60 * 60 * 1000 }
]

export function normalizeUserRole(role) {
  if (role === 'she_officer') return 'she'
  return role || 'representative'
}

export function getDefaultEquipmentPermissions(role) {
  const normRole = normalizeUserRole(role)
  if (normRole === 'admin') {
    return {
      canAddEquipment: true,
      canEditEquipment: true,
      canDeleteEquipment: true
    }
  }
  if (normRole === 'she') {
    return {
      canAddEquipment: true,
      canEditEquipment: true,
      canDeleteEquipment: false
    }
  }
  return {
    canAddEquipment: false,
    canEditEquipment: false,
    canDeleteEquipment: false
  }
}

export function getDefaultCrossDeptPermission(role) {
  const normRole = normalizeUserRole(role)
  return normRole === 'admin' || normRole === 'she'
}

function getPermissionExpiriesMap(user) {
  const raw = user?.permissionExpiries || user?.permissions?.expiries
  if (!raw || Array.isArray(raw) || typeof raw !== 'object') return {}
  return raw
}

function isExpiredTimestamp(expStr, nowMs = Date.now()) {
  if (!expStr) return false
  const ms = Date.parse(expStr)
  return Number.isFinite(ms) && ms <= nowMs
}

export function getUserPermissionExpiry(user, permKey, nowMs = Date.now()) {
  if (!user || normalizeUserRole(user.role) === 'admin') return null
  const expStr = getPermissionExpiriesMap(user)[permKey]
  if (!expStr || isExpiredTimestamp(expStr, nowMs)) return null
  const ms = Date.parse(expStr)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null
}

export function getUserEquipmentPermissions(user, nowMs = Date.now()) {
  const role = normalizeUserRole(user?.role)
  const defaults = getDefaultEquipmentPermissions(role)
  if (role === 'admin') {
    return defaults
  }

  const expiries = getPermissionExpiriesMap(user)
  const pick = (key) => {
    if (isExpiredTimestamp(expiries[key], nowMs)) return false
    const direct = user?.[key]
    if (typeof direct === 'boolean') return direct
    const nested = user?.permissions?.[key]
    if (typeof nested === 'boolean') return nested
    return defaults[key]
  }

  return {
    canAddEquipment: pick('canAddEquipment'),
    canEditEquipment: pick('canEditEquipment'),
    canDeleteEquipment: pick('canDeleteEquipment')
  }
}

export function canUserCrossDepartmentInspect(user, nowMs = Date.now()) {
  const role = normalizeUserRole(user?.role)
  if (role === 'admin') return true
  const expiries = getPermissionExpiriesMap(user)
  if (isExpiredTimestamp(expiries.canCrossDepartmentInspect, nowMs)) return false
  if (typeof user?.canCrossDepartmentInspect === 'boolean') {
    return user.canCrossDepartmentInspect
  }
  if (typeof user?.permissions?.canCrossDepartmentInspect === 'boolean') {
    return user.permissions.canCrossDepartmentInspect
  }
  return getDefaultCrossDeptPermission(role)
}

export function formatPermissionRemaining(expStr, nowMs = Date.now()) {
  if (!expStr) return ''
  const expMs = Date.parse(expStr)
  if (!Number.isFinite(expMs)) return ''
  const diff = expMs - nowMs
  if (diff <= 0) return 'หมดอายุแล้ว'

  const totalMinutes = Math.ceil(diff / 60000)
  if (totalMinutes < 60) return `เหลือ ${totalMinutes} นาที`
  const totalHours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  if (totalHours < 24) {
    return mins > 0 ? `เหลือ ${totalHours} ชม. ${mins} น.` : `เหลือ ${totalHours} ชั่วโมง`
  }
  const days = Math.floor(totalHours / 24)
  const hours = totalHours % 24
  return hours > 0 ? `เหลือ ${days} วัน ${hours} ชม.` : `เหลือ ${days} วัน`
}

export function formatExpiryShortBadge(expStr, nowMs = Date.now()) {
  if (!expStr) return ''
  const expMs = Date.parse(expStr)
  if (!Number.isFinite(expMs)) return ''
  const diff = expMs - nowMs
  if (diff <= 0) return 'หมดอายุ'
  const mins = Math.ceil(diff / 60000)
  if (mins < 60) return `${mins}น.`
  const hours = Math.ceil(diff / 3600000)
  if (hours < 24) return `${hours}ชม.`
  const days = Math.ceil(diff / 86400000)
  return `${days}วัน`
}
