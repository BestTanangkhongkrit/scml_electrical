export const EQUIPMENT_DISPLAY_FIELDS = [
  {
    key: 'assetId',
    label: 'รหัสอุปกรณ์',
    description: 'รหัสอ้างอิงอุปกรณ์ เช่น HR-001, PD-005',
    group: 'ข้อมูลหลัก'
  },
  {
    key: 'name',
    label: 'ชื่อเครื่องใช้ไฟฟ้า / เครื่องจักร',
    description: 'ชื่อเรียกรายการเครื่องใช้ไฟฟ้า',
    group: 'ข้อมูลหลัก'
  },
  {
    key: 'department',
    label: 'แผนกที่รับผิดชอบ',
    description: 'ป้ายชื่อแผนกและกลุ่มย่อย (เช่น PD1/PD2, QA/QC)',
    group: 'ข้อมูลหลัก'
  },
  {
    key: 'type',
    label: 'ประเภทอุปกรณ์',
    description: 'ประเภทหมวดหมู่เครื่องใช้ไฟฟ้า',
    group: 'ข้อมูลเครื่อง'
  },
  {
    key: 'serialNumber',
    label: 'หมายเลขเครื่องจักรหรืออุปกรณ์',
    description: 'หมายเลขเครื่องจักรหรือรหัสประจำตัวเครื่อง',
    group: 'ข้อมูลเครื่อง'
  },
  {
    key: 'location',
    label: 'ตำแหน่งติดตั้ง',
    description: 'จุดติดตั้งหรือสถานที่ตั้งของอุปกรณ์',
    group: 'สถานที่ & ผู้ดูแล'
  },
  {
    key: 'responsibleArea',
    label: 'พื้นที่รับผิดชอบ',
    description: 'พื้นที่ดูแลรับผิดชอบที่ระบุไว้',
    group: 'สถานที่ & ผู้ดูแล'
  },
  {
    key: 'responsiblePerson',
    label: 'ผู้ควบคุมดูแล',
    description: 'ชื่อผู้รับผิดชอบดูแลเครื่อง',
    group: 'สถานที่ & ผู้ดูแล'
  },
  {
    key: 'responsiblePosition',
    label: 'ตำแหน่ง',
    description: 'ตำแหน่งงานของผู้ควบคุมดูแล',
    group: 'สถานที่ & ผู้ดูแล'
  },
  {
    key: 'brandModel',
    label: 'ยี่ห้อ / รุ่น',
    description: 'ข้อมูลยี่ห้อและรุ่นของอุปกรณ์',
    group: 'อื่นๆ'
  },
  {
    key: 'notes',
    label: 'รายละเอียดเพิ่มเติม',
    description: 'บันทึกเพิ่มเติมและหมายเหตุเฉพาะเครื่อง',
    group: 'อื่นๆ'
  },
  {
    key: 'photos',
    label: 'รูปภาพประกอบอุปกรณ์',
    description: 'รูปถ่ายของตัวอุปกรณ์บนการ์ดแสดงผล',
    group: 'อื่นๆ'
  }
]

export const EQUIPMENT_DISPLAY_KEYS = EQUIPMENT_DISPLAY_FIELDS.map(f => f.key)

export function buildVisibleFieldsMap(hiddenFields = []) {
  const hiddenSet = new Set(Array.isArray(hiddenFields) ? hiddenFields : [])
  const map = {}
  for (const f of EQUIPMENT_DISPLAY_FIELDS) {
    map[f.key] = !hiddenSet.has(f.key)
  }
  return map
}

export function getHiddenEquipmentDetails(eq, hiddenFields = [], options = {}) {
  if (!eq || !Array.isArray(hiddenFields) || hiddenFields.length === 0) {
    return { items: [], equipmentPhotos: [], hasHidden: false }
  }

  const hiddenSet = new Set(hiddenFields)
  const { getDeptName, formatSubUnitLabel } = options
  const items = []

  const pushIfHidden = (key, label, value, { alwaysShow = true, mono = false } = {}) => {
    if (!hiddenSet.has(key)) return
    const text = String(value ?? '').trim()
    if (!alwaysShow && !text) return
    items.push({ key, label, value: text || '-', mono })
  }

  const deptLabel = eq.department
    ? `${eq.department}${getDeptName ? ` (${getDeptName(eq.department)})` : ''}`
    : '-'
  const subUnit = formatSubUnitLabel ? formatSubUnitLabel(eq) : ''
  const deptFull = subUnit ? `${deptLabel} · ${subUnit}` : deptLabel

  pushIfHidden('assetId', 'รหัสอุปกรณ์', eq.assetId, { alwaysShow: true, mono: true })
  pushIfHidden('name', 'ชื่ออุปกรณ์', eq.name, { alwaysShow: true })
  pushIfHidden('department', 'แผนกที่รับผิดชอบ', deptFull, { alwaysShow: true })
  pushIfHidden('type', 'ประเภท', eq.type, { alwaysShow: true })
  pushIfHidden('serialNumber', 'หมายเลขเครื่องจักรหรืออุปกรณ์', eq.serialNumber, { alwaysShow: true, mono: true })
  pushIfHidden('location', 'ตำแหน่งติดตั้ง', eq.location, { alwaysShow: true })
  pushIfHidden('responsibleArea', 'พื้นที่รับผิดชอบ', eq.responsibleArea, { alwaysShow: true })
  pushIfHidden('responsiblePerson', 'ผู้ควบคุมดูแล', eq.responsiblePerson, { alwaysShow: true })
  pushIfHidden('responsiblePosition', 'ตำแหน่ง', eq.responsiblePosition, { alwaysShow: true })

  const brandModelText = [eq.brand, eq.model].map(v => String(v || '').trim()).filter(Boolean).join(' · ')
  pushIfHidden('brandModel', 'ยี่ห้อ / รุ่น', brandModelText, { alwaysShow: false })
  pushIfHidden('notes', 'รายละเอียดเพิ่มเติม', eq.notes, { alwaysShow: false })

  const equipmentPhotos = hiddenSet.has('photos') && Array.isArray(eq.photos)
    ? eq.photos.filter(Boolean)
    : []

  return {
    items,
    equipmentPhotos,
    hasHidden: items.length > 0 || equipmentPhotos.length > 0
  }
}
