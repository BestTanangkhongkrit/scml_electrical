const express = require('express');
const fs = require('fs');
const router = express.Router();
const azureStorage = require('../middleware/azureStorage');
const { protect, authorize } = require('../middleware/auth');
const { cleanupTempFiles, buildUploadFieldsMiddleware } = require('../utils/photoHelpers');
const {
  validateEquipmentDisplayInput,
  getEquipmentDisplaySettings,
  saveEquipmentDisplaySettings
} = require('../utils/equipmentDisplaySettings');
const {
  getBrandingSettings,
  saveBrandingSettings,
  resetBrandingSettings
} = require('../utils/brandingSettings');
const {
  getCustomizationSettings,
  saveCustomizationSettings,
  resetCustomizationSettings
} = require('../utils/siteCustomization');

const handleBrandingUpload = buildUploadFieldsMiddleware([
  { name: 'primaryLogo', maxCount: 1 },
  { name: 'secondaryLogo', maxCount: 1 }
], 2);

const MAX_LOCAL_LOGO_BYTES = 750 * 1024;

async function storeUploadedLogoFile(file, uploaderName, slotName) {
  if (!file) return '';
  if (azureStorage.isLiveConfigured) {
    const uploaded = await azureStorage.uploadFile(file, {
      department: 'BRANDING',
      month: 'site',
      uploader: uploaderName || 'Admin',
      entityId: slotName
    });
    return azureStorage.stripBlobSasUrl(uploaded.url) || uploaded.url;
  }
  const buf = file.buffer || (file.path && fs.existsSync(file.path) ? fs.readFileSync(file.path) : null);
  if (!buf || buf.length === 0) return '';
  if (buf.length > MAX_LOCAL_LOGO_BYTES) {
    const err = new Error('ไฟล์โลโก้มีขนาดใหญ่เกิน 750KB กรุณาใช้รูปที่เล็กลงหรือบีบอัดก่อนอัปโหลด');
    err.statusCode = 400;
    throw err;
  }
  const mime = file.mimetype && String(file.mimetype).startsWith('image/') ? file.mimetype : 'image/png';
  return `data:${mime};base64,${buf.toString('base64')}`;
}

// GET /api/settings/branding — Public site branding, logos & login theme
router.get('/branding', async (req, res) => {
  try {
    const data = await getBrandingSettings();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/settings/branding — Admin updates company logos, system titles & login theme
router.put('/branding', protect, authorize('admin'), handleBrandingUpload, async (req, res) => {
  try {
    const current = await getBrandingSettings();
    const body = req.body || {};
    const primaryFile = Array.isArray(req.files?.primaryLogo) ? req.files.primaryLogo[0] : null;
    const secondaryFile = Array.isArray(req.files?.secondaryLogo) ? req.files.secondaryLogo[0] : null;

    let nextPrimaryUrl = current.primaryLogoUrl ? azureStorage.stripBlobSasUrl(current.primaryLogoUrl) : '';
    if (body.removePrimaryLogo === true || body.removePrimaryLogo === 'true') {
      nextPrimaryUrl = '';
    } else if (primaryFile) {
      nextPrimaryUrl = await storeUploadedLogoFile(primaryFile, req.user?.name, 'primary-logo');
    } else if (body.primaryLogoUrl !== undefined) {
      nextPrimaryUrl = String(body.primaryLogoUrl || '').trim();
    }

    let nextSecondaryUrl = current.secondaryLogoUrl ? azureStorage.stripBlobSasUrl(current.secondaryLogoUrl) : '';
    if (body.removeSecondaryLogo === true || body.removeSecondaryLogo === 'true') {
      nextSecondaryUrl = '';
    } else if (secondaryFile) {
      nextSecondaryUrl = await storeUploadedLogoFile(secondaryFile, req.user?.name, 'secondary-logo');
    } else if (body.secondaryLogoUrl !== undefined) {
      nextSecondaryUrl = String(body.secondaryLogoUrl || '').trim();
    }

    const data = await saveBrandingSettings(
      {
        appName: body.appName !== undefined ? body.appName : current.appName,
        appSubtitle: body.appSubtitle !== undefined ? body.appSubtitle : current.appSubtitle,
        companyName: body.companyName !== undefined ? body.companyName : current.companyName,
        companyTagline: body.companyTagline !== undefined ? body.companyTagline : current.companyTagline,
        loginTheme: body.loginTheme !== undefined ? body.loginTheme : current.loginTheme,
        showSecondaryLogo: body.showSecondaryLogo !== undefined ? body.showSecondaryLogo : current.showSecondaryLogo,
        primaryLogoUrl: nextPrimaryUrl,
        secondaryLogoUrl: nextSecondaryUrl
      },
      req.user?.name || ''
    );

    res.json({
      success: true,
      message: 'บันทึกการตั้งค่าโลโก้และแบรนด์ระบบสำเร็จ',
      data
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  } finally {
    cleanupTempFiles(req.files);
  }
});

// POST /api/settings/branding/reset — Admin resets branding & logos back to default
router.post('/branding/reset', protect, authorize('admin'), async (req, res) => {
  try {
    const data = await resetBrandingSettings(req.user?.name || '');
    res.json({
      success: true,
      message: 'คืนค่าโลโก้และแบรนด์ระบบเป็นค่าเริ่มต้นเรียบร้อยแล้ว',
      data
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/settings/customization — Public site theme, layout, labels, dashboards & mode toggles
router.get('/customization', async (req, res) => {
  try {
    const data = await getCustomizationSettings();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/settings/customization — Admin updates theme, labels, dashboards, symbols & modes
router.put('/customization', protect, authorize('admin'), async (req, res) => {
  try {
    const data = await saveCustomizationSettings(req.body || {}, req.user?.name || '');
    res.json({
      success: true,
      message: 'บันทึกการปรับแต่งระบบเรียบร้อยแล้ว',
      data
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// POST /api/settings/customization/reset — Admin resets full customization or a specific section
router.post('/customization/reset', protect, authorize('admin'), async (req, res) => {
  try {
    const section = String(req.body?.section || '').trim();
    const data = await resetCustomizationSettings(section, req.user?.name || '');
    res.json({
      success: true,
      message: section
        ? `คืนค่าหมวด "${section}" เป็นค่าเริ่มต้นเรียบร้อยแล้ว`
        : 'คืนค่าการปรับแต่งทั้งหมดเป็นค่าเริ่มต้นเรียบร้อยแล้ว',
      data
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/settings/equipment-display — Authenticated users fetch Admin display visibility config
router.get('/equipment-display', protect, async (req, res) => {
  try {
    const data = await getEquipmentDisplaySettings();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/settings/equipment-display — Admin updates which equipment fields are hidden or shown
router.put('/equipment-display', protect, authorize('admin'), async (req, res) => {
  try {
    const { hiddenFields, error } = validateEquipmentDisplayInput(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }
    const data = await saveEquipmentDisplaySettings(hiddenFields, req.user?.name || '');
    res.json({
      success: true,
      message: 'บันทึกการตั้งค่าการแสดงผลข้อมูลอุปกรณ์สำเร็จ',
      data
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/settings/equipment-display/reset — Admin resets to show all equipment fields
router.post('/equipment-display/reset', protect, authorize('admin'), async (req, res) => {
  try {
    const data = await saveEquipmentDisplaySettings([], req.user?.name || '');
    res.json({
      success: true,
      message: 'คืนค่าการแสดงข้อมูลอุปกรณ์ทั้งหมดเรียบร้อยแล้ว',
      data
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
