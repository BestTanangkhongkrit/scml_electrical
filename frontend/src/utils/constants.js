export const DEPARTMENTS = ['PD', 'HR', 'MT1', 'UT', 'MT2', 'QAQC', 'SCWH']

export const DEPT_NAMES = {
  PD: 'ฝ่ายผลิต (Production : PD)',
  HR: 'ฝ่ายบุคคลและสวัสดิการ (HR & Facility : HR)',
  MT1: 'ฝ่ายซ่อมบำรุง 1 (Maintenance 1 : MT1)',
  UT: 'ฝ่ายสาธารณูปโภค (Utilities : UT)',
  MT2: 'ฝ่ายซ่อมบำรุง 2 (Maintenance 2 : MT2)',
  QAQC: 'ฝ่ายประกันและควบคุมคุณภาพ (QA & QC)',
  SCWH: 'ฝ่ายซัพพลายเชนและคลังสินค้า (SC & WH)',
}

export const DEPT_SHORT_NAMES = {
  PD: 'ฝ่ายผลิต (PD)',
  HR: 'ฝ่ายบุคคลฯ (HR)',
  MT1: 'ซ่อมบำรุง 1 (MT1)',
  UT: 'สาธารณูปโภค (UT)',
  MT2: 'ซ่อมบำรุง 2 (MT2)',
  QAQC: 'ประกันคุณภาพ (QAQC)',
  SCWH: 'คลังสินค้า (SCWH)',
}

export const DEPT_COLORS = {
  PD: 'bg-blue-500',
  HR: 'bg-purple-500',
  MT1: 'bg-orange-500',
  UT: 'bg-teal-500',
  MT2: 'bg-amber-500',
  QAQC: 'bg-pink-500',
  SCWH: 'bg-indigo-500',
}

export const STICKER_STATUS_LABELS = {
  not_requested: 'ยังไม่ได้ขอเบิก',
  pending: 'รอ จป. อนุมัติ',
  approved: 'อนุมัติแล้ว (รอติด)',
  rejected: 'ถูกปฏิเสธ',
  partial_affixed: 'ติดแล้วบางส่วน (ยังไม่ครบ)',
  affixed: 'ติดสติกเกอร์ครบแล้ว',
}

export const getCurrentMonth = () => new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 7)

export const formatMonth = (month) => {
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return '-'
  const [y, m] = month.split('-')
  const months = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม']
  const idx = parseInt(m, 10) - 1
  if (idx < 0 || idx > 11) return '-'
  return `${months[idx]} ${parseInt(y, 10) + 543}`
}

export const formatDate = (date) => {
  if (!date) return '-'
  return new Date(date).toLocaleDateString('th-TH', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit'
  })
}
