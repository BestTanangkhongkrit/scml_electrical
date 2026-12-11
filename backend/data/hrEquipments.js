/**
 * ทะเบียนเครื่องใช้ไฟฟ้าแผนก HR จริง (22 เครื่อง 8 ประเภท)
 * SCML (Thailand) Co., Ltd.
 */

const HR_EQUIPMENTS = [
  // ประเภทที่ 1: เครื่องขัดพื้น (Floor Scrubber) — 4 เครื่อง
  {
    assetId: 'HR-001',
    name: 'เครื่องขัดพื้น (Floor Scrubber) เครื่องที่ 1',
    type: 'เครื่องขัดพื้น',
    department: 'HR',
    location: '',
    responsibleArea: '',
    responsiblePerson: 'จุไรรัตน์ มิ่งขวัญ',
    responsiblePosition: 'แม่บ้าน',
    brand: '',
    model: '',
    serialNumber: 'S/N010129',
    notes: ''
  },
  {
    assetId: 'HR-002',
    name: 'เครื่องขัดพื้น (Floor Scrubber) เครื่องที่ 2',
    type: 'เครื่องขัดพื้น',
    department: 'HR',
    location: '',
    responsibleArea: '',
    responsiblePerson: 'ลำดวล ชมเชย',
    responsiblePosition: 'แม่บ้าน',
    brand: '',
    model: '',
    serialNumber: '027471',
    notes: ''
  },
  {
    assetId: 'HR-003',
    name: 'เครื่องขัดพื้น (Floor Scrubber) เครื่องที่ 3',
    type: 'เครื่องขัดพื้น',
    department: 'HR',
    location: '',
    responsibleArea: '',
    responsiblePerson: 'อุดมศิลป์ สีหานารถ',
    responsiblePosition: 'แม่บ้าน',
    brand: '',
    model: '',
    serialNumber: '027391',
    notes: ''
  },
  {
    assetId: 'HR-004',
    name: 'เครื่องขัดพื้น (Floor Scrubber) เครื่องที่ 4',
    type: 'เครื่องขัดพื้น',
    department: 'HR',
    location: '',
    responsibleArea: '',
    responsiblePerson: 'วรรณริสา สิงห์รอด',
    responsiblePosition: 'แม่บ้าน',
    brand: '',
    model: '',
    serialNumber: 'S/N30683',
    notes: ''
  },

  // ประเภทที่ 2: ตู้กดน้ำ (Water Dispenser) — 6 เครื่อง
  {
    assetId: 'HR-005',
    name: 'ตู้กดน้ำ (Water Dispenser) เครื่องที่ 1 — Production 1',
    type: 'ตู้กดน้ำดื่ม',
    department: 'HR',
    location: 'Production 1',
    responsibleArea: '',
    responsiblePerson: 'อุดมศิลป์ สีหานารถ',
    responsiblePosition: 'แม่บ้าน',
    brand: '',
    model: '',
    serialNumber: 'MC-4PW',
    notes: ''
  },
  {
    assetId: 'HR-006',
    name: 'ตู้กดน้ำ (Water Dispenser) เครื่องที่ 2 — UT2660B',
    type: 'ตู้กดน้ำดื่ม',
    department: 'HR',
    location: '',
    responsibleArea: '',
    responsiblePerson: 'อุดมศิลป์ สีหานารถ',
    responsiblePosition: 'แม่บ้าน',
    brand: '',
    model: '',
    serialNumber: 'UT2660B',
    notes: ''
  },
  {
    assetId: 'HR-007',
    name: 'ตู้กดน้ำ (Water Dispenser) เครื่องที่ 3 — UT2660B',
    type: 'ตู้กดน้ำดื่ม',
    department: 'HR',
    location: '',
    responsibleArea: '',
    responsiblePerson: 'อุดมศิลป์ สีหานารถ',
    responsiblePosition: 'แม่บ้าน',
    brand: '',
    model: '',
    serialNumber: 'UT2660B',
    notes: ''
  },
  {
    assetId: 'HR-008',
    name: 'ตู้กดน้ำ (Water Dispenser) เครื่องที่ 4 — ออฟฟิศชั้น 2',
    type: 'ตู้กดน้ำดื่ม',
    department: 'HR',
    location: 'ออฟฟิศชั้น 2',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: '',
    notes: ''
  },
  {
    assetId: 'HR-009',
    name: 'ตู้กดน้ำ (Water Dispenser) เครื่องที่ 5 — โรงอาหาร',
    type: 'ตู้กดน้ำดื่ม',
    department: 'HR',
    location: 'โรงอาหาร',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: 'V 236513-51',
    notes: ''
  },
  {
    assetId: 'HR-010',
    name: 'ตู้กดน้ำ (Water Dispenser) เครื่องที่ 6 — ป้อม รปภ.',
    type: 'ตู้กดน้ำดื่ม',
    department: 'HR',
    location: 'ป้อม รปภ.',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: 'MD 23030230',
    notes: ''
  },

  // ประเภทที่ 3: ตู้เย็น / เครื่องทำน้ำแข็ง (Refrigerator / Ice Machine) — 4 เครื่อง
  {
    assetId: 'HR-011',
    name: 'เครื่องทำน้ำแข็ง — ออฟฟิศชั้น 2',
    type: 'ตู้เย็น',
    department: 'HR',
    location: 'ออฟฟิศชั้น 2',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: 'เครื่องทำน้ำแข็ง',
    notes: 'ประเภท: ตู้เย็น / เครื่องทำน้ำแข็ง'
  },
  {
    assetId: 'HR-012',
    name: 'ตู้เย็น — ออฟฟิศชั้น 2',
    type: 'ตู้เย็น',
    department: 'HR',
    location: 'ออฟฟิศชั้น 2',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: 'ตู้เย็น',
    notes: 'ประเภท: ตู้เย็น / เครื่องทำน้ำแข็ง'
  },
  {
    assetId: 'HR-013',
    name: 'ตู้เย็นห้องพยาบาล — ชั้น 1 ห้องพยาบาล',
    type: 'ตู้เย็น',
    department: 'HR',
    location: 'ชั้น 1 ห้องพยาบาล',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: 'ตู้เย็นห้องพยาบาล',
    notes: 'ประเภท: ตู้เย็น / เครื่องทำน้ำแข็ง'
  },
  {
    assetId: 'HR-014',
    name: 'ตู้เย็นเล็ก — ชั้น 1',
    type: 'ตู้เย็น',
    department: 'HR',
    location: 'ชั้น 1',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: 'ตู้เย็นเล็ก',
    notes: 'ประเภท: ตู้เย็น / เครื่องทำน้ำแข็ง'
  },

  // ประเภทที่ 4: เครื่องถ่ายเอกสาร (Photocopier) — 2 เครื่อง
  {
    assetId: 'HR-015',
    name: 'เครื่องถ่ายเอกสาร (Photocopier) เครื่องที่ 1 — RT06182',
    type: 'เครื่องถ่ายเอกสาร',
    department: 'HR',
    location: 'ออฟฟิศชั้น 2',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: 'RT06182',
    notes: ''
  },
  {
    assetId: 'HR-016',
    name: 'เครื่องถ่ายเอกสาร (Photocopier) เครื่องที่ 2 — RT06047',
    type: 'เครื่องถ่ายเอกสาร',
    department: 'HR',
    location: 'ออฟฟิศชั้น 2',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: 'RT06047',
    notes: ''
  },

  // ประเภทที่ 5: เครื่องทำลายกระดาษอัตโนมัติ (Automatic Paper Shredder) — 1 เครื่อง
  {
    assetId: 'HR-017',
    name: 'เครื่องทำลายกระดาษอัตโนมัติ (Paper Shredder) — 225C1',
    type: 'เครื่องทำลายกระดาษ',
    department: 'HR',
    location: 'ออฟฟิศชั้น 2',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: '225C1',
    notes: ''
  },

  // ประเภทที่ 6: เครื่องไมโครเวฟ (Microwave) — 2 เครื่อง
  {
    assetId: 'HR-018',
    name: 'เครื่องไมโครเวฟ — โรงอาหาร',
    type: 'ไมโครเวฟ',
    department: 'HR',
    location: 'โรงอาหาร',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: 'ไมโครเวฟ',
    notes: ''
  },
  {
    assetId: 'HR-019',
    name: 'เครื่องไมโครเวฟ R220 — โรงอาหาร',
    type: 'ไมโครเวฟ',
    department: 'HR',
    location: 'โรงอาหาร',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: 'R220',
    serialNumber: 'ไมโครเวฟ R220',
    notes: ''
  },

  // ประเภทที่ 7: เครื่องชงกาแฟอัตโนมัติ (Automatic Coffee Machine) — 2 เครื่อง
  {
    assetId: 'HR-020',
    name: 'เครื่องชงกาแฟอัตโนมัติ เครื่องที่ 1 — ออฟฟิศชั้น 2',
    type: 'เครื่องชงกาแฟอัตโนมัติ',
    department: 'HR',
    location: 'ออฟฟิศชั้น 2',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: '',
    notes: ''
  },
  {
    assetId: 'HR-021',
    name: 'เครื่องชงกาแฟอัตโนมัติ เครื่องที่ 2 — ออฟฟิศชั้น 2',
    type: 'เครื่องชงกาแฟอัตโนมัติ',
    department: 'HR',
    location: 'ออฟฟิศชั้น 2',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: '',
    notes: ''
  },

  // ประเภทที่ 8: กาต้มน้ำร้อน (Hot Water Kettle Machine) — 1 เครื่อง
  {
    assetId: 'HR-022',
    name: 'กาต้มน้ำร้อน (Hot Water Kettle) — โรงอาหาร',
    type: 'กาต้มน้ำร้อน',
    department: 'HR',
    location: 'โรงอาหาร',
    responsibleArea: '',
    responsiblePerson: 'จีรนันท์',
    responsiblePosition: '',
    brand: '',
    model: '',
    serialNumber: 'กาต้มน้ำร้อน',
    notes: ''
  }
];

module.exports = { HR_EQUIPMENTS };
