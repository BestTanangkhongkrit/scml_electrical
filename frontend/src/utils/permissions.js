export const PERMISSION_DURATION_UNITS = [
  { key: 'h', label: 'ชั่วโมง', shortLabel: 'ชม.', ms: 60 * 60 * 1000 },
  { key: 'd', label: 'วัน', shortLabel: 'วัน', ms: 24 * 60 * 60 * 1000 },
  { key: 'w', label: 'สัปดาห์', shortLabel: 'สัปดาห์', ms: 7 * 24 * 60 * 60 * 1000 },
  { key: 'm', label: 'เดือน', shortLabel: 'เดือน', ms: 30 * 24 * 60 * 60 * 1000 }
]

export const MAX_PERMISSION_DURATION_AMOUNT = 365

export const PERMISSION_DURATIONS = [
  { key: 'permanent', label: 'ถาวร (ไม่จำกัดเวลา)', shortLabel: 'ถาวร', ms: null },
  { key: '1h', label: '1 ชั่วโมง', shortLabel: '1 ชม.', ms: 1 * 60 * 60 * 1000 },
  { key: '2h', label: '2 ชั่วโมง', shortLabel: '2 ชม.', ms: 2 * 60 * 60 * 1000 },
  { key: '1d', label: '1 วัน', shortLabel: '1 วัน', ms: 24 * 60 * 60 * 1000 },
  { key: '1w', label: '1 สัปดาห์', shortLabel: '1 สัปดาห์', ms: 7 * 24 * 60 * 60 * 1000 },
  { key: '1m', label: '1 เดือน', shortLabel: '1 เดือน', ms: 30 * 24 * 60 * 60 * 1000 }
]

export function parseDurationSpec(spec) {
  if (!spec) return { mode: 'permanent', amount: 1, unit: 'h', ms: null, key: 'permanent' }
  if (typeof spec === 'object' && !Array.isArray(spec)) {
    const mode = String(spec.mode || spec.type || '').trim().toLowerCase()
    if (mode === 'keep') return { mode: 'keep', amount: 1, unit: 'h', ms: null, key: 'keep' }
    if (mode === 'permanent' || mode === 'unlimited') {
      return { mode: 'permanent', amount: 1, unit: 'h', ms: null, key: 'permanent' }
    }
    const unit = PERMISSION_DURATION_UNITS.some(u => u.key === spec.unit) ? spec.unit : 'h'
    const unitObj = PERMISSION_DURATION_UNITS.find(u => u.key === unit)
    const rawAmt = parseInt(spec.amount ?? spec.value, 10)
    const amount = Math.min(MAX_PERMISSION_DURATION_AMOUNT, Math.max(1, Number.isFinite(rawAmt) ? rawAmt : 1))
    return {
      mode: 'temporary',
      amount,
      unit,
      ms: amount * unitObj.ms,
      key: `${amount}${unit}`
    }
  }
  const str = String(spec).trim().toLowerCase()
  if (str === 'keep') return { mode: 'keep', amount: 1, unit: 'h', ms: null, key: 'keep' }
  if (str === 'permanent' || str === 'unlimited') {
    return { mode: 'permanent', amount: 1, unit: 'h', ms: null, key: 'permanent' }
  }
  const match = str.match(/^(\d+)\s*([hdwm])$/)
  if (match) {
    const amount = Math.min(MAX_PERMISSION_DURATION_AMOUNT, Math.max(1, parseInt(match[1], 10)))
    const unit = match[2]
    const unitObj = PERMISSION_DURATION_UNITS.find(u => u.key === unit)
    return {
      mode: 'temporary',
      amount,
      unit,
      ms: amount * unitObj.ms,
      key: `${amount}${unit}`
    }
  }
  return { mode: 'permanent', amount: 1, unit: 'h', ms: null, key: 'permanent' }
}

export function formatDurationLabel(spec, { withTempPrefix = false } = {}) {
  const parsed = parseDurationSpec(spec)
  if (parsed.mode === 'permanent') return 'ถาวร (ไม่จำกัดเวลา)'
  if (parsed.mode === 'keep') return 'คงเวลาเดิม'
  const unitObj = PERMISSION_DURATION_UNITS.find(u => u.key === parsed.unit)
  const base = `${parsed.amount} ${unitObj?.label || 'ชั่วโมง'}`
  return withTempPrefix ? `ชั่วคราว ${base}` : base
}

export const VALID_ROLES = ['admin', 'she', 'representative', 'inspector']
export const GUEST_ROLE = 'guest'

export const ROLE_PRIORITY = {
  admin: 0,
  she: 1,
  representative: 2,
  inspector: 3
}

export function isGuestUser(userOrRole) {
  const raw = typeof userOrRole === 'string' ? userOrRole : userOrRole?.role
  return String(raw || '').trim().toLowerCase() === GUEST_ROLE
}

export function normalizeUserRole(role) {
  if (role === 'she_officer') return 'she'
  const norm = String(role || '').trim()
  if (VALID_ROLES.includes(norm)) return norm
  return 'inspector'
}

export function getRoleSortPriority(role) {
  const normRole = normalizeUserRole(role)
  return Object.prototype.hasOwnProperty.call(ROLE_PRIORITY, normRole) ? ROLE_PRIORITY[normRole] : 99
}

export function sortUsersForHierarchy(users = []) {
  const toMs = (val) => {
    if (!val) return 0
    const t = Date.parse(val)
    return Number.isFinite(t) ? t : 0
  }
  return [...(users || [])].sort((a, b) => {
    const aPinned = Boolean(a?.isPinned)
    const bPinned = Boolean(b?.isPinned)
    if (aPinned !== bPinned) return aPinned ? -1 : 1

    const rankDiff = getRoleSortPriority(a?.role) - getRoleSortPriority(b?.role)
    if (rankDiff !== 0) return rankDiff

    const aTime = Math.max(toMs(a?.updatedAt), toMs(a?.createdAt), toMs(a?.pinnedAt))
    const bTime = Math.max(toMs(b?.updatedAt), toMs(b?.createdAt), toMs(b?.pinnedAt))
    if (bTime !== aTime) return bTime - aTime

    return String(a?.name || '').localeCompare(String(b?.name || ''), 'th')
  })
}

export function isDepartmentScopedRole(role) {
  if (isGuestUser(role)) return false
  const normRole = normalizeUserRole(role)
  return normRole === 'representative' || normRole === 'inspector'
}

export function getDefaultEquipmentPermissions(role) {
  if (isGuestUser(role)) {
    return {
      canAddEquipment: false,
      canEditEquipment: false,
      canDeleteEquipment: false
    }
  }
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
  if (isGuestUser(role)) return true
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
  if (isGuestUser(user)) {
    return getDefaultEquipmentPermissions(GUEST_ROLE)
  }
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
  if (isGuestUser(user)) return true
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
