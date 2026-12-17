const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const DB = require('./database');
const azureStorage = require('./middleware/azureStorage');
const { protect, getJwtSecret } = require('./middleware/auth');
const { getValidDepartmentCodes } = require('./utils/departmentCatalog');
const { ensureRoleSplitMigration } = require('./utils/roleMigration');

const app = express();
const isProd = process.env.NODE_ENV === 'production';

// Trust Azure App Service / reverse proxy headers (X-Forwarded-For, X-Forwarded-Proto)
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// CORS configuration (supports comma-separated CORS_ORIGIN in Azure App Settings)
const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Allow same-origin / server-to-server / health probe requests without Origin header
    if (!origin) return callback(null, true);
    if (allowedOrigins.length > 0) {
      return allowedOrigins.includes(origin)
        ? callback(null, true)
        : callback(new Error(`CORS blocked for origin: ${origin}`));
    }
    // In development allow localhost origins; in production allow same-origin (no CORS_ORIGIN needed if unified App Service)
    if (!isProd) return callback(null, true);
    return callback(null, false);
  },
  credentials: allowedOrigins.length > 0
}));

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Static files for local uploads (used only in Local Emulation fallback mode)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Disable HTTP caching for all API responses so Dashboard & lists always show fresh DB state
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// API Routes
app.use('/api/auth',            require('./routes/auth'));
app.use('/api/users',           require('./routes/users'));
app.use('/api/equipment',       require('./routes/equipment'));
app.use('/api/equipment-types', require('./routes/equipmentTypes'));
app.use('/api/departments',     require('./routes/departments'));
app.use('/api/settings',        require('./routes/settings'));
app.use('/api/inspections',     require('./routes/inspections'));
app.use('/api/stickers',        require('./routes/stickers'));
app.use('/api/dashboard',       require('./routes/dashboard'));

// Health Check Endpoint (for Microsoft Azure App Service Health Check)
app.get('/api/health', async (req, res) => {
  const dbHealthy = await DB.ping();
  const dbStatus = DB.getStatus();
  const storageStatus = azureStorage.getStatus();

  res.status(dbHealthy ? 200 : 503).json({
    status: dbHealthy ? 'OK' : 'DEGRADED',
    message: dbHealthy ? 'E-Electrical Safety API is healthy' : 'Database connection unavailable',
    environment: process.env.NODE_ENV || 'development',
    database: {
      engine: dbStatus.engine,
      mode: dbStatus.mode,
      connected: dbHealthy
    },
    storage: {
      service: storageStatus.service,
      mode: storageStatus.mode,
      containerName: storageStatus.containerName
    },
    time: new Date().toISOString()
  });
});

// Authenticated System Status & Azure / SQL Information
app.get('/api/system/status', protect, async (req, res) => {
  try {
    const [userCount, equipCount, inspCount, stickerCount, deptCodes] = await Promise.all([
      DB.User.countDocuments(),
      DB.Equipment.countDocuments(),
      DB.Inspection.countDocuments(),
      DB.StickerRecord.countDocuments(),
      getValidDepartmentCodes().catch(() => ['PD', 'HR', 'MT1', 'UT', 'MT2', 'QAQC', 'SCWH'])
    ]);

    const dbStatus = DB.getStatus();

    res.json({
      success: true,
      database: {
        ...dbStatus,
        tables: {
          users: userCount,
          equipments: equipCount,
          inspections: inspCount,
          stickers: stickerCount
        }
      },
      storage: azureStorage.getStatus(),
      systemInfo: {
        name: 'E-Electrical Safety Inspection System',
        organization: "SCML (Thailand) Co., Ltd. (JDE Peet's)",
        departments: deptCodes,
        version: '2.0.0-azure-prod'
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Unknown API routes return clean JSON 404
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: `ไม่พบ API endpoint: ${req.originalUrl}` });
});

// Serve built React Frontend (Unified Azure App Service deployment)
const frontendDistDir = process.env.FRONTEND_DIST_PATH
  ? path.resolve(process.env.FRONTEND_DIST_PATH)
  : path.resolve(__dirname, '../frontend/dist');

if (fs.existsSync(path.join(frontendDistDir, 'index.html'))) {
  app.use(express.static(frontendDistDir, {
    maxAge: isProd ? '1d' : 0,
    index: false,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
    }
  }));

  // SPA Fallback for React Router paths (/inspection, /equipment, /sticker, /account, /login)
  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
}

// Global error handler (including Multer upload & CORS errors)
app.use((err, req, res, next) => {
  if (!err) return next();
  if (err.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE'
      ? 'ขนาดไฟล์รูปภาพเกินกำหนด (สูงสุด 15MB ต่อไฟล์)'
      : `อัปโหลดไฟล์ไม่สำเร็จ: ${err.message}`;
    return res.status(400).json({ success: false, message: msg });
  }
  const statusCode = err.status || (err.message?.startsWith('CORS') ? 403 : 500);
  console.error('Server error:', err.message);
  res.status(statusCode).json({
    success: false,
    message: isProd && statusCode === 500 ? 'เกิดข้อผิดพลาดภายในระบบ' : err.message
  });
});

const PORT = process.env.PORT || 5000;

async function startServer() {
  // Validate JWT_SECRET early in production
  getJwtSecret();

  await DB.connect();

  const autoSeed = process.env.AUTO_SEED !== 'false';
  if (autoSeed) {
    const userCount = await DB.User.countDocuments();
    if (userCount === 0) {
      console.log('🌱 ฐานข้อมูลว่างเปล่า กำลังเพิ่มข้อมูลเริ่มต้น (Users & Sample Equipment)...');
      const seedFunc = require('./seed');
      if (typeof seedFunc === 'function') {
        await seedFunc();
      }
    }
  }

  await ensureRoleSplitMigration();

  const server = app.listen(PORT, () => {
    console.log(`🚀 E-Electrical Safety Server running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
    console.log(`🗄️  Database Mode     : ${DB.getStatus().mode}`);
    console.log(`☁️  Azure Blob Storage: ${azureStorage.getStatus().mode}`);
    if (fs.existsSync(path.join(frontendDistDir, 'index.html'))) {
      console.log(`🌐 Serving Frontend   : ${frontendDistDir}`);
    }
  });

  const shutdown = (signal) => {
    console.log(`\n🛑 Received ${signal}, shutting down gracefully...`);
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('❌ Failed to start server:', err.message);
    process.exit(1);
  });
}

module.exports = { app, startServer };
