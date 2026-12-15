const multer = require('multer');
const path = require('path');
const fs = require('fs');
const azureStorage = require('./azureStorage');

// Use memoryStorage when Azure Blob Storage is configured (no leftover temp files on App Service disk)
const storage = azureStorage.isLiveConfigured
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (req, file, cb) => {
        const month = new Date().toISOString().slice(0, 7);
        const dept = (req.user?.department || 'general').replace(/[^a-zA-Z0-9_-]/g, '');
        const dir = path.join(__dirname, '../uploads', month, dept);
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      },
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
        const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        cb(null, `${unique}${ext}`);
      }
    });

const fileFilter = (req, file, cb) => {
  const name = String(file.originalname || '').toLowerCase();
  const mimeType = String(file.mimetype || '').toLowerCase();
  if (mimeType.includes('svg') || path.extname(name) === '.svg') {
    return cb(new Error('ไม่อนุญาตไฟล์ SVG กรุณาใช้ไฟล์รูปภาพ (jpg, png, webp, heic)'));
  }
  const allowed = /jpeg|jpg|png|webp|heic|heif|jfif|avif|bmp|gif/;
  const ext = allowed.test(path.extname(name));
  const mime = allowed.test(mimeType) || mimeType.startsWith('image/');
  if (ext || mime) return cb(null, true);
  cb(new Error('อนุญาตเฉพาะไฟล์รูปภาพ (jpg, png, webp, heic) เท่านั้น'));
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 15 * 1024 * 1024 } // 15MB per file for smartphone cameras
});

module.exports = upload;
