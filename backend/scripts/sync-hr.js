/**
 * Sync HR Department Equipments (22 items, 8 types) & Reset HR Inspections/Stickers
 * Safe to run against either Local SQL Emulation or Microsoft Azure SQL Database.
 * Does not modify users or the other 6 departments (PD, MT1, UT, MT2, QAQC, SCWH).
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const DB = require('../database');
const { HR_EQUIPMENTS } = require('../data/hrEquipments');

async function syncHr() {
  await DB.connect();

  console.log('🧹 กำลังล้างข้อมูลผลการตรวจและสติกเกอร์เดิมของแผนก HR...');
  await DB.StickerRecord.deleteMany({ department: 'HR' });
  await DB.Inspection.deleteMany({ department: 'HR' });
  await DB.Equipment.deleteMany({ department: 'HR' });

  console.log('⚡ กำลังเพิ่มทะเบียนเครื่องใช้ไฟฟ้าแผนก HR ชุดใหม่ (22 เครื่อง 8 ประเภท)...');
  const now = new Date().toISOString();
  for (const item of HR_EQUIPMENTS) {
    await DB.Equipment.create({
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
      createdAt: now
    });
  }

  console.log(`✅ อัปเดตแผนก HR เรียบร้อยแล้ว (${HR_EQUIPMENTS.length} เครื่อง, ผลตรวจเริ่มต้น 0/${HR_EQUIPMENTS.length})`);
}

if (require.main === module) {
  syncHr()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ Sync HR failed:', err);
      process.exit(1);
    });
}

module.exports = syncHr;
