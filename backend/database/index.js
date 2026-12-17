const { azureSqlDb, collections: azureCollections } = require('./azureSqlDb');
const localSqlModule = require('./sqlDb');

let activeMode = 'local'; // 'azure-sql' | 'local'

function getActiveCollections() {
  return activeMode === 'azure-sql' ? azureCollections : localSqlModule.collections;
}

const DB = {
  get User() {
    return getActiveCollections().User;
  },
  get Equipment() {
    return getActiveCollections().Equipment;
  },
  get Inspection() {
    return getActiveCollections().Inspection;
  },
  get StickerRecord() {
    return getActiveCollections().StickerRecord;
  },
  get AzureBlobLog() {
    return getActiveCollections().AzureBlobLog;
  },
  get EquipmentType() {
    return getActiveCollections().EquipmentType;
  },
  get Department() {
    return getActiveCollections().Department;
  },
  get AppSetting() {
    return getActiveCollections().AppSetting;
  },
  get mode() {
    return activeMode;
  },

  async connect() {
    const isProd = process.env.NODE_ENV === 'production';
    const allowLocalFallback = process.env.ALLOW_LOCAL_DB_FALLBACK === 'true';

    if (azureSqlDb.isConfigured()) {
      await azureSqlDb.connect();
      activeMode = 'azure-sql';
      const status = azureSqlDb.getStatus();
      console.log('======================================================================');
      console.log('🗄️  Connected to Microsoft Azure SQL Database');
      console.log(`   Server  : ${status.server}`);
      console.log(`   Database: ${status.database}`);
      console.log('   Tables  : users, equipments, inspections, stickers, azure_blob_logs');
      console.log('======================================================================');
      return activeMode;
    }

    if (isProd && !allowLocalFallback) {
      throw new Error(
        'AZURE_SQL_CONNECTION_STRING (or AZURE_SQL_SERVER + AZURE_SQL_DATABASE) is required when NODE_ENV=production. ' +
        'Set ALLOW_LOCAL_DB_FALLBACK=true only if you intentionally want ephemeral local storage.'
      );
    }

    activeMode = 'local';
    console.log('======================================================================');
    console.log('🗄️  Local SQL Emulation Engine Active (Development Mode)');
    console.log('   Tip: Set AZURE_SQL_CONNECTION_STRING in .env / Azure App Settings');
    console.log('        to connect to Microsoft Azure SQL Database.');
    console.log('======================================================================');
    return activeMode;
  },

  async ping() {
    if (activeMode === 'azure-sql') {
      return await azureSqlDb.ping();
    }
    return true;
  },

  getStatus() {
    if (activeMode === 'azure-sql') {
      return azureSqlDb.getStatus();
    }
    return {
      engine: 'Local SQL Emulation (Development)',
      mode: 'Local Emulation',
      isLiveConfigured: false,
      connected: true,
      schemaFile: 'database/schema.sql',
      liveDumpFile: 'data/scml_safety_database.sql',
      azureSqlCompatible: true
    };
  }
};

module.exports = DB;
