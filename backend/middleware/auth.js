const jwt = require('jsonwebtoken');
const DB = require('../database');
const {
  GUEST_ROLE,
  isGuestRole,
  normalizeUserRole,
  resolveUserEquipmentPermissions,
  canUserCrossDepartmentInspect,
  resolveActivePermissionExpiries,
  syncExpiredUserPermissions,
  buildGuestUserPayload
} = require('../utils/permissions');

const DEV_FALLBACK_SECRET = 'scml_jwt_secret_key_2024_electrical_safety';

const GUEST_ALLOWED_GET_PATTERNS = [
  /^\/api\/auth\/me$/,
  /^\/api\/dashboard(\/.*)?$/,
  /^\/api\/equipment$/,
  /^\/api\/equipment\/(?!check-asset-id$)[^/]+$/,
  /^\/api\/inspections$/,
  /^\/api\/inspections\/daily-monthly-summary$/,
  /^\/api\/inspections\/checklist-template$/,
  /^\/api\/inspections\/checklist\/[^/]+$/,
  /^\/api\/inspections\/[^/]+$/,
  /^\/api\/equipment-types$/,
  /^\/api\/departments$/,
  /^\/api\/settings\/(branding|customization|equipment-display)$/
];

function isGuestAllowedRequest(req) {
  const method = String(req?.method || '').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return false;
  const rawUrl = String(req?.originalUrl || `${req?.baseUrl || ''}${req?.path || ''}` || '');
  const cleanPath = rawUrl.split('?')[0].replace(/\/+$/, '') || '/';
  return GUEST_ALLOWED_GET_PATTERNS.some(re => re.test(cleanPath));
}

function getJwtSecret() {
  const secret = (process.env.JWT_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production') {
    if (!secret || secret === DEV_FALLBACK_SECRET || secret.length < 32) {
      throw new Error(
        'JWT_SECRET must be configured with a strong secret (at least 32 characters) in production.'
      );
    }
    return secret;
  }
  return secret || DEV_FALLBACK_SECRET;
}

function normalizeRole(role) {
  return normalizeUserRole(role);
}

exports.getJwtSecret = getJwtSecret;
exports.normalizeRole = normalizeRole;
exports.isGuestAllowedRequest = isGuestAllowedRequest;

exports.protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) {
    return res.status(401).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึง กรุณาเข้าสู่ระบบ' });
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret());

    if (decoded?.id === GUEST_ROLE && isGuestRole(decoded?.role)) {
      if (!isGuestAllowedRequest(req)) {
        return res.status(403).json({
          success: false,
          code: 'GUEST_READ_ONLY',
          message: 'โหมดเยี่ยมชม (Guest Mode) สามารถดูข้อมูลได้เท่านั้น ไม่มีสิทธิ์แก้ไขหรือดำเนินการในส่วนนี้'
        });
      }
      req.user = buildGuestUserPayload();
      return next();
    }

    const user = await DB.User.findById(decoded.id);
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'บัญชีผู้ใช้ไม่มีในระบบหรือถูกระงับ' });
    }
    const syncedUser = await syncExpiredUserPermissions(DB, user);
    syncedUser.role = normalizeRole(syncedUser.role);
    const perms = resolveUserEquipmentPermissions(syncedUser);
    const canCrossDepartmentInspect = canUserCrossDepartmentInspect(syncedUser);
    const permissionExpiries = resolveActivePermissionExpiries(syncedUser);
    Object.assign(syncedUser, perms);
    syncedUser.canCrossDepartmentInspect = canCrossDepartmentInspect;
    syncedUser.permissionExpiries = permissionExpiries;
    syncedUser.permissions = {
      ...perms,
      canCrossDepartmentInspect,
      expiries: permissionExpiries
    };
    req.user = syncedUser;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Token ไม่ถูกต้องหรือหมดอายุ' });
  }
};

// Role-based access
exports.authorize = (...roles) => {
  return (req, res, next) => {
    const currentRole = normalizeRole(req.user?.role);
    if (!roles.includes(currentRole)) {
      return res.status(403).json({
        success: false,
        message: `Role "${currentRole}" ไม่มีสิทธิ์ใช้งานฟังก์ชันนี้`
      });
    }
    next();
  };
};
