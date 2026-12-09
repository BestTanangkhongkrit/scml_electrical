const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Use diskStorage with destination folder
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const month = new Date().toISOString().slice(0, 7);
    const dept = req.user?.department || 'general';
    const dir = path.join(__dirname, '../uploads', month, dept);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|webp|heic/;
  const ext = allowed.test(path.extname(file.originalname).toLowerCase());
  const mime = allowed.test(file.mimetype) || file.mimetype.startsWith('image/');
  if (ext || mime) return cb(null, true);
  cb(new Error('อนุญาตเฉพาะไฟล์รูปภาพ (jpg, png, webp, heic) เท่านั้น'));
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 15 * 1024 * 1024 } // 15MB per file for high-res smartphone cameras
});

module.exports = upload;
