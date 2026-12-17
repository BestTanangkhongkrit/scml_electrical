export function normalizeSubUnit(subUnit) {
  return String(subUnit || '').trim().toUpperCase()
}

export function isSubUnitRequiredDepartment(department) {
  const dept = String(department || '').trim().toUpperCase()
  return dept === 'PD' || dept === 'QAQC'
}

export function resolveEquipmentStickerSubUnit(eq) {
  if (!eq) return ''
  const dept = String(eq.department || '').trim().toUpperCase()
  const subDept = normalizeSubUnit(eq.subDepartment)
  const zone = normalizeSubUnit(eq.workZone)

  if (dept === 'PD') {
    if (subDept === 'PD1' || subDept === 'PD2') return subDept
    return 'PD_OTHER'
  }
  if (dept === 'QAQC') {
    if (subDept === 'QA') return 'QA'
    if (subDept === 'QC' && (zone === 'QC1' || zone === 'QC2')) return zone
    if (subDept === 'QC1' || subDept === 'QC2') return subDept
    return 'QAQC_OTHER'
  }
  return ''
}

export function getDepartmentStickerUnits(department, deptEquipments = [], deptShortName = '') {
  const dept = String(department || '').trim().toUpperCase()
  const active = (deptEquipments || []).filter(e => e && e.isActive !== false)

  if (dept === 'PD') {
    const units = [
      { department: 'PD', subUnit: 'PD1', label: 'PD1', fullLabel: 'ฝ่ายผลิต 1 (PD1)' },
      { department: 'PD', subUnit: 'PD2', label: 'PD2', fullLabel: 'ฝ่ายผลิต 2 (PD2)' }
    ]
    if (active.some(e => resolveEquipmentStickerSubUnit(e) === 'PD_OTHER')) {
      units.push({
        department: 'PD',
        subUnit: 'PD_OTHER',
        label: 'PD (ยังไม่ระบุกลุ่ม)',
        fullLabel: 'PD (ยังไม่ระบุ PD1 / PD2)'
      })
    }
    return units
  }

  if (dept === 'QAQC') {
    const units = [
      { department: 'QAQC', subUnit: 'QA', label: 'QA', fullLabel: 'ประกันคุณภาพ (QA)' },
      { department: 'QAQC', subUnit: 'QC1', label: 'QC1', fullLabel: 'ควบคุมคุณภาพ 1 (QC1)' },
      { department: 'QAQC', subUnit: 'QC2', label: 'QC2', fullLabel: 'ควบคุมคุณภาพ 2 (QC2)' }
    ]
    if (active.some(e => resolveEquipmentStickerSubUnit(e) === 'QAQC_OTHER')) {
      units.push({
        department: 'QAQC',
        subUnit: 'QAQC_OTHER',
        label: 'QAQC (ยังไม่ระบุกลุ่ม)',
        fullLabel: 'QAQC (ยังไม่ระบุ QA / QC1 / QC2)'
      })
    }
    return units
  }

  return [
    {
      department: dept,
      subUnit: '',
      label: dept,
      fullLabel: deptShortName || dept
    }
  ]
}

export function formatStickerUnitDisplay(department, subUnit = '') {
  const dept = String(department || '').trim().toUpperCase()
  const unit = normalizeSubUnit(subUnit)
  if (!unit) return dept
  if (unit === 'PD_OTHER' || unit === 'QAQC_OTHER') return `${dept} (ยังไม่ระบุกลุ่ม)`
  return `${dept} · ${unit}`
}

export function buildStickerKey(department, subUnit = '') {
  return `${String(department || '').trim().toUpperCase()}::${normalizeSubUnit(subUnit)}`
}
