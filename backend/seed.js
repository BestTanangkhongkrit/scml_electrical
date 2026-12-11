/**
 * Seed Database with Complete SCML / JDE Peet's Structure
 * ครบทั้ง 7 แผนก และ 32 ประเภทเครื่องจักร/เครื่องใช้ไฟฟ้าตามมาตรฐาน JDE Peet's
 */

require('dotenv').config();
const DB = require('./database');
const { ALL_32_EQUIPMENT_TYPES, getChecklistForType } = require('./data/checklists');
const { HR_EQUIPMENTS } = require('./data/hrEquipments');

const DEPARTMENTS = ['PD', 'HR', 'MT1', 'UT', 'MT2', 'QAQC', 'SCWH'];
const TEMPLATE_DEPARTMENTS = ['PD', 'MT1', 'UT', 'MT2', 'QAQC', 'SCWH'];

const DEPT_LOCATIONS = {
  PD: 'สายการผลิตและบรรจุกาแฟ (Production Line A-C)',
  HR: 'อาคารสำนักงานและสวัสดิการ (Office & Facility)',
  MT1: 'โรงซ่อมบำรุงกลและไฟฟ้า 1 (Mechanical & Electrical Workshop)',
  UT: 'อาคารสาธารณูปโภค Chiller / Boiler / WTP (Utilities)',
  MT2: 'โรงซ่อมบำรุง 2 และงานแม่พิมพ์ CNC (Tooling & Machine Shop)',
  QAQC: 'ห้องปฏิบัติการตรวจสอบคุณภาพ (QA & QC Analytical Lab)',
  SCWH: 'คลังสินค้าวัตถุดิบและกระจายสินค้า (Supply Chain & Warehouse)'
};

const users = [
  {
    employeeId: 'EMP000',
    name: 'นายส้มโอ ผลดี (System Admin)',
    username: 'admin',
    password: 'admin1234',
    role: 'admin',
    department: 'SHE',
    responsibleArea: 'โรงงาน SCML ทั้งหมด (ฉะเชิงเทรา)',
    phone: '038-575600',
    isActive: true
  },
  {
    employeeId: 'SHE001',
    name: 'นายสมชาย ปลอดภัย (เจ้าหน้าที่ความปลอดภัย จป.วิชาชีพ)',
    username: 'she',
    password: 'she1234',
    role: 'she',
    department: 'SHE',
    responsibleArea: 'ฝ่ายความปลอดภัย อาชีวอนามัย และสิ่งแวดล้อม',
    phone: '038-575601',
    isActive: true
  },
  {
    employeeId: 'PD001',
    name: 'นายวิชัย สุวรรณ (ตัวแทน PD)',
    username: 'rep_pd',
    password: 'rep1234',
    role: 'representative',
    department: 'PD',
    responsibleArea: 'ไลน์การผลิต A-B และห้องควบคุม',
    phone: '038-575605',
    isActive: true
  },
  {
    employeeId: 'HR001',
    name: 'นางสาวสุดา ใจดี (ตัวแทน HR)',
    username: 'rep_hr',
    password: 'rep1234',
    role: 'representative',
    department: 'HR',
    responsibleArea: 'สำนักงานใหญ่, โรงอาหาร, อาคารสวัสดิการ',
    phone: '038-575606',
    isActive: true
  },
  {
    employeeId: 'MT1001',
    name: 'นายสมศักดิ์ ช่างทอง (ตัวแทน MT1)',
    username: 'rep_mt1',
    password: 'rep1234',
    role: 'representative',
    department: 'MT1',
    responsibleArea: 'โรงซ่อมบำรุง 1, แผนกกลึง และงานไฟฟ้า',
    phone: '038-575607',
    isActive: true
  },
  {
    employeeId: 'UT001',
    name: 'นายประสิทธิ์ สุขสมบัติ (ตัวแทน UT)',
    username: 'rep_ut',
    password: 'rep1234',
    role: 'representative',
    department: 'UT',
    responsibleArea: 'ห้อง Boiler, Chiller, ปั๊มน้ำดิบ และบำบัดน้ำเสีย',
    phone: '038-575608',
    isActive: true
  },
  {
    employeeId: 'MT2001',
    name: 'นายธีรพล ช่างแม่พิมพ์ (ตัวแทน MT2)',
    username: 'rep_mt2',
    password: 'rep1234',
    role: 'representative',
    department: 'MT2',
    responsibleArea: 'อาคารซ่อมบำรุง 2 และงานกลึง CNC',
    phone: '038-575609',
    isActive: true
  },
  {
    employeeId: 'QA001',
    name: 'นางสาวกานดา ตรวจสอบ (ตัวแทน QA&QC)',
    username: 'rep_qaqc',
    password: 'rep1234',
    role: 'representative',
    department: 'QAQC',
    responsibleArea: 'ห้องปฏิบัติการ QC และแล็บทดสอบ',
    phone: '038-575610',
    isActive: true
  },
  {
    employeeId: 'SC001',
    name: 'นายมานพ คลังทอง (ตัวแทน SC&WH)',
    username: 'rep_scwh',
    password: 'rep1234',
    role: 'representative',
    department: 'SCWH',
    responsibleArea: 'คลังสินค้า A-B และลานขนถ่ายสินค้า',
    phone: '038-575611',
    isActive: true
  }
];

// ข้อมูลแม่แบบเครื่องใช้ไฟฟ้า 32 ประเภทมาตรฐาน JDE Peet's
const TEMPLATE_32_EQUIPMENTS = [
  { type: 'แผงควบคุมกระแสไฟฟ้า', name: 'ตู้ควบคุมระบบไฟฟ้าประจำพื้นที่ (Electrical Panel MDB)', brand: 'Schneider Electric', model: 'Prisma Plus' },
  { type: 'เครนและรอก', name: 'รอกโซ่ไฟฟ้ายกของ (Electric Chain Hoist)', brand: 'Demag', model: 'DC-Pro 2T' },
  { type: 'เครื่องเชื่อมไฟฟ้า', name: 'เครื่องเชื่อมไฟฟ้าอินเวอร์เตอร์ (Inverter Welder)', brand: 'Jasik', model: 'TIG-200' },
  { type: 'สว่านไฟฟ้า', name: 'สว่านกระแทกไฟฟ้ามือถือ (Electrical Drill)', brand: 'Makita', model: 'HP1630' },
  { type: 'สกัดไฟฟ้า', name: 'สกัดไฟฟ้าสกัดคอนกรีต (Electric Demolition Hammer)', brand: 'Bosch', model: 'GSH 500' },
  { type: 'เครื่องตัดไฟเบอร์', name: 'เครื่องตัดไฟเบอร์ตัดเหล็กและท่อ (Mobile Cutting)', brand: 'Maktec', model: 'MT243' },
  { type: 'เลื่อยวงเดือน', name: 'เลื่อยวงเดือนไฟฟ้า 7 นิ้ว (Circular Saw)', brand: 'Makita', model: '5806B' },
  { type: 'เลื่อยจิ๊กซอว์', name: 'เลื่อยจิ๊กซอว์ไฟฟ้าตัดฉลุ (Jig Saw)', brand: 'Bosch', model: 'GST 65 E' },
  { type: 'เครื่องดูดฝุ่น', name: 'เครื่องดูดฝุ่นอุตสาหกรรมแห้ง-เปียก (Vacuum Cleaner)', brand: 'Karcher', model: 'NT 30/1' },
  { type: 'เครื่องเจียร์ไฟฟ้า', name: 'เครื่องเจียร์ไฟฟ้ามือถือ 4 นิ้ว (Angle Grinder)', brand: 'Makita', model: '9553NB' },
  { type: 'สว่านแท่น', name: 'สว่านแท่นไฟฟ้าตั้งโต๊ะความแม่นยำสูง (Drill Press)', brand: 'Bosch', model: 'PBD 40' },
  { type: 'เครื่องขัดพื้น', name: 'เครื่องขัดล้างพื้นโรงงานอัตโนมัติ (Floor Scrubber)', brand: 'Nilfisk', model: 'SC500' },
  { type: 'ปั๊มลม', name: 'ปั๊มลมลูกสูบอัดอากาศ (Piston Air Compressor)', brand: 'Puma', model: 'PP-230' },
  { type: 'ไฟส่องสว่าง', name: 'โคมไฟสปอตไลท์ส่องสว่างพื้นที่ (Spotlight Floodlight)', brand: 'Philips', model: 'Tango G3 LED' },
  { type: 'เครื่องเป่าลม', name: 'เครื่องเป่าลมทำความสะอาด (Blower)', brand: 'Makita', model: 'UB1103' },
  { type: 'พัดลมดูดอากาศ', name: 'พัดลมดูดอากาศระบายความร้อนติดผนัง (Exhaust Fan)', brand: 'Mitsubishi', model: 'EX-25SH' },
  { type: 'เครื่องเจียรแบบตั้งโต๊ะ', name: 'เครื่องเจียรแบบตั้งโต๊ะหินคู่ (Bench Grinder)', brand: 'Hitachi', model: 'GB-602' },
  { type: 'พัดลมอุตสาหกรรม', name: 'พัดลมอุตสาหกรรมระบายอากาศ 3 ขา (Industrial Fan)', brand: 'Hatari', model: 'IQ22M1' },
  { type: 'เครื่องต๊าปเกลียว', name: 'เครื่องต๊าปเกลียวท่อประปาและท่อลม (Threading Machine)', brand: 'Rex', model: 'NT50A' },
  { type: 'เครื่องวัดความชื้น', name: 'เครื่องวัดความชื้นระบบฮาโลเจน (Moisture Analyzer)', brand: 'Ohaus', model: 'MB90' },
  { type: 'เครื่องชั่ง', name: 'เครื่องชั่งน้ำหนักดิจิทัลความเที่ยงตรงสูง (Weighting Machine)', brand: 'Mettler Toledo', model: 'BBA231' },
  { type: 'เครื่องทดสอบการรั่ว', name: 'เครื่องทดสอบการรั่วซึมสูญญากาศ (Leak Test Machine)', brand: 'Labthink', model: 'MFY-01' },
  { type: 'กาต้มน้ำร้อน', name: 'กาต้มน้ำร้อนไฟฟ้าสเตนเลสสตีล (Hot Water Kettle)', brand: 'Tefal', model: 'Safe Tea 1.7L' },
  { type: 'ตู้กดน้ำดื่ม', name: 'ตู้กดน้ำดื่มสวัสดิการ ร้อน-เย็น (Water Dispenser)', brand: 'Mazuma', model: 'DP-880' },
  { type: 'Personnel Lift (รถกระเช้า)', name: 'รถกระเช้าไฟฟ้าสำหรับงานที่สูง (Personnel Boom Lift)', brand: 'Genie', model: 'GS-1930' },
  { type: 'เครื่องชงกาแฟอัตโนมัติ', name: 'เครื่องชงกาแฟเอสเพรสโซอัตโนมัติ (Auto Coffee Machine)', brand: 'DeLonghi', model: 'Magnifica S' },
  { type: 'ไมโครเวฟ', name: 'เตาอบไมโครเวฟอุ่นอาหาร (Microwave Oven)', brand: 'Sharp', model: 'R-2200F' },
  { type: 'เครื่องถ่ายเอกสาร', name: 'เครื่องถ่ายเอกสารมัลติฟังก์ชันเน็ตเวิร์ก (Photocopier)', brand: 'Fuji Xerox', model: 'ApeosPort C3060' },
  { type: 'เครื่องทำลายกระดาษ', name: 'เครื่องทำลายเอกสารอัตโนมัติ (Paper Shredder)', brand: 'Fellowes', model: '79Ci' },
  { type: 'เครื่องเคลือบกระดาษ', name: 'เครื่องเคลือบบัตรและเอกสารความร้อน (Laminating Machine)', brand: 'GBC', model: 'Fusion 3000L' },
  { type: 'พัดลมไอเย็น', name: 'พัดลมไอเย็นเคลื่อนที่ขนาดใหญ่ (Cooler Fan)', brand: 'Masterkool', model: 'MIK-20EX' },
  { type: 'ตู้เย็น', name: 'ตู้เย็น 2 ประตูและเครื่องทำน้ำแข็ง (Refrigerator & Ice Maker)', brand: 'Toshiba', model: 'GR-B22' }
];

async function seed() {
  await DB.connect();

  console.log('🧹 เคลียร์ข้อมูลเดิมเพื่อสร้างข้อมูลใหม่ที่สมบูรณ์ (FK-safe order)...');
  await DB.AzureBlobLog.deleteMany({});
  await DB.StickerRecord.deleteMany({});
  await DB.Inspection.deleteMany({});
  await DB.Equipment.deleteMany({});
  await DB.User.deleteMany({});

  console.log('👥 กำลังสร้างผู้ใช้งานตั้งต้นสำหรับ 7 แผนก...');
  const createdUsers = {};
  for (const u of users) {
    const doc = await DB.User.create(u);
    createdUsers[u.username] = doc;
  }
  console.log(`✅ สร้างผู้ใช้งานครบ ${users.length} คน (Admin, จป. SHE และตัวแทนทั้ง 7 แผนก)`);

  console.log('⚡ กำลังสร้างทะเบียนเครื่องใช้ไฟฟ้า (HR 22 เครื่อง 8 ประเภท + 6 แผนกอื่น แผนกละ 32 ประเภท)...');
  const createdEquips = [];

  for (const dept of DEPARTMENTS) {
    if (dept === 'HR') {
      for (const item of HR_EQUIPMENTS) {
        const doc = await DB.Equipment.create({
          assetId: item.assetId,
          name: item.name,
          type: item.type,
          department: 'HR',
          location: item.location || '',
          responsibleArea: item.responsibleArea || '',
          responsiblePerson: item.responsiblePerson || '',
          responsiblePosition: item.responsiblePosition || '',
          brand: item.brand || '',
          model: item.model || '',
          serialNumber: item.serialNumber || '',
          notes: item.notes || '',
          createdAt: new Date().toISOString()
        });
        createdEquips.push(doc);
      }
      continue;
    }

    let indexInDept = 1;
    for (const item of TEMPLATE_32_EQUIPMENTS) {
      const assetId = `${dept}-${String(indexInDept).padStart(3, '0')}`;
      const doc = await DB.Equipment.create({
        assetId,
        name: `${item.name} (${dept})`,
        type: item.type,
        department: dept,
        location: `${DEPT_LOCATIONS[dept]} - จุดติดตั้งที่ ${indexInDept}`,
        brand: item.brand,
        model: item.model,
        serialNumber: `SN-${dept}-${2024000 + indexInDept}`,
        purchaseYear: 2023,
        createdAt: new Date().toISOString()
      });
      createdEquips.push(doc);
      indexInDept++;
    }
  }

  console.log(`✅ สร้างทะเบียนเครื่องมือและอุปกรณ์ไฟฟ้าครบ ${createdEquips.length} รายการ (HR 22 เครื่อง + 6 แผนกอื่น 192 เครื่อง)`);

  // Seed realistic sample inspections for current month (HR starts clean at 0/22)
  const currentMonth = new Date().toISOString().slice(0, 7);
  console.log(`📋 กำลังจำลองข้อมูลผลการตรวจเช็คประจำเดือน ${currentMonth} สำหรับแผนกตัวอย่าง (HR เริ่มต้น 0/22)...`);

  const deptReps = {
    PD: createdUsers.rep_pd,
    HR: createdUsers.rep_hr,
    MT1: createdUsers.rep_mt1,
    UT: createdUsers.rep_ut,
    MT2: createdUsers.rep_mt2,
    QAQC: createdUsers.rep_qaqc,
    SCWH: createdUsers.rep_scwh
  };

  const samplePhoto = '/uploads/sample_inspection_proof.png';
  const inspectionsByDept = { PD: [], MT1: [], UT: [], MT2: [], QAQC: [], SCWH: [] };

  // Inspect 8 equipments per template department (HR left empty ready for real inspection)
  for (const dept of TEMPLATE_DEPARTMENTS) {
    const equipsInDept = createdEquips.filter(e => e.department === dept);
    const rep = deptReps[dept];

    // Pick 8 varied equipments from each dept to inspect
    const toInspect = [0, 1, 2, 8, 12, 17, 20, 23]; // e.g. panel, crane, welding, vacuum, compressor, industrial fan, scale, water dispenser

    for (const idx of toInspect) {
      const eq = equipsInDept[idx];
      if (!eq) continue;

      const rawChecklist = getChecklistForType(eq.type, eq.name);
      const isDefective = (idx === 12); // e.g. air compressor has minor defect

      const checklistData = rawChecklist.map((item, itemIdx) => {
        if (isDefective && itemIdx === 2) {
          return { item: `${itemIdx + 1}. ${item}`, status: 'fail', note: 'สายไฟมีรอยปริแตกใกล้หัวปลั๊ก ต้องซ่อมแซม' };
        }
        return { item: `${itemIdx + 1}. ${item}`, status: 'pass', note: '' };
      });

      const inspection = await DB.Inspection.create({
        equipment: eq._id || eq.id,
        equipmentAssetId: eq.assetId,
        equipmentName: eq.name,
        equipmentCategory: eq.type,
        department: eq.department,
        responsibleArea: eq.location,
        inspector: rep._id || rep.id,
        inspectorName: rep.name,
        inspectionMonth: currentMonth,
        checklist: checklistData,
        overallResult: isDefective ? 'fail' : 'pass',
        photosBefore: [],
        photosAfter: [samplePhoto],
        hasDefect: isDefective,
        defectDescription: isDefective ? 'สายไฟชำรุดมีรอยแยกของฉนวนภายนอก' : '',
        repairStatus: isDefective ? 'pending' : 'none',
        notes: isDefective ? 'แจ้งฝ่ายซ่อมบำรุงเข้าพันเทปและเปลี่ยนปลั๊กใหม่' : 'สภาพดีเยี่ยมพร้อมใช้งานตามมาตรฐานความปลอดภัย SCML',
        submittedAt: new Date(Date.now() - (idx * 3600000 * 4)).toISOString()
      });

      await DB.Equipment.findByIdAndUpdate(eq._id || eq.id, {
        lastInspectedAt: inspection.submittedAt
      });

      inspectionsByDept[dept].push(inspection);
    }
  }

  const totalInspections = Object.values(inspectionsByDept).reduce((sum, arr) => sum + arr.length, 0);
  console.log(`✅ สร้างข้อมูลผลการตรวจเช็คตัวอย่างสำเร็จ ${totalInspections} รายการ`);

  // Create Sticker records for template departments (HR starts clean)
  console.log('🏷️ กำลังสร้างข้อมูลคำขอเบิกสติกเกอร์ตัวอย่าง (แผนก HR เริ่มต้นยังไม่มีคำขอเบิก)...');
  const stickerConfigs = [
    { dept: 'PD', status: 'affixed', approvedCount: 7, affixedCount: 7, notes: 'ติดสติกเกอร์ครบถ้วนทุกเครื่องในไลน์ผลิตแล้ว' },
    { dept: 'MT1', status: 'affixed', approvedCount: 7, affixedCount: 7, notes: 'ช่างซ่อมบำรุงติดสติกเกอร์ความปลอดภัยครบถ้วน' },
    { dept: 'UT', status: 'pending', approvedCount: 0, affixedCount: 0, notes: 'ตัวแทนส่งคำขอเบิก รอ จป. ตรวจสอบอนุมัติ' },
    { dept: 'MT2', status: 'approved', approvedCount: 7, affixedCount: 5, notes: 'อนุมัติเรียบร้อย อยู่ระหว่างติดเครื่องจักร' },
    { dept: 'QAQC', status: 'affixed', approvedCount: 7, affixedCount: 7, notes: 'ติดสติกเกอร์รับรองในห้องแล็บครบทุกเครื่อง' },
    { dept: 'SCWH', status: 'pending', approvedCount: 0, affixedCount: 0, notes: 'ส่งขอเบิกสติกเกอร์รอบประจำเดือน รออนุมัติ' }
  ];

  for (const cfg of stickerConfigs) {
    const rep = deptReps[cfg.dept];
    const deptInspections = inspectionsByDept[cfg.dept] || [];
    const passed = deptInspections.filter(i => i.overallResult === 'pass');

    await DB.StickerRecord.create({
      department: cfg.dept,
      month: currentMonth,
      quantityRequested: passed.length,
      quantityApproved: cfg.approvedCount,
      inspections: passed.map(i => i._id || i.id),
      requestedBy: rep._id || rep.id,
      requestedByName: rep.name,
      requestedAt: new Date().toISOString(),
      approvedBy: cfg.status !== 'pending' ? (createdUsers.she._id || createdUsers.she.id) : null,
      approvedByName: cfg.status !== 'pending' ? createdUsers.she.name : '',
      approvedAt: cfg.status !== 'pending' ? new Date().toISOString() : null,
      affixedConfirmedBy: cfg.status === 'affixed' ? rep.name : '',
      affixedAt: cfg.status === 'affixed' ? new Date().toISOString() : null,
      status: cfg.status,
      notes: cfg.notes
    });
  }

  console.log('✅ สร้างข้อมูลสติกเกอร์ตัวอย่างเรียบร้อย');
  console.log('\n🎉 ข้อมูลเริ่มต้นทั้งหมดถูกสร้างและบันทึกเข้าสู่ SQL Database เรียบร้อยแล้ว!');
  console.log('   - บัญชีผู้ใช้: 9 บัญชี (Admin, SHE, และ 7 ตัวแทนแผนก)');
  console.log(`   - เครื่องใช้ไฟฟ้า: ${createdEquips.length} เครื่อง (แผนก HR 22 เครื่อง 8 ประเภท + 6 แผนกอื่น แผนกละ 32 เครื่อง)`);
  console.log(`   - ผลการตรวจเช็ค: ${totalInspections} รายการ (HR เริ่มต้น 0/22 พร้อมตรวจจริง)`);
  console.log(`   - บันทึกสติกเกอร์: ${stickerConfigs.length} รายการ`);
}

if (require.main === module) {
  seed()
    .then(() => process.exit(0))
    .catch(err => {
      console.error('❌ เกิดข้อผิดพลาดในการรัน seed:', err);
      process.exit(1);
    });
}

module.exports = seed;
