const fs = require('fs');
const path = require('path');
const sql = require('mssql');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { computeNextAvailableAssetId } = require('../utils/assetId');
const { isBcryptHash, prepareUserPasswordWrite } = require('../utils/passwordVault');
const { isTransientAzureSqlError, runWithAzureSqlRetry } = require('../utils/azureSqlResilience');

const CURRENT_SCHEMA_VERSION = 'schema_2026_12_23';
const SCHEMA_SETTING_KEY = 'db_schema_version_v2';

/**
 * Column metadata for each Azure SQL table.
 * Strictly whitelists every JS property <-> SQL column mapping to guarantee
 * 100% parameterized, SQL-injection-safe queries across all tables.
 */
const TABLE_SPECS = {
  users: {
    table: 'dbo.users',
    fields: {
      id:              { col: 'id',               type: 'nvarchar', max: 50 },
      employeeId:      { col: 'employee_id',      type: 'nvarchar', max: 50 },
      name:            { col: 'name',             type: 'nvarchar', max: 150 },
      username:          { col: 'username',           type: 'nvarchar', max: 80 },
      password:          { col: 'password_hash',      type: 'nvarchar', max: 255 },
      encryptedPassword: { col: 'encrypted_password', type: 'nvarchar', max: 500 },
      role:              { col: 'role',               type: 'nvarchar', max: 30 },
      department:         { col: 'department',           type: 'nvarchar', max: 20 },
      responsibleArea:    { col: 'responsible_area',     type: 'nvarchar', max: 255 },
      position:           { col: 'position',             type: 'nvarchar', max: 150 },
      phone:              { col: 'phone',                type: 'nvarchar', max: 50 },
      isActive:           { col: 'is_active',            type: 'bit' },
      canAddEquipment:           { col: 'can_add_equipment',      type: 'nullableBit' },
      canEditEquipment:          { col: 'can_edit_equipment',     type: 'nullableBit' },
      canDeleteEquipment:        { col: 'can_delete_equipment',   type: 'nullableBit' },
      canCrossDepartmentInspect: { col: 'can_cross_dept_inspect', type: 'nullableBit' },
      permissionExpiries:        { col: 'permission_expiries',    type: 'json', defaultJson: {} },
      isPinned:           { col: 'is_pinned',            type: 'bit' },
      pinnedAt:           { col: 'pinned_at',            type: 'datetime2' },
      createdAt:          { col: 'created_at',           type: 'datetime2' },
      updatedAt:          { col: 'updated_at',           type: 'datetime2' }
    }
  },
  equipments: {
    table: 'dbo.equipments',
    fields: {
      id:                  { col: 'id',                    type: 'nvarchar', max: 50 },
      assetId:             { col: 'asset_id',              type: 'nvarchar', max: 50 },
      name:                { col: 'name',                  type: 'nvarchar', max: 200 },
      type:                { col: 'type',                  type: 'nvarchar', max: 150 },
      department:          { col: 'department',            type: 'nvarchar', max: 20 },
      subDepartment:       { col: 'sub_department',        type: 'nvarchar', max: 20 },
      workZone:            { col: 'work_zone',             type: 'nvarchar', max: 30 },
      location:            { col: 'location',              type: 'nvarchar', max: 255 },
      responsibleArea:     { col: 'responsible_area',      type: 'nvarchar', max: 255 },
      responsiblePerson:   { col: 'responsible_person',    type: 'nvarchar', max: 150 },
      responsiblePosition: { col: 'responsible_position',  type: 'nvarchar', max: 150 },
      brand:               { col: 'brand',                 type: 'nvarchar', max: 100 },
      model:               { col: 'model',                 type: 'nvarchar', max: 100 },
      serialNumber:        { col: 'serial_number',         type: 'nvarchar', max: 100 },
      purchaseYear:        { col: 'purchase_year',         type: 'int' },
      isActive:            { col: 'is_active',             type: 'bit' },
      isSuspended:         { col: 'is_suspended',          type: 'bit' },
      suspendedReason:     { col: 'suspended_reason',      type: 'nvarchar', max: 255 },
      currentStickerMonth: { col: 'current_sticker_month', type: 'nvarchar', max: 10 },
      lastInspectedAt:     { col: 'last_inspected_at',     type: 'datetime2' },
      notes:               { col: 'notes',                 type: 'nvarcharMax' },
      photos:              { col: 'photos',                type: 'json' },
      createdAt:           { col: 'created_at',            type: 'datetime2' },
      updatedAt:           { col: 'updated_at',            type: 'datetime2' }
    }
  },
  inspections: {
    table: 'dbo.inspections',
    fields: {
      id:                { col: 'id',                 type: 'nvarchar', max: 50 },
      equipment:         { col: 'equipment_id',       type: 'nvarchar', max: 50 },
      equipmentAssetId:  { col: 'equipment_asset_id', type: 'nvarchar', max: 50 },
      equipmentName:     { col: 'equipment_name',     type: 'nvarchar', max: 200 },
      equipmentCategory: { col: 'equipment_category', type: 'nvarchar', max: 150 },
      department:        { col: 'department',         type: 'nvarchar', max: 20 },
      responsibleArea:   { col: 'responsible_area',   type: 'nvarchar', max: 255 },
      inspector:           { col: 'inspector_id',        type: 'nvarchar', max: 50 },
      inspectorName:         { col: 'inspector_name',          type: 'nvarchar', max: 150 },
      inspectorDepartment:   { col: 'inspector_department',    type: 'nvarchar', max: 20 },
      isCrossDepartment:     { col: 'is_cross_department',     type: 'bit' },
      crossDepartmentReason: { col: 'cross_department_reason', type: 'nvarchar', max: 255 },
      inspectionMonth:       { col: 'inspection_month',        type: 'nvarchar', max: 10 },
      inspectionFrequency: { col: 'inspection_frequency', type: 'nvarchar', max: 20 },
      inspectionDate:      { col: 'inspection_date',     type: 'nvarchar', max: 10 },
      overallResult:       { col: 'overall_result',      type: 'nvarchar', max: 20 },
      checklist:         { col: 'checklist_json',     type: 'json' },
      photosBefore:      { col: 'photos_before',      type: 'json' },
      photosAfter:       { col: 'photos_after',       type: 'json' },
      hasDefect:         { col: 'has_defect',         type: 'bit' },
      defectDescription: { col: 'defect_description', type: 'nvarcharMax' },
      repairStatus:      { col: 'repair_status',      type: 'nvarchar', max: 30 },
      repairedAt:        { col: 'repaired_at',        type: 'datetime2' },
      repairedBy:        { col: 'repaired_by',        type: 'nvarchar', max: 150 },
      stickerEligible:   { col: 'sticker_eligible',   type: 'bit' },
      stickerIssued:     { col: 'sticker_issued',     type: 'bit' },
      stickerIssuedAt:   { col: 'sticker_issued_at',  type: 'datetime2' },
      stickerAffixed:    { col: 'sticker_affixed',    type: 'bit' },
      stickerAffixedAt:  { col: 'sticker_affixed_at', type: 'datetime2' },
      submittedAt:       { col: 'submitted_at',       type: 'datetime2' },
      notes:             { col: 'notes',              type: 'nvarcharMax' },
      editHistory:       { col: 'edit_history',       type: 'json' },
      createdAt:         { col: 'created_at',         type: 'datetime2' },
      updatedAt:         { col: 'updated_at',         type: 'datetime2' }
    }
  },
  stickers: {
    table: 'dbo.stickers',
    fields: {
      id:                 { col: 'id',                   type: 'nvarchar', max: 50 },
      department:         { col: 'department',           type: 'nvarchar', max: 20 },
      subUnit:            { col: 'sub_unit',             type: 'nvarchar', max: 20 },
      month:              { col: 'month',                type: 'nvarchar', max: 10 },
      quantityRequested:  { col: 'quantity_requested',   type: 'int' },
      quantityApproved:   { col: 'quantity_approved',    type: 'int' },
      inspections:        { col: 'inspections_json',     type: 'json' },
      status:             { col: 'status',               type: 'nvarchar', max: 30 },
      requestedBy:        { col: 'requested_by',         type: 'nvarchar', max: 50 },
      requestedByName:    { col: 'requested_by_name',    type: 'nvarchar', max: 150 },
      approvedBy:         { col: 'approved_by',          type: 'nvarchar', max: 50 },
      approvedByName:     { col: 'approved_by_name',     type: 'nvarchar', max: 150 },
      affixedConfirmedBy: { col: 'affixed_confirmed_by', type: 'nvarchar', max: 150 },
      requestedAt:        { col: 'requested_at',         type: 'datetime2' },
      approvedAt:         { col: 'approved_at',          type: 'datetime2' },
      affixedAt:          { col: 'affixed_at',           type: 'datetime2' },
      notes:              { col: 'notes',                type: 'nvarcharMax' },
      createdAt:          { col: 'created_at',           type: 'datetime2' },
      updatedAt:          { col: 'updated_at',           type: 'datetime2' }
    }
  },
  azure_blob_logs: {
    table: 'dbo.azure_blob_logs',
    fields: {
      id:              { col: 'id',                type: 'nvarchar', max: 50 },
      blobName:        { col: 'blob_name',         type: 'nvarchar', max: 255 },
      containerName:   { col: 'container_name',    type: 'nvarchar', max: 100 },
      blobUrl:         { col: 'blob_url',          type: 'nvarcharMax' },
      contentType:     { col: 'content_type',      type: 'nvarchar', max: 100 },
      sizeBytes:       { col: 'size_bytes',        type: 'int' },
      uploadedBy:      { col: 'uploaded_by',       type: 'nvarchar', max: 150 },
      relatedEntityId: { col: 'related_entity_id', type: 'nvarchar', max: 50 },
      createdAt:       { col: 'created_at',        type: 'datetime2' },
      updatedAt:       { col: 'updated_at',        type: 'datetime2' }
    }
  },
  equipment_types: {
    table: 'dbo.equipment_types',
    fields: {
      id:           { col: 'id',            type: 'nvarchar', max: 50 },
      name:         { col: 'name',          type: 'nvarchar', max: 150 },
      isBuiltin:    { col: 'is_builtin',    type: 'bit' },
      frequency:    { col: 'frequency',     type: 'nvarchar', max: 20 },
      optionStyle:  { col: 'option_style',  type: 'nvarchar', max: 30 },
      allowNa:      { col: 'allow_na',      type: 'bit' },
      requirePhoto:      { col: 'require_photo',       type: 'bit' },
      description:       { col: 'description',         type: 'nvarchar', max: 255 },
      items:             { col: 'items_json',          type: 'json' },
      itemPhotoRequired: { col: 'item_photo_required', type: 'json' },
      sortOrder:    { col: 'sort_order',    type: 'int' },
      isActive:     { col: 'is_active',     type: 'bit' },
      updatedBy:    { col: 'updated_by',    type: 'nvarchar', max: 150 },
      createdAt:    { col: 'created_at',    type: 'datetime2' },
      updatedAt:    { col: 'updated_at',    type: 'datetime2' }
    }
  },
  departments: {
    table: 'dbo.departments',
    fields: {
      id:        { col: 'id',         type: 'nvarchar', max: 50 },
      code:      { col: 'code',       type: 'nvarchar', max: 20 },
      name:      { col: 'name',       type: 'nvarchar', max: 150 },
      shortName: { col: 'short_name', type: 'nvarchar', max: 100 },
      isBuiltin: { col: 'is_builtin', type: 'bit' },
      sortOrder: { col: 'sort_order', type: 'int' },
      isActive:  { col: 'is_active',  type: 'bit' },
      updatedBy: { col: 'updated_by', type: 'nvarchar', max: 150 },
      createdAt: { col: 'created_at', type: 'datetime2' },
      updatedAt: { col: 'updated_at', type: 'datetime2' }
    }
  },
  app_settings: {
    table: 'dbo.app_settings',
    fields: {
      id:           { col: 'id',            type: 'nvarchar', max: 50 },
      settingKey:   { col: 'setting_key',   type: 'nvarchar', max: 100 },
      settingValue: { col: 'setting_value', type: 'json' },
      updatedBy:    { col: 'updated_by',    type: 'nvarchar', max: 150 },
      createdAt:    { col: 'created_at',    type: 'datetime2' },
      updatedAt:    { col: 'updated_at',    type: 'datetime2' }
    }
  }
};

function getSqlType(spec) {
  switch (spec.type) {
    case 'int':
      return sql.Int;
    case 'bit':
    case 'nullableBit':
      return sql.Bit;
    case 'datetime2':
      return sql.DateTime2;
    case 'json':
    case 'nvarcharMax':
      return sql.NVarChar(sql.MAX);
    case 'nvarchar':
    default:
      return sql.NVarChar(spec.max || 255);
  }
}

function serializeValue(spec, value) {
  if (value === undefined || value === null) return null;
  if (spec.type === 'json') {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  if (spec.type === 'bit' || spec.type === 'nullableBit') {
    return value ? 1 : 0;
  }
  if (spec.type === 'int') {
    if (value === '') return null;
    const n = Number(value);
    return Number.isNaN(n) ? null : Math.trunc(n);
  }
  if (spec.type === 'datetime2') {
    if (value instanceof Date) return value;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return String(value);
}

function deserializeRow(tableName, row) {
  if (!row) return null;
  const spec = TABLE_SPECS[tableName];
  const doc = {};

  for (const [jsKey, fieldSpec] of Object.entries(spec.fields)) {
    const raw = row[fieldSpec.col];
    if (raw === undefined || raw === null) {
      if (fieldSpec.type === 'json') {
        doc[jsKey] = fieldSpec.defaultJson ? { ...fieldSpec.defaultJson } : [];
      } else if (fieldSpec.type === 'bit') {
        doc[jsKey] = false;
      } else {
        doc[jsKey] = null;
      }
      continue;
    }

    if (fieldSpec.type === 'json') {
      try {
        doc[jsKey] = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch {
        doc[jsKey] = fieldSpec.defaultJson ? { ...fieldSpec.defaultJson } : [];
      }
    } else if (fieldSpec.type === 'bit' || fieldSpec.type === 'nullableBit') {
      doc[jsKey] = Boolean(raw);
    } else if (fieldSpec.type === 'datetime2') {
      doc[jsKey] = raw instanceof Date ? raw.toISOString() : String(raw);
    } else {
      doc[jsKey] = raw;
    }
  }

  doc._id = doc.id;
  if (tableName === 'users') {
    doc.matchPassword = async function (entered) {
      return await bcrypt.compare(entered, this.password);
    };
  }

  return doc;
}

function normalizeSqlError(err) {
  // SQL Server unique constraint / unique index violation codes: 2627, 2601
  const code = err?.number || err?.originalError?.info?.number;
  if (code === 2627 || code === 2601) {
    err.code = 11000;
  }
  return err;
}

/**
 * Parse Azure SQL configuration from AZURE_SQL_CONNECTION_STRING
 * or individual AZURE_SQL_* environment variables.
 */
function buildPoolConfig() {
  const connStr = (process.env.AZURE_SQL_CONNECTION_STRING || '').trim();
  const trustCert = process.env.AZURE_SQL_TRUST_SERVER_CERT === 'true';
  const poolMax = Math.max(1, Number(process.env.AZURE_SQL_POOL_MAX || 5));
  const connTimeout = Math.max(5000, Number(process.env.AZURE_SQL_CONNECTION_TIMEOUT_MS || 25000));
  const reqTimeout = Math.max(5000, Number(process.env.AZURE_SQL_REQUEST_TIMEOUT_MS || 30000));

  if (connStr) {
    // mssql supports both mssql:// URI and ADO.NET key=value connection strings
    const parsed = sql.ConnectionPool.parseConnectionString(connStr);
    parsed.options = {
      encrypt: true,
      trustServerCertificate: trustCert,
      enableArithAbort: true,
      ...(parsed.options || {})
    };
    parsed.pool = {
      max: poolMax,
      min: 0,
      idleTimeoutMillis: 30000,
      ...(parsed.pool || {})
    };
    parsed.connectionTimeout = Math.max(connTimeout, Number(parsed.connectionTimeout || 0));
    parsed.requestTimeout = Math.max(reqTimeout, Number(parsed.requestTimeout || 0));
    return parsed;
  }

  const server = (process.env.AZURE_SQL_SERVER || '').trim();
  const database = (process.env.AZURE_SQL_DATABASE || '').trim();
  const user = (process.env.AZURE_SQL_USER || '').trim();
  const password = process.env.AZURE_SQL_PASSWORD || '';

  if (!server || !database) {
    return null;
  }

  return {
    server,
    port: Number(process.env.AZURE_SQL_PORT || 1433),
    database,
    user,
    password,
    options: {
      encrypt: true,
      trustServerCertificate: trustCert,
      enableArithAbort: true
    },
    pool: {
      max: poolMax,
      min: 0,
      idleTimeoutMillis: 30000
    },
    connectionTimeout: connTimeout,
    requestTimeout: reqTimeout
  };
}

class AzureSqlDatabase {
  constructor() {
    this.pool = null;
    this.config = null;
    this.connected = false;
    this._connectPromise = null;
    this.schemaVerified = false;
    this.wakeState = {
      state: 'idle', // 'idle' | 'connecting' | 'waking' | 'connected' | 'degraded'
      waking: false,
      retryAttempt: 0,
      maxRetries: Math.max(0, Number(process.env.AZURE_SQL_CONNECT_RETRIES || 4)),
      lastError: '',
      lastWakeStartedAt: null,
      lastConnectedAt: null,
      lastSchemaVerifiedAt: null
    };
    this.tables = {
      users: new AzureSqlTable(this, 'users'),
      equipments: new AzureSqlTable(this, 'equipments'),
      inspections: new AzureSqlTable(this, 'inspections'),
      stickers: new AzureSqlTable(this, 'stickers'),
      azure_blob_logs: new AzureSqlTable(this, 'azure_blob_logs'),
      equipment_types: new AzureSqlTable(this, 'equipment_types'),
      departments: new AzureSqlTable(this, 'departments'),
      app_settings: new AzureSqlTable(this, 'app_settings')
    };
  }

  isConfigured() {
    return Boolean(buildPoolConfig());
  }

  async _resetPool() {
    const oldPool = this.pool;
    this.pool = null;
    this.connected = false;
    if (oldPool && typeof oldPool.close === 'function') {
      await oldPool.close().catch(() => {});
    }
  }

  async connect(options = {}) {
    if (this.pool && this.connected && this.schemaVerified) {
      return this.pool;
    }
    if (this._connectPromise) {
      return this._connectPromise;
    }

    const cfg = buildPoolConfig();
    if (!cfg) {
      throw new Error('Azure SQL Database is not configured (set AZURE_SQL_CONNECTION_STRING or AZURE_SQL_SERVER/AZURE_SQL_DATABASE)');
    }

    const maxRetries = Math.max(0, Number(options.maxRetries ?? process.env.AZURE_SQL_CONNECT_RETRIES ?? 4));
    const baseDelayMs = Number(options.baseDelayMs ?? 2000);
    const maxDelayMs = Number(options.maxDelayMs ?? 8000);

    this._connectPromise = (async () => {
      this.config = cfg;
      this.wakeState = {
        ...this.wakeState,
        state: 'connecting',
        waking: true,
        retryAttempt: 0,
        maxRetries,
        lastError: '',
        lastWakeStartedAt: new Date().toISOString()
      };

      try {
        await runWithAzureSqlRetry(
          async () => {
            await this._resetPool();
            const pool = await new sql.ConnectionPool(cfg).connect();
            pool.on('error', (err) => {
              console.error('❌ Azure SQL Pool error:', err.message);
              this.connected = false;
            });
            this.pool = pool;
            this.connected = true;
            await this.ensureSchema();
          },
          {
            maxRetries,
            baseDelayMs,
            maxDelayMs,
            onRetry: async ({ err, attempt, delayMs }) => {
              await this._resetPool();
              this.wakeState = {
                ...this.wakeState,
                state: 'waking',
                waking: true,
                retryAttempt: attempt,
                lastError: err?.message || 'Azure SQL Serverless is resuming from auto-pause'
              };
              console.warn(
                `⏳ Azure SQL Serverless waking up (attempt ${attempt}/${maxRetries}, next retry in ${delayMs}ms): ${err?.message}`
              );
            }
          }
        );

        this.wakeState = {
          ...this.wakeState,
          state: 'connected',
          waking: false,
          retryAttempt: 0,
          lastError: '',
          lastConnectedAt: new Date().toISOString()
        };
        return this.pool;
      } catch (err) {
        this.connected = false;
        this.wakeState = {
          ...this.wakeState,
          state: isTransientAzureSqlError(err) ? 'waking' : 'degraded',
          waking: isTransientAzureSqlError(err),
          lastError: err?.message || 'Azure SQL connection failed'
        };
        throw err;
      } finally {
        this._connectPromise = null;
      }
    })();

    return this._connectPromise;
  }

  async getPool() {
    if (this.pool && this.connected) {
      return this.pool;
    }
    return await this.connect();
  }

  async executeWithRetry(opFn) {
    return await runWithAzureSqlRetry(
      async () => {
        const pool = await this.getPool();
        return await opFn(pool);
      },
      {
        maxRetries: 2,
        baseDelayMs: 1200,
        maxDelayMs: 5000,
        onRetry: async ({ err, attempt }) => {
          await this._resetPool();
          this.wakeState = {
            ...this.wakeState,
            state: 'waking',
            waking: true,
            retryAttempt: attempt,
            lastError: err?.message || 'Reconnecting after Azure SQL auto-pause'
          };
          console.warn(`⏳ Reconnecting Azure SQL query (attempt ${attempt}): ${err?.message}`);
        }
      }
    );
  }

  async _isSchemaUpToDate(pool) {
    try {
      const result = await pool.request().query(`
        IF OBJECT_ID(N'dbo.app_settings', N'U') IS NOT NULL
           AND OBJECT_ID(N'dbo.users', N'U') IS NOT NULL
           AND COL_LENGTH(N'dbo.users', N'encrypted_password') IS NOT NULL
           AND COL_LENGTH(N'dbo.stickers', N'sub_unit') IS NOT NULL
           AND EXISTS (
             SELECT 1 FROM dbo.app_settings
             WHERE setting_key = N'${SCHEMA_SETTING_KEY}'
               AND setting_value = N'"${CURRENT_SCHEMA_VERSION}"'
           )
          SELECT 1 AS ready;
        ELSE
          SELECT 0 AS ready;
      `);
      return Number(result.recordset?.[0]?.ready || 0) === 1;
    } catch {
      return false;
    }
  }

  async _recordSchemaVersion(pool) {
    try {
      const req = pool.request();
      req.input('verJson', sql.NVarChar(sql.MAX), JSON.stringify(CURRENT_SCHEMA_VERSION));
      await req.query(`
        IF OBJECT_ID(N'dbo.app_settings', N'U') IS NOT NULL
        BEGIN
          IF EXISTS (SELECT 1 FROM dbo.app_settings WHERE setting_key = N'${SCHEMA_SETTING_KEY}')
            UPDATE dbo.app_settings SET setting_value = @verJson, updated_by = N'system', updated_at = SYSUTCDATETIME()
            WHERE setting_key = N'${SCHEMA_SETTING_KEY}';
          ELSE
            INSERT INTO dbo.app_settings (id, setting_key, setting_value, updated_by)
            VALUES (N'schema_ver_v2', N'${SCHEMA_SETTING_KEY}', @verJson, N'system');
        END
      `);
    } catch {
      // Non-fatal schema marker update
    }
  }

  async ensureSchema() {
    if (this.schemaVerified) return;
    if (await this._isSchemaUpToDate(this.pool)) {
      this.schemaVerified = true;
      this.wakeState.lastSchemaVerifiedAt = new Date().toISOString();
      return;
    }

    const schemaPath = path.join(__dirname, 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
      await this.pool.request().batch(schemaSql);
      await this._recordSchemaVersion(this.pool);
    }
    this.schemaVerified = true;
    this.wakeState.lastSchemaVerifiedAt = new Date().toISOString();
  }

  async ping() {
    try {
      const pool = await this.getPool();
      await pool.request().query('SELECT 1 AS ok');
      this.wakeState = {
        ...this.wakeState,
        state: 'connected',
        waking: false,
        lastError: '',
        lastConnectedAt: new Date().toISOString()
      };
      return true;
    } catch (err) {
      if (isTransientAzureSqlError(err)) {
        this.connected = false;
        this.wakeState = {
          ...this.wakeState,
          state: 'waking',
          waking: true,
          lastError: err.message
        };
      }
      return false;
    }
  }

  getWakeStatus() {
    return {
      ...this.wakeState,
      schemaVerified: this.schemaVerified
    };
  }

  getStatus() {
    const cfg = this.config || buildPoolConfig();
    return {
      engine: 'Microsoft Azure SQL Database',
      mode: 'Azure SQL Cloud Live',
      isLiveConfigured: true,
      connected: this.connected,
      waking: this.wakeState.waking,
      wakeState: this.wakeState.state,
      poolMax: cfg?.pool?.max || 5,
      server: cfg?.server || 'configured',
      database: cfg?.database || 'configured',
      schemaFile: 'database/schema.sql',
      schemaFastVerified: this.schemaVerified,
      azureSqlCompatible: true
    };
  }
}

class AzureSqlTable {
  constructor(db, name) {
    this.db = db;
    this.name = name;
    this.spec = TABLE_SPECS[name];
  }

  _resolveField(jsKey) {
    if (jsKey === '_id') return this.spec.fields.id;
    return this.spec.fields[jsKey] || null;
  }

  _buildWhere(request, query = {}) {
    const clauses = [];
    let paramIdx = 0;

    for (const [rawKey, val] of Object.entries(query || {})) {
      if (val === undefined || val === null) continue;
      const fieldSpec = this._resolveField(rawKey);
      if (!fieldSpec) continue;

      if (typeof val === 'object' && Array.isArray(val.$in)) {
        const list = val.$in.map(v => String(v?._id || v?.id || v)).filter(Boolean);
        if (list.length === 0) {
          clauses.push('1 = 0');
          continue;
        }
        const placeholders = list.map((item) => {
          const pName = `w_${paramIdx++}`;
          request.input(pName, getSqlType(fieldSpec), serializeValue(fieldSpec, item));
          return `@${pName}`;
        });
        clauses.push(`[${fieldSpec.col}] IN (${placeholders.join(', ')})`);
      } else {
        const pName = `w_${paramIdx++}`;
        const cleanVal = (rawKey === '_id' || rawKey === 'id') ? String(val?._id || val?.id || val) : val;
        request.input(pName, getSqlType(fieldSpec), serializeValue(fieldSpec, cleanVal));
        clauses.push(`[${fieldSpec.col}] = @${pName}`);
      }
    }

    return clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  }

  async countDocuments(query = {}) {
    return await this.db.executeWithRetry(async (pool) => {
      const request = pool.request();
      const whereSql = this._buildWhere(request, query);
      const result = await request.query(`SELECT COUNT(1) AS cnt FROM ${this.spec.table} ${whereSql}`);
      return result.recordset[0]?.cnt || 0;
    });
  }

  async deleteMany(query = {}) {
    return await this.db.executeWithRetry(async (pool) => {
      const request = pool.request();
      const whereSql = this._buildWhere(request, query);
      const result = await request.query(`DELETE FROM ${this.spec.table} ${whereSql}`);
      return { acknowledged: true, deletedCount: result.rowsAffected?.[0] || 0 };
    });
  }

  async create(doc) {
    const now = new Date();
    const id = doc._id ? String(doc._id) : (doc.id ? String(doc.id) : uuidv4());
    const data = {
      ...doc,
      id,
      createdAt: doc.createdAt || now,
      updatedAt: now
    };

    // Normalize sticker aliases if seed/caller passes requestedCount/approvedCount
    if (this.name === 'stickers') {
      if (data.quantityRequested === undefined && data.requestedCount !== undefined) {
        data.quantityRequested = data.requestedCount;
      }
      if (data.quantityApproved === undefined && data.approvedCount !== undefined) {
        data.quantityApproved = data.approvedCount;
      }
      if (!data.requestedAt) data.requestedAt = now;
      if (!data.inspections) data.inspections = [];
    }

    // Auto hash password + store AES-GCM encrypted vault for users if plain text
    if (this.name === 'users' && data.password && !isBcryptHash(data.password)) {
      const prepared = await prepareUserPasswordWrite(data.password);
      data.password = prepared.password;
      if (data.encryptedPassword === undefined && prepared.encryptedPassword) {
        data.encryptedPassword = prepared.encryptedPassword;
      }
    }

    // Defaults for users
    if (this.name === 'users') {
      if (data.encryptedPassword === undefined) data.encryptedPassword = '';
      if (data.isActive === undefined) data.isActive = true;
      if (!data.responsibleArea) data.responsibleArea = '';
      if (!data.position) data.position = '';
      if (!data.phone) data.phone = '';
      if (!data.role) data.role = 'inspector';
      if (data.isPinned === undefined) data.isPinned = false;
      if (!data.permissionExpiries || Array.isArray(data.permissionExpiries) || typeof data.permissionExpiries !== 'object') {
        data.permissionExpiries = {};
      }
    }

    // Defaults for stickers
    if (this.name === 'stickers') {
      data.subUnit = data.subUnit ? String(data.subUnit).trim().toUpperCase() : '';
    }

    // Defaults for equipments
    if (this.name === 'equipments') {
      if (data.isActive === undefined) data.isActive = true;
      if (data.isSuspended === undefined) data.isSuspended = false;
      if (data.suspendedReason === undefined) data.suspendedReason = '';
      if (data.subDepartment === undefined) data.subDepartment = '';
      if (data.workZone === undefined) data.workZone = '';
      if (!Array.isArray(data.photos)) data.photos = [];
      if (!data.assetId && data.department) {
        const deptRows = await this.find({ department: data.department });
        data.assetId = computeNextAvailableAssetId(deptRows, data.department).nextAssetId;
      }
    }

    // Defaults for inspections
    if (this.name === 'inspections') {
      if (data.overallResult) {
        data.stickerEligible = data.overallResult === 'pass';
      }
      if (!data.inspectionFrequency) data.inspectionFrequency = 'monthly';
      if (data.inspectionDate === undefined) data.inspectionDate = '';
      if (data.inspectorDepartment === undefined) data.inspectorDepartment = '';
      if (data.isCrossDepartment === undefined) data.isCrossDepartment = false;
      if (data.crossDepartmentReason === undefined) data.crossDepartmentReason = '';
      if (data.hasDefect === undefined) data.hasDefect = false;
      if (data.stickerIssued === undefined) data.stickerIssued = false;
      if (data.stickerAffixed === undefined) data.stickerAffixed = false;
      if (!data.submittedAt) data.submittedAt = now;
      if (!data.photosBefore) data.photosBefore = [];
      if (!data.photosAfter) data.photosAfter = [];
      if (!data.checklist) data.checklist = [];
      if (!Array.isArray(data.editHistory)) data.editHistory = [];
    }

    // Defaults for equipment_types
    if (this.name === 'equipment_types') {
      if (data.isBuiltin === undefined) data.isBuiltin = false;
      if (!data.frequency) data.frequency = 'monthly';
      if (!data.optionStyle) data.optionStyle = 'pass_fail';
      if (data.allowNa === undefined) data.allowNa = true;
      if (data.requirePhoto === undefined) data.requirePhoto = true;
      if (data.description === undefined) data.description = '';
      if (!Array.isArray(data.items)) data.items = [];
      if (!Array.isArray(data.itemPhotoRequired)) data.itemPhotoRequired = [];
      if (data.sortOrder === undefined) data.sortOrder = 100;
      if (data.isActive === undefined) data.isActive = true;
      if (data.updatedBy === undefined) data.updatedBy = '';
    }

    // Defaults for departments
    if (this.name === 'departments') {
      if (data.code) data.code = String(data.code).trim().toUpperCase();
      if (!data.shortName) data.shortName = data.name || data.code || '';
      if (data.isBuiltin === undefined) data.isBuiltin = false;
      if (data.sortOrder === undefined) data.sortOrder = 100;
      if (data.isActive === undefined) data.isActive = true;
      if (data.updatedBy === undefined) data.updatedBy = '';
    }

    // Defaults for app_settings
    if (this.name === 'app_settings') {
      if (data.settingValue === undefined) data.settingValue = [];
      if (data.updatedBy === undefined) data.updatedBy = '';
    }

    try {
      return await this.db.executeWithRetry(async (pool) => {
        const request = pool.request();
        const cols = [];
        const params = [];

        for (const [jsKey, fieldSpec] of Object.entries(this.spec.fields)) {
          if (data[jsKey] === undefined) continue;
          const pName = `c_${fieldSpec.col}`;
          request.input(pName, getSqlType(fieldSpec), serializeValue(fieldSpec, data[jsKey]));
          cols.push(`[${fieldSpec.col}]`);
          params.push(`@${pName}`);
        }

        const sqlText = `INSERT INTO ${this.spec.table} (${cols.join(', ')}) OUTPUT INSERTED.* VALUES (${params.join(', ')})`;
        const result = await request.query(sqlText);
        const inserted = deserializeRow(this.name, result.recordset[0]);
        if (this.name === 'users' && inserted) {
          delete inserted.password;
          delete inserted.encryptedPassword;
        }
        return inserted;
      });
    } catch (err) {
      throw normalizeSqlError(err);
    }
  }

  async findByIdAndUpdate(id, update, options = {}) {
    const data = { ...update, updatedAt: new Date() };

    if (this.name === 'users' && data.password && !isBcryptHash(data.password)) {
      const prepared = await prepareUserPasswordWrite(data.password);
      data.password = prepared.password;
      if (data.encryptedPassword === undefined && prepared.encryptedPassword) {
        data.encryptedPassword = prepared.encryptedPassword;
      }
    }

    const hasSets = Object.entries(data).some(([jsKey, val]) =>
      jsKey !== '_id' && jsKey !== 'id' && val !== undefined && Boolean(this._resolveField(jsKey))
    );
    if (!hasSets) {
      return await this.findById(id);
    }

    try {
      return await this.db.executeWithRetry(async (pool) => {
        const request = pool.request();
        request.input('target_id', sql.NVarChar(50), String(id));

        const sets = [];
        for (const [jsKey, val] of Object.entries(data)) {
          if (jsKey === '_id' || jsKey === 'id' || val === undefined) continue;
          const fieldSpec = this._resolveField(jsKey);
          if (!fieldSpec) continue;
          const pName = `u_${fieldSpec.col}`;
          request.input(pName, getSqlType(fieldSpec), serializeValue(fieldSpec, val));
          sets.push(`[${fieldSpec.col}] = @${pName}`);
        }

        const sqlText = `UPDATE ${this.spec.table} SET ${sets.join(', ')} OUTPUT INSERTED.* WHERE [id] = @target_id`;
        const result = await request.query(sqlText);
        if (!result.recordset[0]) return null;
        const updated = deserializeRow(this.name, result.recordset[0]);
        if (this.name === 'users' && updated) {
          delete updated.password;
          delete updated.encryptedPassword;
        }
        return updated;
      });
    } catch (err) {
      throw normalizeSqlError(err);
    }
  }

  async updateMany(query, update) {
    const data = { ...update, updatedAt: new Date() };
    const hasSets = Object.entries(data).some(([jsKey, val]) =>
      jsKey !== '_id' && jsKey !== 'id' && val !== undefined && Boolean(this._resolveField(jsKey))
    );
    if (!hasSets) return { acknowledged: true, modifiedCount: 0 };

    return await this.db.executeWithRetry(async (pool) => {
      const request = pool.request();
      const sets = [];
      for (const [jsKey, val] of Object.entries(data)) {
        if (jsKey === '_id' || jsKey === 'id' || val === undefined) continue;
        const fieldSpec = this._resolveField(jsKey);
        if (!fieldSpec) continue;
        const pName = `um_${fieldSpec.col}`;
        request.input(pName, getSqlType(fieldSpec), serializeValue(fieldSpec, val));
        sets.push(`[${fieldSpec.col}] = @${pName}`);
      }

      const whereSql = this._buildWhere(request, query);
      const result = await request.query(`UPDATE ${this.spec.table} SET ${sets.join(', ')} ${whereSql}`);
      return { acknowledged: true, modifiedCount: result.rowsAffected?.[0] || 0 };
    });
  }

  find(query = {}) {
    return new AzureSqlQueryBuilder(this, query, false);
  }

  findOne(query = {}) {
    return new AzureSqlQueryBuilder(this, query, true);
  }

  findById(id) {
    return new AzureSqlQueryBuilder(this, { id: String(id) }, true);
  }
}

class AzureSqlQueryBuilder {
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
    let items = await this.table.db.executeWithRetry(async (pool) => {
      const request = pool.request();
      const whereSql = this.table._buildWhere(request, this.query);

      let orderSql = '';
      if (this._sort && typeof this._sort === 'object') {
        const parts = [];
        for (const [jsKey, dirVal] of Object.entries(this._sort)) {
          const fieldSpec = this.table._resolveField(jsKey);
          if (!fieldSpec) continue;
          const dir = (dirVal === -1 || dirVal === 'desc' || dirVal === 'DESC') ? 'DESC' : 'ASC';
          parts.push(`[${fieldSpec.col}] ${dir}`);
        }
        if (parts.length > 0) orderSql = `ORDER BY ${parts.join(', ')}`;
      }

      const topNum = this.isSingle ? 1 : (this._limit ? Math.max(1, Math.trunc(Number(this._limit))) : null);
      const topSql = topNum ? `TOP (${topNum})` : '';

      const sqlText = `SELECT ${topSql} * FROM ${this.table.spec.table} ${whereSql} ${orderSql}`;
      const result = await request.query(sqlText);
      return result.recordset.map(row => deserializeRow(this.table.name, row));
    });

    // Handle populate joins efficiently with batched IN queries
    if (items.length > 0 && this._populates.length > 0) {
      const equipIds = new Set();
      const userIds = new Set();

      for (const it of items) {
        for (const pop of this._populates) {
          if (pop.field === 'equipment' && it.equipment) equipIds.add(String(it.equipment));
          if (['inspector', 'requestedBy', 'approvedBy'].includes(pop.field) && it[pop.field]) {
            userIds.add(String(it[pop.field]));
          }
        }
      }

      const eqMap = new Map();
      if (equipIds.size > 0) {
        const eqRows = await this.table.db.tables.equipments.find({ id: { $in: [...equipIds] } });
        for (const e of eqRows) eqMap.set(e.id, e);
      }

      const userMap = new Map();
      if (userIds.size > 0) {
        const uRows = await this.table.db.tables.users.find({ id: { $in: [...userIds] } });
        for (const u of uRows) userMap.set(u.id, u);
      }

      items = items.map((it) => {
        const copy = { ...it };
        for (const pop of this._populates) {
          if (pop.field === 'equipment' && copy.equipment) {
            copy.equipment = eqMap.get(String(copy.equipment)) || null;
          } else if (pop.field === 'inspector' && copy.inspector) {
            const u = userMap.get(String(copy.inspector));
            copy.inspector = u
              ? { _id: u._id, id: u.id, name: u.name, employeeId: u.employeeId, department: u.department, responsibleArea: u.responsibleArea }
              : null;
          } else if (pop.field === 'requestedBy' && copy.requestedBy) {
            const u = userMap.get(String(copy.requestedBy));
            copy.requestedBy = u ? { _id: u._id, id: u.id, name: u.name } : null;
          } else if (pop.field === 'approvedBy' && copy.approvedBy) {
            const u = userMap.get(String(copy.approvedBy));
            copy.approvedBy = u ? { _id: u._id, id: u.id, name: u.name } : null;
          }
        }
        return copy;
      });
    }

    const includePassword = Boolean(this._select && this._select.includes('+password'));
    const includeEncryptedPassword = Boolean(this._select && this._select.includes('+encryptedPassword'));

    if (this.isSingle) {
      const single = items[0] || null;
      if (single && this.table.name === 'users') {
        if (!includePassword) delete single.password;
        if (!includeEncryptedPassword) delete single.encryptedPassword;
      }
      return single;
    }

    return items.map((it) => {
      if (this.table.name === 'users') {
        if (!includePassword) delete it.password;
        if (!includeEncryptedPassword) delete it.encryptedPassword;
      }
      return it;
    });
  }

  then(resolve, reject) {
    return this._exec().then(resolve, reject);
  }
}

const azureSqlInstance = new AzureSqlDatabase();

module.exports = {
  azureSqlDb: azureSqlInstance,
  collections: {
    User: azureSqlInstance.tables.users,
    Equipment: azureSqlInstance.tables.equipments,
    Inspection: azureSqlInstance.tables.inspections,
    StickerRecord: azureSqlInstance.tables.stickers,
    AzureBlobLog: azureSqlInstance.tables.azure_blob_logs,
    EquipmentType: azureSqlInstance.tables.equipment_types,
    Department: azureSqlInstance.tables.departments,
    AppSetting: azureSqlInstance.tables.app_settings
  }
};
