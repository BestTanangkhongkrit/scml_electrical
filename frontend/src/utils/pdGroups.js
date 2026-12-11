/**
 * Shared frontend helpers for PD sub-unit structure (PD1 / PD2 + Mixing / Packing)
 * and daily-to-monthly inspection indicators (Cranes & Hoists).
 */

export const PD_SUB_DEPARTMENTS = ['PD1', 'PD2']
export const PD_WORK_ZONES = ['Mixing', 'Packing']
export const DAILY_EQUIPMENT_TYPES = ['เครนและรอก']

export const PD_GROUP_PRESETS = [
  {
    key: 'PD1_Mixing',
    subDepartment: 'PD1',
    workZone: 'Mixing',
    isCrane: false,
    shortLabel: 'ฝั่ง Mixing',
    label: 'PD1 · ฝั่ง Mixing',
    badge: 'ตรวจรายเดือน'
  },
  {
    key: 'PD1_Packing',
    subDepartment: 'PD1',
    workZone: 'Packing',
    isCrane: false,
    shortLabel: 'ฝั่ง Packing',
    label: 'PD1 · ฝั่ง Packing',
    badge: 'ตรวจรายเดือน'
  },
  {
    key: 'PD1_Crane',
    subDepartment: 'PD1',
    workZone: 'Mixing',
    isCrane: true,
    shortLabel: 'เครนและรอก (Mixing)',
    label: 'PD1 · เครนและรอก (Mixing)',
    badge: 'รายวัน → สรุปรายเดือน'
  },
  {
    key: 'PD2_Mixing',
    subDepartment: 'PD2',
    workZone: 'Mixing',
    isCrane: false,
    shortLabel: 'ฝั่ง Mixing',
    label: 'PD2 · ฝั่ง Mixing',
    badge: 'ตรวจรายเดือน'
  },
  {
    key: 'PD2_Packing',
    subDepartment: 'PD2',
    workZone: 'Packing',
    isCrane: false,
    shortLabel: 'ฝั่ง Packing',
    label: 'PD2 · ฝั่ง Packing',
    badge: 'ตรวจรายเดือน'
  },
  {
    key: 'PD2_Crane',
    subDepartment: 'PD2',
    workZone: 'Mixing',
    isCrane: true,
    shortLabel: 'เครนและรอก (Mixing)',
    label: 'PD2 · เครนและรอก (Mixing)',
    badge: 'รายวัน → สรุปรายเดือน'
  }
]

export function isDailyEquipment(eq) {
  if (!eq) return false
  const type = String(eq.type || eq.equipmentCategory || '').trim()
  return DAILY_EQUIPMENT_TYPES.includes(type) || eq.inspectionFrequency === 'daily'
}

export function getBangkokTodayDate() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

export function matchesPdGroupPreset(eq, preset) {
  if (!eq || !preset || eq.department !== 'PD') return false
  if (eq.subDepartment !== preset.subDepartment) return false
  if (preset.isCrane) return isDailyEquipment(eq)
  return !isDailyEquipment(eq) && eq.workZone === preset.workZone
}

export function formatPdLocationLabel(eq) {
  if (!eq || eq.department !== 'PD') return ''
  return [eq.subDepartment, eq.workZone].filter(Boolean).join(' · ')
}
