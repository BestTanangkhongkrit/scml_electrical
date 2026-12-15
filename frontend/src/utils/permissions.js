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

export function getUserEquipmentPermissions(user) {
  const role = normalizeUserRole(user?.role)
  const defaults = getDefaultEquipmentPermissions(role)
  if (role === 'admin') {
    return defaults
  }

  const pick = (key) => {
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
