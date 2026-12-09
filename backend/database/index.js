const sqlDbModule = require('./sqlDb');

let isMongooseActive = false;

const DB = {
  get User() {
    return sqlDbModule.collections.User;
  },
  get Equipment() {
    return sqlDbModule.collections.Equipment;
  },
  get Inspection() {
    return sqlDbModule.collections.Inspection;
  },
  get StickerRecord() {
    return sqlDbModule.collections.StickerRecord;
  },
  get AzureBlobLog() {
    return sqlDbModule.collections.AzureBlobLog;
  },
  get sql() {
    return sqlDbModule.sqlDb;
  },
  async connect() {
    console.log('======================================================================');
    console.log('🗄️  SQL Database Engine Initialized (scml_safety_database.sql)');
    console.log('   Tables: users, equipments, inspections, stickers, azure_blob_logs');
    console.log('   Ready for Microsoft Azure SQL Database / ANSI-SQL Export');
    console.log('======================================================================');
    return 'sql';
  }
};

module.exports = DB;
