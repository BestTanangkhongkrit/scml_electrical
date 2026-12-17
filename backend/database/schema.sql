-- =====================================================================
-- E-Electrical Safety Inspection System
-- SCML (Thailand) Co., Ltd. (JDE Peet's)
-- Database: Microsoft Azure SQL Database (T-SQL)
-- =====================================================================

-- 1. ตารางผู้ใช้งานและผู้ตรวจความปลอดภัย (Users / Safety Inspectors)
IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.users (
        id NVARCHAR(50) NOT NULL PRIMARY KEY,
        employee_id NVARCHAR(50) NOT NULL UNIQUE,
        name NVARCHAR(150) NOT NULL,
        username NVARCHAR(80) NOT NULL UNIQUE,
        password_hash NVARCHAR(255) NOT NULL,
        encrypted_password NVARCHAR(500) NULL CONSTRAINT DF_users_enc_pwd DEFAULT N'',
        role NVARCHAR(30) NOT NULL CONSTRAINT DF_users_role DEFAULT N'inspector',
        department NVARCHAR(20) NULL,
        responsible_area NVARCHAR(255) NULL CONSTRAINT DF_users_area DEFAULT N'',
        position NVARCHAR(150) NULL CONSTRAINT DF_users_position DEFAULT N'',
        phone NVARCHAR(50) NULL CONSTRAINT DF_users_phone DEFAULT N'',
        is_active BIT NOT NULL CONSTRAINT DF_users_active DEFAULT 1,
        can_add_equipment BIT NULL,
        can_edit_equipment BIT NULL,
        can_delete_equipment BIT NULL,
        can_cross_dept_inspect BIT NULL,
        permission_expiries NVARCHAR(MAX) NULL CONSTRAINT DF_users_perm_exp DEFAULT N'{}',
        is_pinned BIT NOT NULL CONSTRAINT DF_users_pinned DEFAULT 0,
        pinned_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_users_created DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_users_updated DEFAULT SYSUTCDATETIME()
    );
END;

IF COL_LENGTH(N'dbo.users', N'position') IS NULL
    ALTER TABLE dbo.users ADD position NVARCHAR(150) NULL CONSTRAINT DF_users_position DEFAULT N'';

IF COL_LENGTH(N'dbo.users', N'can_add_equipment') IS NULL
    ALTER TABLE dbo.users ADD can_add_equipment BIT NULL;

IF COL_LENGTH(N'dbo.users', N'can_edit_equipment') IS NULL
    ALTER TABLE dbo.users ADD can_edit_equipment BIT NULL;

IF COL_LENGTH(N'dbo.users', N'can_delete_equipment') IS NULL
    ALTER TABLE dbo.users ADD can_delete_equipment BIT NULL;

IF COL_LENGTH(N'dbo.users', N'can_cross_dept_inspect') IS NULL
    ALTER TABLE dbo.users ADD can_cross_dept_inspect BIT NULL;

IF COL_LENGTH(N'dbo.users', N'permission_expiries') IS NULL
    ALTER TABLE dbo.users ADD permission_expiries NVARCHAR(MAX) NULL CONSTRAINT DF_users_perm_exp DEFAULT N'{}';

IF COL_LENGTH(N'dbo.users', N'is_pinned') IS NULL
    ALTER TABLE dbo.users ADD is_pinned BIT NOT NULL CONSTRAINT DF_users_pinned DEFAULT 0;

IF COL_LENGTH(N'dbo.users', N'pinned_at') IS NULL
    ALTER TABLE dbo.users ADD pinned_at DATETIME2 NULL;

IF COL_LENGTH(N'dbo.users', N'encrypted_password') IS NULL
    ALTER TABLE dbo.users ADD encrypted_password NVARCHAR(500) NULL CONSTRAINT DF_users_enc_pwd DEFAULT N'';

-- 2. ตารางทะเบียนเครื่องมือและอุปกรณ์เครื่องใช้ไฟฟ้า (Electrical Equipments)
IF OBJECT_ID(N'dbo.equipments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.equipments (
        id NVARCHAR(50) NOT NULL PRIMARY KEY,
        asset_id NVARCHAR(50) NOT NULL UNIQUE,
        name NVARCHAR(200) NOT NULL,
        type NVARCHAR(150) NOT NULL,
        department NVARCHAR(20) NOT NULL,
        sub_department NVARCHAR(20) NULL CONSTRAINT DF_equipments_sub_dept DEFAULT N'',
        work_zone NVARCHAR(30) NULL CONSTRAINT DF_equipments_work_zone DEFAULT N'',
        location NVARCHAR(255) NULL CONSTRAINT DF_equipments_location DEFAULT N'',
        responsible_area NVARCHAR(255) NULL CONSTRAINT DF_equipments_resp_area DEFAULT N'',
        responsible_person NVARCHAR(150) NULL CONSTRAINT DF_equipments_resp DEFAULT N'',
        responsible_position NVARCHAR(150) NULL CONSTRAINT DF_equipments_resp_pos DEFAULT N'',
        brand NVARCHAR(100) NULL CONSTRAINT DF_equipments_brand DEFAULT N'',
        model NVARCHAR(100) NULL CONSTRAINT DF_equipments_model DEFAULT N'',
        serial_number NVARCHAR(100) NULL CONSTRAINT DF_equipments_sn DEFAULT N'',
        purchase_year INT NULL,
        is_active BIT NOT NULL CONSTRAINT DF_equipments_active DEFAULT 1,
        is_suspended BIT NOT NULL CONSTRAINT DF_equipments_suspended DEFAULT 0,
        suspended_reason NVARCHAR(255) NULL CONSTRAINT DF_equipments_susp_reason DEFAULT N'',
        current_sticker_month NVARCHAR(10) NULL,
        last_inspected_at DATETIME2 NULL,
        notes NVARCHAR(MAX) NULL CONSTRAINT DF_equipments_notes DEFAULT N'',
        photos NVARCHAR(MAX) NULL CONSTRAINT DF_equipments_photos DEFAULT N'[]',
        created_at DATETIME2 NOT NULL CONSTRAINT DF_equipments_created DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_equipments_updated DEFAULT SYSUTCDATETIME()
    );
END;

-- Safe column migrations for existing Azure SQL tables
IF COL_LENGTH(N'dbo.equipments', N'responsible_area') IS NULL
    ALTER TABLE dbo.equipments ADD responsible_area NVARCHAR(255) NULL CONSTRAINT DF_equipments_resp_area DEFAULT N'';

IF COL_LENGTH(N'dbo.equipments', N'responsible_position') IS NULL
    ALTER TABLE dbo.equipments ADD responsible_position NVARCHAR(150) NULL CONSTRAINT DF_equipments_resp_pos DEFAULT N'';

IF COL_LENGTH(N'dbo.equipments', N'is_suspended') IS NULL
    ALTER TABLE dbo.equipments ADD is_suspended BIT NOT NULL CONSTRAINT DF_equipments_suspended DEFAULT 0;

IF COL_LENGTH(N'dbo.equipments', N'suspended_reason') IS NULL
    ALTER TABLE dbo.equipments ADD suspended_reason NVARCHAR(255) NULL CONSTRAINT DF_equipments_susp_reason DEFAULT N'';

IF COL_LENGTH(N'dbo.equipments', N'sub_department') IS NULL
    ALTER TABLE dbo.equipments ADD sub_department NVARCHAR(20) NULL CONSTRAINT DF_equipments_sub_dept DEFAULT N'';

IF COL_LENGTH(N'dbo.equipments', N'work_zone') IS NULL
    ALTER TABLE dbo.equipments ADD work_zone NVARCHAR(30) NULL CONSTRAINT DF_equipments_work_zone DEFAULT N'';

IF COL_LENGTH(N'dbo.equipments', N'photos') IS NULL
    ALTER TABLE dbo.equipments ADD photos NVARCHAR(MAX) NULL CONSTRAINT DF_equipments_photos DEFAULT N'[]';

-- 3. ตารางประวัติการตรวจเช็คความปลอดภัยประจำเดือน (Monthly Safety Inspections)
IF OBJECT_ID(N'dbo.inspections', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.inspections (
        id NVARCHAR(50) NOT NULL PRIMARY KEY,
        equipment_id NVARCHAR(50) NOT NULL,
        equipment_asset_id NVARCHAR(50) NOT NULL,
        equipment_name NVARCHAR(200) NOT NULL,
        equipment_category NVARCHAR(150) NOT NULL,
        department NVARCHAR(20) NOT NULL,
        responsible_area NVARCHAR(255) NULL CONSTRAINT DF_inspections_area DEFAULT N'',
        inspector_id NVARCHAR(50) NOT NULL,
        inspector_name NVARCHAR(150) NOT NULL,
        inspector_department NVARCHAR(20) NULL CONSTRAINT DF_inspections_insp_dept DEFAULT N'',
        is_cross_department BIT NOT NULL CONSTRAINT DF_inspections_cross_dept DEFAULT 0,
        cross_department_reason NVARCHAR(255) NULL CONSTRAINT DF_inspections_cross_reason DEFAULT N'',
        inspection_month NVARCHAR(10) NOT NULL,
        inspection_frequency NVARCHAR(20) NOT NULL CONSTRAINT DF_inspections_freq DEFAULT N'monthly',
        inspection_date NVARCHAR(10) NULL CONSTRAINT DF_inspections_date DEFAULT N'',
        overall_result NVARCHAR(20) NOT NULL,
        checklist_json NVARCHAR(MAX) NOT NULL,
        photos_before NVARCHAR(MAX) NULL CONSTRAINT DF_inspections_pb DEFAULT N'[]',
        photos_after NVARCHAR(MAX) NULL CONSTRAINT DF_inspections_pa DEFAULT N'[]',
        has_defect BIT NOT NULL CONSTRAINT DF_inspections_defect DEFAULT 0,
        defect_description NVARCHAR(MAX) NULL CONSTRAINT DF_inspections_defect_desc DEFAULT N'',
        repair_status NVARCHAR(30) NOT NULL CONSTRAINT DF_inspections_repair DEFAULT N'none',
        repaired_at DATETIME2 NULL,
        repaired_by NVARCHAR(150) NULL,
        sticker_eligible BIT NOT NULL CONSTRAINT DF_inspections_eligible DEFAULT 0,
        sticker_issued BIT NOT NULL CONSTRAINT DF_inspections_issued DEFAULT 0,
        sticker_issued_at DATETIME2 NULL,
        sticker_affixed BIT NOT NULL CONSTRAINT DF_inspections_affixed DEFAULT 0,
        sticker_affixed_at DATETIME2 NULL,
        submitted_at DATETIME2 NOT NULL CONSTRAINT DF_inspections_submitted DEFAULT SYSUTCDATETIME(),
        notes NVARCHAR(MAX) NULL CONSTRAINT DF_inspections_notes DEFAULT N'',
        edit_history NVARCHAR(MAX) NULL CONSTRAINT DF_inspections_edit_history DEFAULT N'[]',
        created_at DATETIME2 NOT NULL CONSTRAINT DF_inspections_created DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_inspections_updated DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_inspections_equipment FOREIGN KEY (equipment_id) REFERENCES dbo.equipments(id)
    );
END;

IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = N'FK_inspections_inspector' AND parent_object_id = OBJECT_ID(N'dbo.inspections')
)
BEGIN
    ALTER TABLE dbo.inspections DROP CONSTRAINT FK_inspections_inspector;
END;

IF COL_LENGTH(N'dbo.inspections', N'inspection_frequency') IS NULL
    ALTER TABLE dbo.inspections ADD inspection_frequency NVARCHAR(20) NOT NULL CONSTRAINT DF_inspections_freq DEFAULT N'monthly';

IF COL_LENGTH(N'dbo.inspections', N'inspection_date') IS NULL
    ALTER TABLE dbo.inspections ADD inspection_date NVARCHAR(10) NULL CONSTRAINT DF_inspections_date DEFAULT N'';

IF COL_LENGTH(N'dbo.inspections', N'edit_history') IS NULL
    ALTER TABLE dbo.inspections ADD edit_history NVARCHAR(MAX) NULL CONSTRAINT DF_inspections_edit_history DEFAULT N'[]';

IF COL_LENGTH(N'dbo.inspections', N'inspector_department') IS NULL
    ALTER TABLE dbo.inspections ADD inspector_department NVARCHAR(20) NULL CONSTRAINT DF_inspections_insp_dept DEFAULT N'';

IF COL_LENGTH(N'dbo.inspections', N'is_cross_department') IS NULL
    ALTER TABLE dbo.inspections ADD is_cross_department BIT NOT NULL CONSTRAINT DF_inspections_cross_dept DEFAULT 0;

IF COL_LENGTH(N'dbo.inspections', N'cross_department_reason') IS NULL
    ALTER TABLE dbo.inspections ADD cross_department_reason NVARCHAR(255) NULL CONSTRAINT DF_inspections_cross_reason DEFAULT N'';

-- 4. ตารางประวัติการขอเบิกและควบคุมสติกเกอร์ประจำเดือน (Safety Stickers)
IF OBJECT_ID(N'dbo.stickers', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.stickers (
        id NVARCHAR(50) NOT NULL PRIMARY KEY,
        department NVARCHAR(20) NOT NULL,
        sub_unit NVARCHAR(20) NOT NULL CONSTRAINT DF_stickers_sub_unit DEFAULT N'',
        month NVARCHAR(10) NOT NULL,
        quantity_requested INT NOT NULL CONSTRAINT DF_stickers_qty_req DEFAULT 0,
        quantity_approved INT NOT NULL CONSTRAINT DF_stickers_qty_app DEFAULT 0,
        inspections_json NVARCHAR(MAX) NULL CONSTRAINT DF_stickers_insp DEFAULT N'[]',
        status NVARCHAR(30) NOT NULL CONSTRAINT DF_stickers_status DEFAULT N'pending',
        requested_by NVARCHAR(50) NULL,
        requested_by_name NVARCHAR(150) NULL CONSTRAINT DF_stickers_req_name DEFAULT N'',
        approved_by NVARCHAR(50) NULL,
        approved_by_name NVARCHAR(150) NULL CONSTRAINT DF_stickers_app_name DEFAULT N'',
        affixed_confirmed_by NVARCHAR(150) NULL CONSTRAINT DF_stickers_affix_by DEFAULT N'',
        requested_at DATETIME2 NOT NULL CONSTRAINT DF_stickers_req_at DEFAULT SYSUTCDATETIME(),
        approved_at DATETIME2 NULL,
        affixed_at DATETIME2 NULL,
        notes NVARCHAR(MAX) NULL CONSTRAINT DF_stickers_notes DEFAULT N'',
        created_at DATETIME2 NOT NULL CONSTRAINT DF_stickers_created DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_stickers_updated DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_stickers_dept_sub_month UNIQUE (department, sub_unit, month)
    );
END;

IF COL_LENGTH(N'dbo.stickers', N'sub_unit') IS NULL
    ALTER TABLE dbo.stickers ADD sub_unit NVARCHAR(20) NOT NULL CONSTRAINT DF_stickers_sub_unit DEFAULT N'';

IF EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE name = N'UQ_stickers_dept_month' AND parent_object_id = OBJECT_ID(N'dbo.stickers')
)
BEGIN
    ALTER TABLE dbo.stickers DROP CONSTRAINT UQ_stickers_dept_month;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE name = N'UQ_stickers_dept_sub_month' AND parent_object_id = OBJECT_ID(N'dbo.stickers')
)
BEGIN
    EXEC sp_executesql N'ALTER TABLE dbo.stickers ADD CONSTRAINT UQ_stickers_dept_sub_month UNIQUE (department, sub_unit, month);';
END;

-- 5. ตารางบันทึก Metadata ไฟล์รูปภาพบน Microsoft Azure Blob Storage
IF OBJECT_ID(N'dbo.azure_blob_logs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.azure_blob_logs (
        id NVARCHAR(50) NOT NULL PRIMARY KEY,
        blob_name NVARCHAR(255) NOT NULL,
        container_name NVARCHAR(100) NOT NULL,
        blob_url NVARCHAR(MAX) NOT NULL,
        content_type NVARCHAR(100) NULL,
        size_bytes INT NULL CONSTRAINT DF_blob_logs_size DEFAULT 0,
        uploaded_by NVARCHAR(150) NULL,
        related_entity_id NVARCHAR(50) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_blob_logs_created DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_blob_logs_updated DEFAULT SYSUTCDATETIME()
    );
END;

-- 6. ตารางประเภทอุปกรณ์ไฟฟ้าและแม่แบบเช็คลิสต์ที่ปรับแต่งได้ (Equipment Types & Checklist Templates)
IF OBJECT_ID(N'dbo.equipment_types', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.equipment_types (
        id NVARCHAR(50) NOT NULL PRIMARY KEY,
        name NVARCHAR(150) NOT NULL UNIQUE,
        is_builtin BIT NOT NULL CONSTRAINT DF_eq_types_builtin DEFAULT 0,
        frequency NVARCHAR(20) NOT NULL CONSTRAINT DF_eq_types_freq DEFAULT N'monthly',
        option_style NVARCHAR(30) NOT NULL CONSTRAINT DF_eq_types_opt_style DEFAULT N'pass_fail',
        allow_na BIT NOT NULL CONSTRAINT DF_eq_types_allow_na DEFAULT 1,
        require_photo BIT NOT NULL CONSTRAINT DF_eq_types_req_photo DEFAULT 1,
        description NVARCHAR(255) NULL CONSTRAINT DF_eq_types_desc DEFAULT N'',
        items_json NVARCHAR(MAX) NOT NULL CONSTRAINT DF_eq_types_items DEFAULT N'[]',
        item_photo_required NVARCHAR(MAX) NULL CONSTRAINT DF_eq_types_item_photo DEFAULT N'[]',
        sort_order INT NOT NULL CONSTRAINT DF_eq_types_sort DEFAULT 100,
        is_active BIT NOT NULL CONSTRAINT DF_eq_types_active DEFAULT 1,
        updated_by NVARCHAR(150) NULL CONSTRAINT DF_eq_types_upd_by DEFAULT N'',
        created_at DATETIME2 NOT NULL CONSTRAINT DF_eq_types_created DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_eq_types_updated DEFAULT SYSUTCDATETIME()
    );
END;

IF COL_LENGTH(N'dbo.equipment_types', N'option_style') IS NULL
    ALTER TABLE dbo.equipment_types ADD option_style NVARCHAR(30) NOT NULL CONSTRAINT DF_eq_types_opt_style DEFAULT N'pass_fail';

IF COL_LENGTH(N'dbo.equipment_types', N'allow_na') IS NULL
    ALTER TABLE dbo.equipment_types ADD allow_na BIT NOT NULL CONSTRAINT DF_eq_types_allow_na DEFAULT 1;

IF COL_LENGTH(N'dbo.equipment_types', N'require_photo') IS NULL
    ALTER TABLE dbo.equipment_types ADD require_photo BIT NOT NULL CONSTRAINT DF_eq_types_req_photo DEFAULT 1;

IF COL_LENGTH(N'dbo.equipment_types', N'item_photo_required') IS NULL
    ALTER TABLE dbo.equipment_types ADD item_photo_required NVARCHAR(MAX) NULL CONSTRAINT DF_eq_types_item_photo DEFAULT N'[]';

-- 7. ตารางแผนกในโรงงานที่ Admin สามารถเพิ่มและแก้ไขชื่อได้ (Departments)
IF OBJECT_ID(N'dbo.departments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.departments (
        id NVARCHAR(50) NOT NULL PRIMARY KEY,
        code NVARCHAR(20) NOT NULL UNIQUE,
        name NVARCHAR(150) NOT NULL,
        short_name NVARCHAR(100) NULL CONSTRAINT DF_departments_short DEFAULT N'',
        is_builtin BIT NOT NULL CONSTRAINT DF_departments_builtin DEFAULT 0,
        sort_order INT NOT NULL CONSTRAINT DF_departments_sort DEFAULT 100,
        is_active BIT NOT NULL CONSTRAINT DF_departments_active DEFAULT 1,
        updated_by NVARCHAR(150) NULL CONSTRAINT DF_departments_upd_by DEFAULT N'',
        created_at DATETIME2 NOT NULL CONSTRAINT DF_departments_created DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_departments_updated DEFAULT SYSUTCDATETIME()
    );
END;

IF COL_LENGTH(N'dbo.departments', N'short_name') IS NULL
    ALTER TABLE dbo.departments ADD short_name NVARCHAR(100) NULL CONSTRAINT DF_departments_short DEFAULT N'';

-- 8. ตารางตั้งค่าการแสดงผลและระบบสำหรับ Admin (App Settings)
IF OBJECT_ID(N'dbo.app_settings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.app_settings (
        id NVARCHAR(50) NOT NULL PRIMARY KEY,
        setting_key NVARCHAR(100) NOT NULL UNIQUE,
        setting_value NVARCHAR(MAX) NOT NULL CONSTRAINT DF_app_settings_val DEFAULT N'[]',
        updated_by NVARCHAR(150) NULL CONSTRAINT DF_app_settings_upd_by DEFAULT N'',
        created_at DATETIME2 NOT NULL CONSTRAINT DF_app_settings_created DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_app_settings_updated DEFAULT SYSUTCDATETIME()
    );
END;

-- Indexes for high-performance dashboard and filtering queries
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_equipments_dept' AND object_id = OBJECT_ID(N'dbo.equipments'))
    CREATE INDEX idx_equipments_dept ON dbo.equipments(department, is_active);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_inspections_month_dept' AND object_id = OBJECT_ID(N'dbo.inspections'))
    CREATE INDEX idx_inspections_month_dept ON dbo.inspections(inspection_month, department);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_inspections_equip' AND object_id = OBJECT_ID(N'dbo.inspections'))
    CREATE INDEX idx_inspections_equip ON dbo.inspections(equipment_id);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_stickers_dept_month' AND object_id = OBJECT_ID(N'dbo.stickers'))
    CREATE INDEX idx_stickers_dept_month ON dbo.stickers(department, month);

-- One-time role split migration: convert pre-existing 'representative' accounts to 'inspector'
IF NOT EXISTS (SELECT 1 FROM dbo.app_settings WHERE setting_key = N'role_split_rep_to_inspector_v1')
BEGIN
    UPDATE dbo.users
    SET role = N'inspector', updated_at = SYSUTCDATETIME()
    WHERE role = N'representative';

    INSERT INTO dbo.app_settings (id, setting_key, setting_value, updated_by)
    VALUES (N'mig_role_split_v1', N'role_split_rep_to_inspector_v1', N'"done"', N'system');
END;
