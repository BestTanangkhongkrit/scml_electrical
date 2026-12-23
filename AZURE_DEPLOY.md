# คู่มือการ Deploy ระบบ E-Electrical Safety Inspection ขึ้น Microsoft Azure Portal (Production)

สถาปัตยกรรม Production บน Microsoft Azure ประกอบด้วย 3 บริการหลัก:
1. **Microsoft Azure SQL Database** — ฐานข้อมูลหลัก (เชื่อมต่อจริงด้วย `mssql`, สร้างตารางอัตโนมัติจาก `backend/database/schema.sql`)
2. **Microsoft Azure Blob Storage** — จัดเก็บรูปภาพหลักฐานการตรวจเช็ค (ใช้ `@azure/storage-blob` SDK รองรับ Private Container + Dynamic Signed SAS URL)
3. **Microsoft Azure App Service (Linux / Node 24 LTS)** — รัน Backend API พร้อมเสิร์ฟหน้าเว็บ React (`frontend/dist`) ภายใต้โดเมน HTTPS เดียวกัน

---

## ขั้นตอนที่ 1: สร้าง Microsoft Azure SQL Database

1. เข้าสู่ [Microsoft Azure Portal](https://portal.azure.com) → ค้นหา **SQL databases** → คลิก **+ Create**
2. ตั้งค่าหลัก:
   - **Resource group**: สร้างใหม่ เช่น `rg-scml-electrical-safety`
   - **Database name**: `scml_safety`
   - **Server**: คลิก **Create new** เช่น `scml-safety-sql` (Location แนะนำ: `Southeast Asia`)
   - **Authentication method**: เลือก **Use SQL authentication** และตั้ง `Server admin login` + `Password` (จดเก็บไว้)
   - **Compute + storage**: เลือกตามงบประมาณ (แนะนำ Serverless / Basic / Standard S0)
3. ไปที่แท็บ **Networking**:
   - **Connectivity method**: `Public endpoint`
   - **Allow Azure services and resources to access this server**: เลือก **Yes** (จำเป็นเพื่อให้ Azure App Service เชื่อมต่อเข้ามาได้)
4. คลิก **Review + create** → **Create**
5. เมื่อสร้างเสร็จ เข้าไปที่ Database `scml_safety` → เมนู **Connection strings** → แท็บ **ADO.NET (SQL authentication)** → คัดลอกค่าและแทนที่ `{your_password}` ด้วยรหัสผ่านจริง

> **หมายเหตุ:** ไม่ต้องรัน `schema.sql` ด้วยมือ เมื่อ Backend เชื่อมต่อ Azure SQL ครั้งแรก ระบบจะสร้างตารางทั้ง 5 ตาราง (`users`, `equipments`, `inspections`, `stickers`, `azure_blob_logs`) และ Indexes ให้อัตโนมัติ

---

## ขั้นตอนที่ 2: สร้าง Microsoft Azure Blob Storage

1. ใน Azure Portal ค้นหา **Storage accounts** → คลิก **+ Create**
2. ตั้งค่าหลัก:
   - **Resource group**: `rg-scml-electrical-safety`
   - **Storage account name**: ชื่อเฉพาะตัวพิมพ์เล็ก เช่น `scmlsafetyblob`
   - **Region**: `Southeast Asia`
   - **Performance**: `Standard` | **Redundancy**: `LRS` (หรือ `ZRS`)
3. คลิก **Review + create** → **Create**
4. เมื่อสร้างเสร็จ เข้าไปที่ Storage Account:
   - เมนู **Data storage → Containers** → คลิก **+ Container** → ตั้งชื่อ `scml-safety-inspections` (ตั้ง Anonymous access level เป็น **Private** เพื่อความปลอดภัย)
   - เมนู **Security + networking → Access keys** → คลิก **Show** และคัดลอก **Connection string** (ของ key1)

---

## ขั้นตอนที่ 3: สร้าง Microsoft Azure App Service (Web App)

1. ใน Azure Portal ค้นหา **App Services** → คลิก **+ Create → Web App**
2. ตั้งค่าหลัก:
   - **Resource group**: `rg-scml-electrical-safety`
   - **Name**: เช่น `scml-electrical-safety` (จะได้ URL `https://scml-electrical-safety.azurewebsites.net`)
   - **Publish**: `Code` (หรือ `Container` หากใช้ `Dockerfile`)
   - **Runtime stack**: `Node 24 LTS`
   - **Operating System**: `Linux`
   - **Region**: `Southeast Asia`
   - **Pricing Plan**: รองรับทั้ง **Free (`F1`)** และ **Basic (`B1`) ขึ้นไป** (ระบบปรับให้ประหยัด CPU/Bandwidth และรองรับ Auto-Pause ของ Azure SQL Free Offer แล้ว)
3. คลิก **Review + create** → **Create**

> **คำแนะนำเฉพาะสำหรับ Microsoft Azure Free Plan (`App Service F1` + `Azure SQL Serverless Free Offer` + `Blob Free`):**
> - **App Service F1 (60 CPU นาที/วัน, 165 MB/วัน, 1 GB RAM/Disk):** ระบบเปิด **Gzip Compression**, **แยก Code-Splitting (`React.lazy`)**, แคชไฟล์ Static 30 วัน, แคชข้อมูลฝั่งเว็บไม่ให้ยิงซ้ำเมื่อสลับหน้า + อัปเดตเมื่อมี **เพิ่ม/ลบ/แก้ไข/ตรวจเช็ค/กดรีเฟรชเท่านั้น**, และ **ตัดการดึงข้อมูลอัตโนมัติพื้นหลังออกทั้งหมด** (ช่วยให้ Azure SQL เข้าโหมด Auto-Pause ได้เต็มที่)
> - **ปิด Continuous Health Ping:** บน F1 และ SQL Serverless Free **ไม่ควรเปิด Ping `/api/health` ถี่ๆ ทุกนาที** เพราะจะปลุก SQL จนหมดโควต้า 100,000 vCore-sec/เดือน (หากต้องการเช็กแค่สถานะ App โดยไม่ปลุก SQL ให้เรียก `/api/health?probe=app`)
> - **Azure SQL Auto-Pause Recovery:** เมื่อไม่มีคนใช้งานเกิน 1 ชั่วโมงแล้วเปิดเว็บใหม่ Backend จะรอปลุก SQL และคืน HTTP `503 (AZURE_SQL_WAKING)` พร้อมหน้าจอแจ้งเตือนให้ Frontend ลองเชื่อมใหม่อัตโนมัติ 15–45 วินาทีโดยไม่ทำให้ App Crash

---

## ขั้นตอนที่ 4: ตั้งค่า Environment Variables ใน Azure App Service

เข้าไปที่ Web App → เมนู **Settings → Environment variables → App settings** แล้วเพิ่มค่าต่อไปนี้ (ดูตัวอย่างใน `backend/.env.example`):

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `JWT_SECRET` | สตริงสุ่มยาวอย่างน้อย 32 ตัวอักษร (สร้างด้วย `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |
| `JWT_EXPIRE` | `7d` |
| `AZURE_SQL_CONNECTION_STRING` | Connection String จากขั้นตอนที่ 1 |
| `AZURE_STORAGE_CONNECTION_STRING` | Connection String จากขั้นตอนที่ 2 |
| `AZURE_STORAGE_CONTAINER_NAME` | `scml-safety-inspections` |
| `AZURE_STORAGE_PUBLIC_ACCESS` | `false` |
| `AUTO_SEED` | `true` *(สร้างข้อมูลตั้งต้นครั้งแรกเมื่อตาราง users ว่าง)* |
| `AZURE_SQL_POOL_MAX` | `5` *(แนะนำสำหรับ Free Plan เพื่อประหยัด RAM และ SQL vCore)* |
| `FREE_PLAN_CACHE_TTL_MS` | `300000` *(แคชข้อมูลคงที่ 5 นาที และล้างอัตโนมัติทันทีที่ Admin แก้ไข)* |

จากนั้นไปที่ **Settings → Configuration → General settings**:
- **Startup Command**: `node backend/server.js`
- **Always On**: ปิด (`Off`) สำหรับ Free Plan F1 (F1 ไม่รองรับ และช่วยให้ประหยัดทรัพยากร) หรือเปิด (`On`) หากใช้ Basic B1 ขึ้นไป
- **HTTPS Only** (ใน Settings → Configuration หรือ TLS/SSL): `On`

และตั้งค่า **Monitoring → Health check** *(เฉพาะแผน Basic B1 ขึ้นไป; สำหรับ Free Plan F1 + SQL Free แนะนำให้ปิดไว้เพื่อไม่ให้ SQL ถูกปลุกตลอดเวลา)*:
- **Path** (ถ้าเปิด): `/api/health?probe=app` *(เช็ก App โดยไม่ปลุก Azure SQL)* หรือ `/api/health`

---

## ขั้นตอนที่ 5: Deploy โค้ดขึ้น Azure App Service

เลือกได้ 2 วิธี:

### วิธีที่ A: Deploy อัตโนมัติผ่าน GitHub Actions (แนะนำ)
1. Push โค้ดขึ้น GitHub Repository (ไฟล์ `.gitignore` จะกัน `.env` และ `node_modules` ให้อัตโนมัติ)
2. ใน Azure Portal → Web App → คลิก **Download publish profile**
3. ใน GitHub Repo → **Settings → Secrets and variables → Actions** → เพิ่ม Secret ชื่อ `AZURE_WEBAPP_PUBLISH_PROFILE` แล้ววางเนื้อหาไฟล์ Publish Profile
4. แก้ชื่อ `AZURE_WEBAPP_NAME` ใน `.github/workflows/azure-deploy.yml` ให้ตรงกับชื่อ Web App บน Azure
5. Push เข้า branch `main` → GitHub Actions จะ Build Frontend + ติดตั้ง Backend + Deploy ขึ้น Azure ให้อัตโนมัติ

### วิธีที่ B: Deploy ด้วย Docker Container (Azure Container Registry / Container Apps)
ใช้ไฟล์ `Dockerfile` ที่เตรียมไว้ที่ root ของโปรเจกต์ได้เลย:
```bash
docker build -t scml-electrical-safety:latest .
```

---

## ขั้นตอนที่ 6: ตรวจสอบหลัง Deploy (Post-Deploy Checklist)

1. เปิด `https://<your-app>.azurewebsites.net/api/health`
   - ต้องได้ HTTP `200 OK`
   - `database.mode` = `"Azure SQL Cloud Live"` และ `database.connected` = `true`
   - `storage.mode` = `"Azure Cloud Live"`
2. ล็อกอินด้วยบัญชี `admin` แล้วเข้าไปที่เมนู **จัดการบัญชี → เปลี่ยนรหัสผ่านทันที** (และเปลี่ยนรหัสผ่านบัญชี `she` และตัวแทนแผนกทั้งหมด)
3. ทดสอบบันทึกผลตรวจพร้อมแนบรูปภาพ 1 รายการ แล้วตรวจสอบว่า:
   - รูปภาพปรากฏขึ้นใน **Azure Portal → Storage Account → Containers → scml-safety-inspections**
   - ข้อมูลปรากฏใน **Azure SQL Database → Query editor** (`SELECT TOP 10 * FROM dbo.inspections;`)
   - เปิดดูรูปภาพจากหน้าประวัติการตรวจได้ปกติ
