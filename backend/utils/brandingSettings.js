const DB = require('../database');
const azureStorage = require('../middleware/azureStorage');
const { getOrLoadCached, invalidateCachedKey } = require('./freePlanCache');

const BRANDING_SETTING_KEY = 'site_branding';
const BRANDING_CACHE_KEY = 'settings:site_branding';
const VALID_LOGIN_THEMES = new Set(['coffee', 'blue']);

const DEFAULT_BRANDING = {
  appName: 'E-Electrical Safety',
  appSubtitle: 'ระบบตรวจเช็คความปลอดภัยเครื่องใช้ไฟฟ้าประจำเดือน',
  companyName: 'SCML (Thailand) Co., Ltd.',
  companyTagline: "SCML Thailand · JDE Peet's",
  loginTheme: 'coffee',
  primaryLogoUrl: '',
  secondaryLogoUrl: '',
  showSecondaryLogo: true
};

function sanitizeLogoUrl(rawUrl) {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  if (str.startsWith('data:image/')) {
    return str.length <= 750 * 1024 ? str : '';
  }
  return azureStorage.stripBlobSasUrl(str);
}

function normalizeBrandingConfig(raw = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const strOrDefault = (val, fallback, maxLen = 160) => {
    if (val === undefined || val === null) return fallback;
    const cleaned = String(val).trim().slice(0, maxLen);
    return cleaned || fallback;
  };
  const theme = String(src.loginTheme || '').trim().toLowerCase();

  return {
    appName: strOrDefault(src.appName, DEFAULT_BRANDING.appName, 100),
    appSubtitle: strOrDefault(src.appSubtitle, DEFAULT_BRANDING.appSubtitle, 200),
    companyName: strOrDefault(src.companyName, DEFAULT_BRANDING.companyName, 140),
    companyTagline:
      src.companyTagline !== undefined && src.companyTagline !== null
        ? String(src.companyTagline).trim().slice(0, 140)
        : DEFAULT_BRANDING.companyTagline,
    loginTheme: VALID_LOGIN_THEMES.has(theme) ? theme : DEFAULT_BRANDING.loginTheme,
    primaryLogoUrl: sanitizeLogoUrl(src.primaryLogoUrl),
    secondaryLogoUrl: sanitizeLogoUrl(src.secondaryLogoUrl),
    showSecondaryLogo:
      src.showSecondaryLogo === undefined
        ? DEFAULT_BRANDING.showSecondaryLogo
        : src.showSecondaryLogo === true || src.showSecondaryLogo === 'true' || src.showSecondaryLogo === '1'
  };
}

function buildBrandingResponse(doc = null) {
  const cfg = normalizeBrandingConfig(doc?.settingValue || {});
  return {
    settingKey: BRANDING_SETTING_KEY,
    ...cfg,
    primaryLogoUrl: cfg.primaryLogoUrl ? azureStorage.signBlobUrl(cfg.primaryLogoUrl) : '',
    secondaryLogoUrl: cfg.secondaryLogoUrl ? azureStorage.signBlobUrl(cfg.secondaryLogoUrl) : '',
    defaultBranding: { ...DEFAULT_BRANDING },
    updatedBy: doc?.updatedBy || '',
    updatedAt: doc?.updatedAt || null
  };
}

async function getBrandingSettings() {
  const doc = await getOrLoadCached(
    BRANDING_CACHE_KEY,
    () => DB.AppSetting.findOne({ settingKey: BRANDING_SETTING_KEY }),
    { scope: DB.AppSetting }
  );
  return buildBrandingResponse(doc);
}

async function saveBrandingSettings(nextConfig, updatedBy = '') {
  const normalized = normalizeBrandingConfig(nextConfig);
  const existing = await DB.AppSetting.findOne({ settingKey: BRANDING_SETTING_KEY });
  const saved = existing
    ? await DB.AppSetting.findByIdAndUpdate(
        existing._id || existing.id,
        { settingValue: normalized, updatedBy: String(updatedBy || '') },
        { new: true }
      )
    : await DB.AppSetting.create({
        settingKey: BRANDING_SETTING_KEY,
        settingValue: normalized,
        updatedBy: String(updatedBy || '')
      });

  invalidateCachedKey(BRANDING_CACHE_KEY, DB.AppSetting);
  return buildBrandingResponse(saved || { settingValue: normalized, updatedBy, updatedAt: new Date().toISOString() });
}

async function resetBrandingSettings(updatedBy = '') {
  return saveBrandingSettings({ ...DEFAULT_BRANDING }, updatedBy);
}

module.exports = {
  BRANDING_SETTING_KEY,
  DEFAULT_BRANDING,
  normalizeBrandingConfig,
  getBrandingSettings,
  saveBrandingSettings,
  resetBrandingSettings
};
