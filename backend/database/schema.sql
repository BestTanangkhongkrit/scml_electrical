-- =====================================================================
-- E-Electrical Safety Inspection System
-- SCML (Thailand) Co., Ltd. (JDE Peet's)
-- Database: SQL Schema (ANSI SQL / Microsoft Azure SQL Database / MSSQL / MySQL / PostgreSQL)
-- =====================================================================

-- 1. ตารางข้อมูลผู้ใช้งานและผู้ตรวจความปลอดภัย (Users / Safety Inspectors)
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(50) PRIMARY KEY,
    employee_id VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,                  -- ชื่อ-นามสกุล / ชื่อผู้ตรวจ
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL DEFAULT 'representative', -- 'admin', 'she', 'representative'
    department VARCHAR(20),                      -- 'PD', 'HR', 'MT1', 'UT', 'MT2', 'QAQC', 'SCWH'
    responsible_area VARCHAR(150),               -- พื้นที่รับผิดชอบ (เช่น ฝ่ายผลิตสาย 1, โรงอาหาร, อาคารคลังสินค้า)
    phone VARCHAR(50),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. ตารางทะเบียนเครื่องมือและอุปกรณ์เครื่องใช้ไฟฟ้า (Electrical Equipments / Machinery)
CREATE TABLE IF NOT EXISTS equipments (
    id VARCHAR(50) PRIMARY KEY,
    asset_id VARCHAR(50) NOT NULL UNIQUE,        -- รหัสอุปกรณ์เครื่องใช้ไฟฟ้า (เช่น PD-001, HR-002)
    name VARCHAR(150) NOT NULL,                  -- ชื่ออุปกรณ์เครื่องใช้ไฟฟ้า
    type VARCHAR(100) NOT NULL,                  -- ประเภทของอุปกรณ์เครื่องใช้ไฟฟ้า (เช่น สว่านไฟฟ้า, ตู้กดน้ำ, กาต้มน้ำ)
    department VARCHAR(20) NOT NULL,             -- แผนก
    location VARCHAR(150),                       -- พื้นที่รับผิดชอบ / ตำแหน่งติดตั้ง
    responsible_person VARCHAR(100),             -- ผู้รับผิดชอบดูแลเครื่อง
    brand VARCHAR(100),                          -- ยี่ห้อ
    model VARCHAR(100),                          -- รุ่น / Model
    serial_number VARCHAR(100),                  -- Serial Number
    purchase_year INT,                           -- ปีที่จัดซื้อ
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    current_sticker_month VARCHAR(10),           -- เดือนที่ติดสติกเกอร์ล่าสุด (เช่น '2024-06')
    last_inspected_at TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. ตารางประวัติการตรวจเช็คความปลอดภัยประจำเดือน (Monthly Electrical Safety Inspections)
CREATE TABLE IF NOT EXISTS inspections (
    id VARCHAR(50) PRIMARY KEY,
    equipment_id VARCHAR(50) NOT NULL,           -- รหัสอ้างอิงเครื่อง
    equipment_asset_id VARCHAR(50) NOT NULL,     -- รหัสอุปกรณ์เครื่องใช้ไฟฟ้า (Asset ID)
    equipment_name VARCHAR(150) NOT NULL,        -- ชื่ออุปกรณ์
    equipment_type VARCHAR(100) NOT NULL,        -- ประเภทของอุปกรณ์เครื่องใช้ไฟฟ้า
    department VARCHAR(20) NOT NULL,             -- แผนก
    responsible_area VARCHAR(150),               -- พื้นที่รับผิดชอบ (Location / Zone)
    inspector_id VARCHAR(50) NOT NULL,           -- รหัสผู้ตรวจ
    inspector_name VARCHAR(100) NOT NULL,        -- ชื่อผู้ตรวจ (Inspector Name)
    inspection_month VARCHAR(10) NOT NULL,       -- เดือนที่ตรวจ (YYYY-MM)
    overall_result VARCHAR(20) NOT NULL,         -- 'pass' (ผ่าน), 'fail' (ไม่ผ่าน)
    checklist_json TEXT NOT NULL,                -- ข้อมูลรายการตรวจเช็ค (JSON Array 7 รายการมาตรฐาน)
    photos_before TEXT,                          -- ลิงก์รูปภาพก่อนตรวจ (Microsoft Azure Blob Storage URL)
    photos_after TEXT,                           -- ลิงก์รูปภาพหลังตรวจ/แก้ไข (Microsoft Azure Blob Storage URL)
    has_defect BOOLEAN DEFAULT FALSE,            -- พบข้อบกพร่องหรือไม่
    defect_description TEXT,                     -- รายละเอียดข้อบกพร่อง
    repair_status VARCHAR(30) DEFAULT 'none',    -- 'none', 'pending', 'repaired'
    repaired_at TIMESTAMP,
    repaired_by VARCHAR(100),
    sticker_eligible BOOLEAN DEFAULT FALSE,      -- มีสิทธิ์ได้รับสติกเกอร์ (เมื่อผ่านเกณฑ์)
    sticker_issued BOOLEAN DEFAULT FALSE,        -- เบิกสติกเกอร์แล้วหรือไม่
    sticker_issued_at TIMESTAMP,
    sticker_affixed BOOLEAN DEFAULT FALSE,       -- ยืนยันการนำสติกเกอร์ไปติดที่เครื่องจริงแล้ว
    sticker_affixed_at TIMESTAMP,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (equipment_id) REFERENCES equipments(id),
    FOREIGN KEY (inspector_id) REFERENCES users(id)
);

-- 4. ตารางประวัติการขอเบิกและควบคุมสติกเกอร์ประจำเดือน (Monthly Safety Sticker Quota & Records)
CREATE TABLE IF NOT EXISTS stickers (
    id VARCHAR(50) PRIMARY KEY,
    department VARCHAR(20) NOT NULL,             -- แผนกที่ขอเบิก
    month VARCHAR(10) NOT NULL,                  -- ประจำเดือน (YYYY-MM)
    requested_count INT DEFAULT 0,               -- จำนวนสติกเกอร์ที่ขอเบิก
    approved_count INT DEFAULT 0,                -- จำนวนสติกเกอร์ที่อนุมัติโดย จป. (SHE)
    status VARCHAR(30) DEFAULT 'pending',        -- 'pending', 'approved', 'rejected', 'affixed'
    requested_by VARCHAR(50),                    -- ID ผู้ขอเบิก
    requested_by_name VARCHAR(100),              -- ชื่อผู้ขอเบิก
    approved_by VARCHAR(50),                     -- ID ผู้ตรวจอนุมัติ (SHE)
    approved_by_name VARCHAR(100),               -- ชื่อผู้ตรวจอนุมัติ
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    approved_at TIMESTAMP,
    affixed_at TIMESTAMP,
    notes TEXT
);

-- 5. ตารางเก็บบันทึกไฟล์รูปภาพบน Microsoft Azure Blob Storage (Azure Storage Metadata)
CREATE TABLE IF NOT EXISTS azure_blob_logs (
    id VARCHAR(50) PRIMARY KEY,
    blob_name VARCHAR(255) NOT NULL,             -- ชื่อไฟล์ Blob บน Azure
    container_name VARCHAR(100) NOT NULL,        -- ชื่อ Azure Storage Container
    blob_url TEXT NOT NULL,                      -- Full URL บน Microsoft Azure Service
    content_type VARCHAR(100),                   -- MimeType (image/jpeg, image/png)
    size_bytes INT,                              -- ขนาดไฟล์ (Bytes)
    uploaded_by VARCHAR(100),                    -- ผู้อัปโหลด
    related_entity_id VARCHAR(50),               -- อ้างอิง inspection_id หรือ equipment_id
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ดัชนีเพื่อเพิ่มประสิทธิภาพการค้นหา (Indexes for High-Performance Queries)
CREATE INDEX IF NOT EXISTS idx_equipments_dept ON equipments(department);
CREATE INDEX IF NOT EXISTS idx_equipments_asset ON equipments(asset_id);
CREATE INDEX IF NOT EXISTS idx_inspections_month_dept ON inspections(inspection_month, department);
CREATE INDEX IF NOT EXISTS idx_inspections_equip ON inspections(equipment_id);
CREATE INDEX IF NOT EXISTS idx_stickers_dept_month ON stickers(department, month);
