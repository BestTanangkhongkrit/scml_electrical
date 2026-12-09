const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const DB = require('./database');
const azureStorage = require('./middleware/azureStorage');

const app = express();

// Middleware
app.use(cors({
  origin: '*',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static files for uploaded images (Local Azure emulator storage)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.use('/api/auth',        require('./routes/auth'));
app.use('/api/users',       require('./routes/users'));
app.use('/api/equipment',   require('./routes/equipment'));
app.use('/api/inspections', require('./routes/inspections'));
app.use('/api/stickers',    require('./routes/stickers'));
app.use('/api/dashboard',   require('./routes/dashboard'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'E-Electrical Safety API is running',
    database: 'SQL Database (ANSI-SQL / Microsoft Azure SQL Compatible)',
    storage: azureStorage.getStatus(),
    time: new Date()
  });
});

// System Status & Azure / SQL Information
app.get('/api/system/status', async (req, res) => {
  try {
    const userCount = await DB.User.countDocuments();
    const equipCount = await DB.Equipment.countDocuments();
    const inspCount = await DB.Inspection.countDocuments();
    const stickerCount = await DB.StickerRecord.countDocuments();

    res.json({
      success: true,
      database: {
        engine: 'SQL Database Engine',
        tables: {
          users: userCount,
          equipments: equipCount,
          inspections: inspCount,
          stickers: stickerCount
        },
        schemaFile: 'database/schema.sql',
        liveDumpFile: 'data/scml_safety_database.sql',
        azureSqlCompatible: true
      },
      storage: azureStorage.getStatus(),
      systemInfo: {
        name: 'E-Electrical Safety Inspection System',
        organization: 'SCML (Thailand) Co., Ltd. (JDE Peet\'s)',
        departments: ['PD', 'HR', 'MT1', 'UT', 'MT2', 'QAQC', 'SCWH'],
        version: '2.0.0-sql-azure'
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

const PORT = process.env.PORT || 5000;

// Connect to SQL Database and start server
DB.connect().then(async () => {
  const userCount = await DB.User.countDocuments();
  if (userCount === 0) {
    console.log('🌱 ฐานข้อมูลว่างเปล่า กำลังเพิ่มข้อมูลเริ่มต้น (Users & Sample Equipment)...');
    const seedFunc = require('./seed');
    if (typeof seedFunc === 'function') {
      await seedFunc();
    }
  }

  app.listen(PORT, () => {
    console.log(`🚀 E-Electrical Safety Server running on http://localhost:${PORT}`);
    console.log(`☁️  Azure Blob Storage Service: ${azureStorage.getStatus().mode}`);
  });
});

module.exports = app;
