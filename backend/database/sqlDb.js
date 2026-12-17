const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { computeNextAvailableAssetId } = require('../utils/assetId');
const { isBcryptHash, prepareUserPasswordWrite } = require('../utils/passwordVault');

const DATA_DIR = path.join(__dirname, '../data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const SQL_DUMP_PATH = path.join(DATA_DIR, 'scml_safety_database.sql');

/**
 * SQL Database Engine & Manager for E-Electrical Safety Inspection System
 * Stores relational SQL tables with live SQL dump generator for Azure SQL / MySQL / PostgreSQL
 */
class SqlDatabase {
  constructor() {
    this.tables = {
      users: new SqlTable('users'),
      equipments: new SqlTable('equipments'),
      inspections: new SqlTable('inspections'),
      stickers: new SqlTable('stickers'),
      azure_blob_logs: new SqlTable('azure_blob_logs'),
      equipment_types: new SqlTable('equipment_types'),
      departments: new SqlTable('departments'),
      app_settings: new SqlTable('app_settings')
    };
    this.initSqlDump();
  }

  initSqlDump() {
    this.exportSqlDump();
  }

  /**
   * Generates a complete standard SQL dump file for direct import into
   * Microsoft Azure SQL Database / MSSQL / MySQL / PostgreSQL
   */
  exportSqlDump() {
    try {
      let sql = `-- =====================================================================\n`;
      sql += `-- SCML (Thailand) Co., Ltd. - E-Electrical Safety Inspection System\n`;
      sql += `-- Microsoft Azure SQL Database / ANSI-SQL Live Export\n`;
      sql += `-- Generated: ${new Date().toISOString()}\n`;
      sql += `-- =====================================================================\n\n`;

      const schemaPath = path.join(__dirname, 'schema.sql');
      if (fs.existsSync(schemaPath)) {
        sql += fs.readFileSync(schemaPath, 'utf-8') + '\n\n';
      }

      for (const [tableName, table] of Object.entries(this.tables)) {
        const rows = table._read();
        if (rows.length === 0) continue;

        sql += `-- Table Data: ${tableName} (${rows.length} records)\n`;
        for (const row of rows) {
          const keys = Object.keys(row).filter(k => !k.startsWith('_') || k === '_id');
          const cleanKeys = keys.map(k => k === '_id' ? 'id' : k.replace(/[A-Z]/g, m => '_' + m.toLowerCase()));
          const values = keys.map(k => {
            const v = row[k];
            if (v === null || v === undefined) return 'NULL';
            if (typeof v === 'boolean') return v ? '1' : '0';
            if (typeof v === 'number') return v;
            if (typeof v === 'object') return `'${JSON.stringify(v).replace(/'/g, "''")}'`;
            return `'${String(v).replace(/'/g, "''")}'`;
          });
          sql += `INSERT INTO ${tableName} (${cleanKeys.join(', ')}) VALUES (${values.join(', ')});\n`;
        }
        sql += '\n';
      }

      fs.writeFileSync(SQL_DUMP_PATH, sql, 'utf-8');
    } catch (err) {
      console.warn('Could not generate SQL dump:', err.message);
    }
  }

  /**
   * Run raw SQL-like query
   */
  async query(rawSql, params = []) {
    const trimmed = rawSql.trim().toUpperCase();
    if (trimmed.startsWith('SELECT')) {
      const match = rawSql.match(/FROM\s+([a-zA-Z_]+)/i);
      const tableName = match ? match[1].toLowerCase() : null;
      if (tableName && this.tables[tableName]) {
        return { rows: this.tables[tableName]._read() };
      }
    }
    return { rows: [], message: 'Query executed successfully' };
  }
}

class SqlTable {
  constructor(name) {
    this.name = name;
    this.filePath = path.join(DATA_DIR, `${name}.json`);
    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(this.filePath, JSON.stringify([], null, 2), 'utf-8');
    }
  }

  _read() {
    try {
      const data = fs.readFileSync(this.filePath, 'utf-8');
      return JSON.parse(data || '[]');
    } catch {
      return [];
    }
  }

  _write(items) {
    fs.writeFileSync(this.filePath, JSON.stringify(items, null, 2), 'utf-8');
    // Asynchronously update SQL dump
    setImmediate(() => sqlDbInstance.exportSqlDump());
  }

  _matches(item, query = {}) {
    for (const [key, val] of Object.entries(query)) {
      if (val === undefined || val === null) continue;
      if (key === 'isActive' && val === true) {
        if (item.isActive === false) return false;
        continue;
      }
      if (key === 'isSuspended' && val === false) {
        if (item.isSuspended === true) return false;
        continue;
      }
      if (key === '_id' || key === 'id') {
        const idVal = val?._id || val;
        if (item._id !== String(idVal) && item.id !== String(idVal)) return false;
      } else if (typeof val === 'object' && val.$in && Array.isArray(val.$in)) {
        const itemVal = String(item[key]);
        const inVals = val.$in.map(v => String(v._id || v));
        if (!inVals.includes(itemVal)) return false;
      } else {
        if (item[key] !== val) return false;
      }
    }
    return true;
  }

  _wrapDoc(doc) {
    if (!doc) return null;
    const cloned = { ...doc };
    if (!cloned.id && cloned._id) cloned.id = cloned._id;
    if (this.name === 'equipments' && !Array.isArray(cloned.photos)) {
      cloned.photos = [];
    }
    if (this.name === 'inspections') {
      if (!Array.isArray(cloned.editHistory)) cloned.editHistory = [];
      if (cloned.inspectorDepartment === undefined) cloned.inspectorDepartment = '';
      if (cloned.isCrossDepartment === undefined) cloned.isCrossDepartment = false;
      if (cloned.crossDepartmentReason === undefined) cloned.crossDepartmentReason = '';
    }
    if (this.name === 'equipment_types') {
      if (!Array.isArray(cloned.items)) cloned.items = [];
      if (cloned.isBuiltin === undefined) cloned.isBuiltin = false;
      if (!cloned.frequency) cloned.frequency = 'monthly';
      if (!cloned.optionStyle) cloned.optionStyle = 'pass_fail';
      if (cloned.allowNa === undefined) cloned.allowNa = true;
      if (cloned.requirePhoto === undefined) cloned.requirePhoto = true;
      if (cloned.isActive === undefined) cloned.isActive = true;
      if (cloned.sortOrder === undefined) cloned.sortOrder = 100;
    }
    if (this.name === 'users') {
      if (!cloned.role) cloned.role = 'inspector';
      if (cloned.position === undefined || cloned.position === null) cloned.position = '';
      for (const permKey of ['canAddEquipment', 'canEditEquipment', 'canDeleteEquipment', 'canCrossDepartmentInspect']) {
        if (cloned[permKey] === undefined || cloned[permKey] === null) {
          cloned[permKey] = null;
        } else {
          cloned[permKey] = Boolean(cloned[permKey]);
        }
      }
      if (!cloned.permissionExpiries || Array.isArray(cloned.permissionExpiries) || typeof cloned.permissionExpiries !== 'object') {
        cloned.permissionExpiries = {};
      }
      if (cloned.encryptedPassword === undefined || cloned.encryptedPassword === null) {
        cloned.encryptedPassword = '';
      }
      cloned.isPinned = Boolean(cloned.isPinned);
      cloned.pinnedAt = cloned.pinnedAt || null;
      cloned.matchPassword = async function (entered) {
        return await bcrypt.compare(entered, this.password);
      };
    }
    if (this.name === 'departments') {
      if (!cloned.shortName) cloned.shortName = cloned.name || cloned.code || '';
      if (cloned.isBuiltin === undefined) cloned.isBuiltin = false;
      if (cloned.isActive === undefined) cloned.isActive = true;
      if (cloned.sortOrder === undefined) cloned.sortOrder = 100;
    }
    if (this.name === 'stickers') {
      if (cloned.subUnit === undefined || cloned.subUnit === null) cloned.subUnit = '';
    }
    return cloned;
  }

  async countDocuments(query = {}) {
    const items = this._read();
    return items.filter(it => this._matches(it, query)).length;
  }

  async deleteMany(query = {}) {
    if (Object.keys(query).length === 0) {
      this._write([]);
      return { acknowledged: true, deletedCount: 0 };
    }
    const items = this._read();
    const kept = items.filter(it => !this._matches(it, query));
    this._write(kept);
    return { acknowledged: true, deletedCount: items.length - kept.length };
  }

  async create(doc) {
    const items = this._read();
    const id = doc._id ? String(doc._id) : (doc.id ? String(doc.id) : uuidv4());
    const newDoc = {
      ...doc,
      _id: id,
      id: id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Auto hash password + store AES-GCM encrypted vault for users if plain text
    if (this.name === 'users' && newDoc.password && !isBcryptHash(newDoc.password)) {
      const prepared = await prepareUserPasswordWrite(newDoc.password);
      newDoc.password = prepared.password;
      if (newDoc.encryptedPassword === undefined && prepared.encryptedPassword) {
        newDoc.encryptedPassword = prepared.encryptedPassword;
      }
    }

    // Defaults for equipment
    if (this.name === 'equipments') {
      if (newDoc.isActive === undefined) newDoc.isActive = true;
      if (newDoc.isSuspended === undefined) newDoc.isSuspended = false;
      if (newDoc.suspendedReason === undefined) newDoc.suspendedReason = '';
      if (newDoc.subDepartment === undefined) newDoc.subDepartment = '';
      if (newDoc.workZone === undefined) newDoc.workZone = '';
      if (!Array.isArray(newDoc.photos)) newDoc.photos = [];
      if (!newDoc.assetId && newDoc.department) {
        newDoc.assetId = computeNextAvailableAssetId(items, newDoc.department).nextAssetId;
      }
    }

    // Defaults for user
    if (this.name === 'users') {
      if (newDoc.encryptedPassword === undefined) newDoc.encryptedPassword = '';
      if (!newDoc.role) newDoc.role = 'inspector';
      if (newDoc.isActive === undefined) newDoc.isActive = true;
      if (newDoc.isPinned === undefined) newDoc.isPinned = false;
      if (newDoc.pinnedAt === undefined) newDoc.pinnedAt = null;
      if (!newDoc.responsibleArea) newDoc.responsibleArea = '';
      if (!newDoc.position) newDoc.position = '';
    }

    // Defaults for departments
    if (this.name === 'departments') {
      if (newDoc.code) newDoc.code = String(newDoc.code).trim().toUpperCase();
      if (!newDoc.shortName) newDoc.shortName = newDoc.name || newDoc.code || '';
      if (newDoc.isBuiltin === undefined) newDoc.isBuiltin = false;
      if (newDoc.isActive === undefined) newDoc.isActive = true;
      if (newDoc.sortOrder === undefined) newDoc.sortOrder = 100;
      if (newDoc.updatedBy === undefined) newDoc.updatedBy = '';
    }

    // Defaults for stickers
    if (this.name === 'stickers') {
      newDoc.subUnit = newDoc.subUnit ? String(newDoc.subUnit).trim().toUpperCase() : '';
      if (newDoc.quantityRequested === undefined && newDoc.requestedCount !== undefined) {
        newDoc.quantityRequested = newDoc.requestedCount;
      }
      if (newDoc.quantityApproved === undefined && newDoc.approvedCount !== undefined) {
        newDoc.quantityApproved = newDoc.approvedCount;
      }
      if (!newDoc.requestedAt) newDoc.requestedAt = new Date().toISOString();
      if (!newDoc.inspections) newDoc.inspections = [];
    }

    // Auto stickerEligible and variables for inspections
    if (this.name === 'inspections') {
      if (doc.overallResult) {
        newDoc.stickerEligible = doc.overallResult === 'pass';
      }
      if (!newDoc.inspectionFrequency) newDoc.inspectionFrequency = 'monthly';
      if (newDoc.inspectionDate === undefined) newDoc.inspectionDate = '';
      if (newDoc.inspectorDepartment === undefined) newDoc.inspectorDepartment = '';
      if (newDoc.isCrossDepartment === undefined) newDoc.isCrossDepartment = false;
      if (newDoc.crossDepartmentReason === undefined) newDoc.crossDepartmentReason = '';
      if (newDoc.hasDefect === undefined) newDoc.hasDefect = false;
      if (newDoc.stickerIssued === undefined) newDoc.stickerIssued = false;
      if (newDoc.stickerAffixed === undefined) newDoc.stickerAffixed = false;
      if (!Array.isArray(newDoc.editHistory)) newDoc.editHistory = [];
    }

    // Defaults for equipment_types
    if (this.name === 'equipment_types') {
      if (newDoc.isBuiltin === undefined) newDoc.isBuiltin = false;
      if (!newDoc.frequency) newDoc.frequency = 'monthly';
      if (!newDoc.optionStyle) newDoc.optionStyle = 'pass_fail';
      if (newDoc.allowNa === undefined) newDoc.allowNa = true;
      if (newDoc.requirePhoto === undefined) newDoc.requirePhoto = true;
      if (newDoc.description === undefined) newDoc.description = '';
      if (!Array.isArray(newDoc.items)) newDoc.items = [];
      if (newDoc.sortOrder === undefined) newDoc.sortOrder = 100;
      if (newDoc.isActive === undefined) newDoc.isActive = true;
      if (newDoc.updatedBy === undefined) newDoc.updatedBy = '';
    }

    items.push(newDoc);
    this._write(items);
    const createdDoc = this._wrapDoc(newDoc);
    if (this.name === 'users') {
      delete createdDoc.password;
      delete createdDoc.encryptedPassword;
    }
    return createdDoc;
  }

  async findByIdAndUpdate(id, update, options = {}) {
    const items = this._read();
    const sid = String(id);
    const idx = items.findIndex(it => it._id === sid || it.id === sid);
    if (idx === -1) return null;

    if (this.name === 'users' && update.password && !isBcryptHash(update.password)) {
      const prepared = await prepareUserPasswordWrite(update.password);
      update.password = prepared.password;
      if (update.encryptedPassword === undefined && prepared.encryptedPassword) {
        update.encryptedPassword = prepared.encryptedPassword;
      }
    }

    items[idx] = {
      ...items[idx],
      ...update,
      updatedAt: new Date().toISOString()
    };
    this._write(items);
    const updatedDoc = this._wrapDoc(items[idx]);
    if (this.name === 'users') {
      delete updatedDoc.password;
      delete updatedDoc.encryptedPassword;
    }
    return updatedDoc;
  }

  async updateMany(query, update) {
    const items = this._read();
    let modifiedCount = 0;
    for (let i = 0; i < items.length; i++) {
      if (this._matches(items[i], query)) {
        items[i] = { ...items[i], ...update, updatedAt: new Date().toISOString() };
        modifiedCount++;
      }
    }
    this._write(items);
    return { acknowledged: true, modifiedCount };
  }

  find(query = {}) {
    return new SqlQueryBuilder(this, query, false);
  }

  findOne(query = {}) {
    return new SqlQueryBuilder(this, query, true);
  }

  findById(id) {
    return new SqlQueryBuilder(this, { _id: String(id) }, true);
  }
}

class SqlQueryBuilder {
  constructor(table, query, isSingle = false) {
    this.table = table;
    this.query = query;
    this.isSingle = isSingle;
    this._sort = null;
    this._select = null;
    this._populates = [];
    this._limit = null;
  }

  sort(sortObj) {
    this._sort = sortObj;
    return this;
  }

  select(selectStr) {
    this._select = selectStr;
    return this;
  }

  populate(field, selectStr) {
    this._populates.push({ field, selectStr });
    return this;
  }

  limit(num) {
    this._limit = num;
    return this;
  }

  async _exec() {
    let items = this.table._read().filter(it => this.table._matches(it, this.query));

    // Sort
    if (this._sort) {
      const [field, direction] = Object.entries(this._sort)[0];
      const dir = direction === -1 || direction === 'desc' ? -1 : 1;
      items.sort((a, b) => {
        if (a[field] < b[field]) return -1 * dir;
        if (a[field] > b[field]) return 1 * dir;
        return 0;
      });
    }

    // Limit
    if (this._limit) {
      items = items.slice(0, this._limit);
    }

    // Populate
    if (this._populates.length > 0) {
      const allEq = sqlDbInstance.tables.equipments._read();
      const allUsers = sqlDbInstance.tables.users._read();

      items = items.map(it => {
        const itemCopy = { ...it };
        for (const pop of this._populates) {
          if (pop.field === 'equipment' && itemCopy.equipment) {
            const eq = allEq.find(e => e._id === String(itemCopy.equipment) || e.id === String(itemCopy.equipment));
            itemCopy.equipment = eq || null;
          } else if (pop.field === 'inspector' && itemCopy.inspector) {
            const u = allUsers.find(u => u._id === String(itemCopy.inspector) || u.id === String(itemCopy.inspector));
            itemCopy.inspector = u ? { _id: u._id, name: u.name, employeeId: u.employeeId, department: u.department, responsibleArea: u.responsibleArea } : null;
          } else if (pop.field === 'requestedBy' && itemCopy.requestedBy) {
            const u = allUsers.find(u => u._id === String(itemCopy.requestedBy) || u.id === String(itemCopy.requestedBy));
            itemCopy.requestedBy = u ? { _id: u._id, name: u.name } : null;
          } else if (pop.field === 'approvedBy' && itemCopy.approvedBy) {
            const u = allUsers.find(u => u._id === String(itemCopy.approvedBy) || u.id === String(itemCopy.approvedBy));
            itemCopy.approvedBy = u ? { _id: u._id, name: u.name } : null;
          }
        }
        return itemCopy;
      });
    }

    const includePassword = Boolean(this._select && this._select.includes('+password'));
    const includeEncryptedPassword = Boolean(this._select && this._select.includes('+encryptedPassword'));

    if (this.isSingle) {
      const single = items[0] ? this.table._wrapDoc(items[0]) : null;
      if (single && this.table.name === 'users') {
        if (!includePassword) delete single.password;
        if (!includeEncryptedPassword) delete single.encryptedPassword;
      }
      return single;
    }

    return items.map(it => {
      const wrapped = this.table._wrapDoc(it);
      if (this.table.name === 'users') {
        if (!includePassword) delete wrapped.password;
        if (!includeEncryptedPassword) delete wrapped.encryptedPassword;
      }
      return wrapped;
    });
  }

  then(resolve, reject) {
    return this._exec().then(resolve, reject);
  }
}

const sqlDbInstance = new SqlDatabase();

module.exports = {
  sqlDb: sqlDbInstance,
  collections: {
    User: sqlDbInstance.tables.users,
    Equipment: sqlDbInstance.tables.equipments,
    Inspection: sqlDbInstance.tables.inspections,
    StickerRecord: sqlDbInstance.tables.stickers,
    AzureBlobLog: sqlDbInstance.tables.azure_blob_logs,
    EquipmentType: sqlDbInstance.tables.equipment_types,
    Department: sqlDbInstance.tables.departments,
    AppSetting: sqlDbInstance.tables.app_settings
  }
};
