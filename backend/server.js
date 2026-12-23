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
const { createGzipMiddleware } = require('./utils/gzipMiddleware');
const { getCacheStats } = require('./utils/freePlanCache');
const { isTransientAzureSqlError } = require('./utils/azureSqlResilience');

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

// Gzip compression for JSON, HTML, JS, CSS (reduces Azure App Service F1 165MB/day egress by ~70-85%)
app.use(createGzipMiddleware({ minBytes: 1024 }));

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

let dbReady = false;
let dbReadyPromise = null;
let lastBootstrapAttemptMs = 0;

function resetBootstrapState() {
  dbReady = false;
  dbReadyPromise = null;
}

async function ensureDatabaseReady() {
  if (dbReady) return true;
  if (dbReadyPromise) return dbReadyPromise;

  lastBootstrapAttemptMs = Date.now();
  dbReadyPromise = (async () => {
    try {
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
      dbReady = true;
      return true;
    } catch (err) {
      dbReadyPromise = null;
      throw err;
    }
  })();

  return dbReadyPromise;
}

// Non-blocking Azure SQL Serverless Auto-Pause wake gate for API requests
const WAKE_GATE_WAIT_MS = Math.max(500, Number(process.env.AZURE_SQL_WAKE_WAIT_MS || 8000));
app.use('/api', async (req, res, next) => {
  if (req.path === '/health') return next();
  if (dbReady) return next();

  try {
    const readyPromise = ensureDatabaseReady();
    const outcome = await Promise.race([
      readyPromise.then(() => 'ready'),
      new Promise(resolve => setTimeout(() => resolve('timeout'), WAKE_GATE_WAIT_MS))
    ]);

    if (outcome === 'ready') {
      return next();
    }

    const wakeStatus = typeof DB.getWakeStatus === 'function' ? DB.getWakeStatus() : {};
    res.setHeader('Retry-After', '5');
    return res.status(503).json({
      success: false,
      code: 'AZURE_SQL_WAKING',
      waking: true,
      retryAfterSeconds: 5,
      retryAttempt: wakeStatus.retryAttempt || 1,
      message: 'ฐานข้อมูล Microsoft Azure SQL (Free Plan) กำลังตื่นจากการพักระบบ กรุณารอสักครู่...'
    });
  } catch (err) {
    if (isTransientAzureSqlError(err)) {
      res.setHeader('Retry-After', '5');
      return res.status(503).json({
        success: false,
        code: 'AZURE_SQL_WAKING',
        waking: true,
        retryAfterSeconds: 5,
        message: 'ฐานข้อมูล Microsoft Azure SQL (Free Plan) กำลังตื่นจากการพักระบบ กรุณารอสักครู่...'
      });
    }
    return next(err);
  }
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

// Health Check Endpoint (supports ?probe=app to verify App Service F1 without waking Auto-Paused Azure SQL)
app.get('/api/health', async (req, res) => {
  const appOnlyProbe = req.query.probe === 'app' || req.query.lightweight === '1';
  const dbStatus = DB.getStatus();
  const wakeStatus = typeof DB.getWakeStatus === 'function' ? DB.getWakeStatus() : { state: 'connected', waking: false };
  const storageStatus = azureStorage.getStatus();

  if (appOnlyProbe) {
    return res.status(200).json({
      status: 'OK',
      probe: 'app',
      message: 'App Service Free (F1) container is alive (SQL wake skipped)',
      environment: process.env.NODE_ENV || 'development',
      database: {
        engine: dbStatus.engine,
        mode: dbStatus.mode,
        connected: Boolean(dbStatus.connected),
        waking: Boolean(wakeStatus.waking),
        wakeState: wakeStatus.state
      },
      freePlan: {
        gzipEnabled: true,
        sqlPoolMax: dbStatus.poolMax || 5,
        cache: getCacheStats()
      },
      time: new Date().toISOString()
    });
  }

  let dbHealthy = false;
  try {
    if (!dbReady && (Date.now() - lastBootstrapAttemptMs > 5000 || !dbReadyPromise)) {
      await ensureDatabaseReady().catch(() => false);
    }
    dbHealthy = await DB.ping();
  } catch {
    dbHealthy = false;
  }
  const latestDbStatus = DB.getStatus();
  const latestWakeStatus = typeof DB.getWakeStatus === 'function' ? DB.getWakeStatus() : wakeStatus;

  res.status(dbHealthy ? 200 : 503).json({
    status: dbHealthy ? 'OK' : (latestWakeStatus.waking ? 'WAKING' : 'DEGRADED'),
    code: !dbHealthy && latestWakeStatus.waking ? 'AZURE_SQL_WAKING' : undefined,
    waking: Boolean(!dbHealthy && latestWakeStatus.waking),
    message: dbHealthy
      ? 'E-Electrical Safety API is healthy'
      : (latestWakeStatus.waking
        ? 'Azure SQL Serverless Freeกำลังตื่นจากโหมดพักระบบ'
        : 'Database connection unavailable'),
    environment: process.env.NODE_ENV || 'development',
    database: {
      engine: latestDbStatus.engine,
      mode: latestDbStatus.mode,
      connected: dbHealthy,
      waking: Boolean(latestWakeStatus.waking),
      wakeState: latestWakeStatus.state
    },
    storage: {
      service: storageStatus.service,
      mode: storageStatus.mode,
      containerName: storageStatus.containerName
    },
    freePlan: {
      gzipEnabled: true,
      sqlPoolMax: latestDbStatus.poolMax || 5,
      cache: getCacheStats()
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
      azureFreePlan: {
        appServiceTier: 'Free (F1) Optimized',
        gzipCompression: true,
        bundleCodeSplitting: true,
        sqlAutoPauseRetry: true,
        sqlPoolMax: dbStatus.poolMax || 5,
        schemaFastVerified: Boolean(dbStatus.schemaFastVerified),
        catalogCache: getCacheStats()
      },
      systemInfo: {
        name: 'E-Electrical Safety Inspection System',
        organization: "SCML (Thailand) Co., Ltd. (JDE Peet's)",
        departments: deptCodes,
        version: '2.1.0-azure-free-ready'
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
  const assetsSegment = `${path.sep}assets${path.sep}`;
  app.use(express.static(frontendDistDir, {
    maxAge: isProd ? '1d' : 0,
    index: false,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      } else if (isProd && filePath.includes(assetsSegment)) {
        // Vite content-hashed chunks can be cached aggressively to save Azure F1 165MB/day egress
        res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
      }
    }
  }));

  // SPA Fallback for React Router paths (/inspection, /equipment, /sticker, /account, /login)
  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
}

// Global error handler (including Multer upload, CORS & Azure SQL Auto-Pause recovery errors)
app.use((err, req, res, next) => {
  if (!err) return next();
  if (err.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE'
      ? 'ขนาดไฟล์รูปภาพเกินกำหนด (สูงสุด 15MB ต่อไฟล์)'
      : `อัปโหลดไฟล์ไม่สำเร็จ: ${err.message}`;
    return res.status(400).json({ success: false, message: msg });
  }
  if (isTransientAzureSqlError(err)) {
    res.setHeader('Retry-After', '5');
    return res.status(503).json({
      success: false,
      code: 'AZURE_SQL_WAKING',
      waking: true,
      retryAfterSeconds: 5,
      message: 'ฐานข้อมูล Microsoft Azure SQL (Free Plan) กำลังตื่นจากการพักระบบ กรุณารอสักครู่...'
    });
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

  if (isProd && process.env.ALLOW_LOCAL_DB_FALLBACK !== 'true' && typeof DB.isConfigured === 'function' && !DB.isConfigured()) {
    throw new Error(
      'AZURE_SQL_CONNECTION_STRING (or AZURE_SQL_SERVER + AZURE_SQL_DATABASE) is required when NODE_ENV=production. ' +
      'Set ALLOW_LOCAL_DB_FALLBACK=true only if you intentionally want ephemeral local storage.'
    );
  }

  // Bind HTTP port immediately on Azure App Service Free (F1) so container startup never times out
  // while Azure SQL Serverless Free wakes from auto-pause.
  const server = app.listen(PORT, () => {
    console.log(`🚀 E-Electrical Safety Server running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
    console.log(`🗄️  Database Mode     : ${DB.getStatus().mode}`);
    console.log(`☁️  Azure Blob Storage: ${azureStorage.getStatus().mode}`);
    console.log('⚡ Azure Free Plan   : Gzip Compression + Catalog Cache + Auto-Pause Retry Enabled');
    if (fs.existsSync(path.join(frontendDistDir, 'index.html'))) {
      console.log(`🌐 Serving Frontend   : ${frontendDistDir}`);
    }
  });

  if (typeof DB.isConfigured === 'function' && DB.isConfigured()) {
    ensureDatabaseReady()
      .then(() => {
        console.log('✅ Azure SQL Database initialized & ready.');
      })
      .catch((err) => {
        console.warn(`⚠️ Initial Azure SQL wake still in progress (${err.message}); incoming API requests will retry automatically.`);
      });
  } else {
    await ensureDatabaseReady();
  }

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

module.exports = { app, startServer, ensureDatabaseReady, resetBootstrapState };
