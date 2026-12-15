const fs = require('fs');
const upload = require('../middleware/upload');
const azureStorage = require('../middleware/azureStorage');

const MAX_PHOTOS_PER_GROUP = 5;

function cleanupTempFiles(files) {
  if (!files) return;
  const flat = Array.isArray(files)
    ? files
    : Object.values(files).flat();
  for (const file of flat) {
    if (file?.path && fs.existsSync(file.path)) {
      fs.unlink(file.path, () => {});
    }
  }
}

function handleUploadMiddleware(multerMiddleware, maxCount = MAX_PHOTOS_PER_GROUP) {
  return (req, res, next) => {
    multerMiddleware(req, res, (err) => {
      if (!err) return next();
      const message = err.code === 'LIMIT_FILE_SIZE'
        ? 'ขนาดไฟล์รูปภาพต้องไม่เกิน 15MB ต่อไฟล์'
        : (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT')
        ? `แนบรูปภาพได้สูงสุด ${maxCount} ภาพ`
        : (err.message || 'ไม่สามารถอัปโหลดรูปภาพได้');
      return res.status(400).json({ success: false, message });
    });
  };
}

function parseJsonArrayParam(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Validate retained canonical URLs against the current stored URLs on the record,
 * upload any newly attached files, and return the merged canonical URL array.
 */
async function mergeRetainedAndUploadedPhotos({
  currentPhotos = [],
  existingParam,
  newFiles = [],
  department,
  month,
  uploader,
  entityId,
  maxPhotos = MAX_PHOTOS_PER_GROUP
}) {
  const allowedCanonical = new Set(
    (Array.isArray(currentPhotos) ? currentPhotos : [])
      .map(u => azureStorage.stripBlobSasUrl(u))
      .filter(Boolean)
  );

  let keptUrls = [...allowedCanonical];
  if (existingParam !== undefined) {
    const requestedExisting = parseJsonArrayParam(existingParam) || [];
    const seen = new Set();
    keptUrls = [];
    for (const rawUrl of requestedExisting) {
      const canonical = azureStorage.stripBlobSasUrl(rawUrl);
      if (canonical && allowedCanonical.has(canonical) && !seen.has(canonical)) {
        seen.add(canonical);
        keptUrls.push(canonical);
      }
    }
  }

  const incomingCount = Array.isArray(newFiles) ? newFiles.length : 0;
  if (keptUrls.length + incomingCount > maxPhotos) {
    const err = new Error(`แนบรูปภาพได้สูงสุด ${maxPhotos} ภาพ (คงเหลือได้อีก ${Math.max(0, maxPhotos - keptUrls.length)} ภาพ)`);
    err.statusCode = 400;
    throw err;
  }

  const uploadedUrls = [];
  for (const file of (newFiles || [])) {
    const res = await azureStorage.uploadFile(file, {
      department,
      month,
      uploader,
      entityId
    });
    uploadedUrls.push(res.url);
  }

  return [...keptUrls, ...uploadedUrls];
}

function buildUploadArrayMiddleware(fieldName = 'photos', maxCount = MAX_PHOTOS_PER_GROUP) {
  return handleUploadMiddleware(upload.array(fieldName, maxCount), maxCount);
}

function buildUploadFieldsMiddleware(fields, maxCount = MAX_PHOTOS_PER_GROUP) {
  return handleUploadMiddleware(upload.fields(fields), maxCount);
}

module.exports = {
  MAX_PHOTOS_PER_GROUP,
  cleanupTempFiles,
  parseJsonArrayParam,
  mergeRetainedAndUploadedPhotos,
  buildUploadArrayMiddleware,
  buildUploadFieldsMiddleware
};
