const EQUIPMENT_PERMISSION_LABELS = {
  add: 'เพิ่มอุปกรณ์',
  edit: 'แก้ไขอุปกรณ์',
  delete: 'ลบอุปกรณ์'
};

const EQUIPMENT_PERMISSION_KEYS = [
  'canAddEquipment',
  'canEditEquipment',
  'canDeleteEquipment'
];

const ALL_PERMISSION_KEYS = [
  ...EQUIPMENT_PERMISSION_KEYS,
  'canCrossDepartmentInspect'
];

const PERMISSION_UNIT_MS = {
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
  m: 30 * 24 * 60 * 60 * 1000
};

const MAX_DURATION_AMOUNT = 365;

const PERMISSION_DURATION_MS = {
  permanent: null,
  unlimited: null,
  '1h': 1 * PERMISSION_UNIT_MS.h,
  '2h': 2 * PERMISSION_UNIT_MS.h,
  '1d': 1 * PERMISSION_UNIT_MS.d,
  '1w': 1 * PERMISSION_UNIT_MS.w,
  '1m': 1 * PERMISSION_UNIT_MS.m
};

function parsePermissionDuration(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    const mode = String(raw.mode || raw.type || '').trim().toLowerCase();
    if (mode === 'keep') return { kind: 'keep' };
    if (mode === 'permanent' || mode === 'unlimited') return { kind: 'permanent', ms: null };
    const unit = String(raw.unit || '').trim().toLowerCase();
    const amountNum = Number(raw.amount ?? raw.value);
    if (Object.prototype.hasOwnProperty.call(PERMISSION_UNIT_MS, unit) && Number.isFinite(amountNum) && amountNum >= 1) {
      const clamped = Math.min(Math.floor(amountNum), MAX_DURATION_AMOUNT);
      return { kind: 'temporary', ms: clamped * PERMISSION_UNIT_MS[unit], amount: clamped, unit };
    }
    return null;
  }

  const str = String(raw).trim().toLowerCase();
  if (!str) return null;
  if (str === 'keep') return { kind: 'keep' };
  if (str === 'permanent' || str === 'unlimited') return { kind: 'permanent', ms: null };
  if (Object.prototype.hasOwnProperty.call(PERMISSION_DURATION_MS, str)) {
    return { kind: 'temporary', ms: PERMISSION_DURATION_MS[str] };
  }
  const match = str.match(/^(\d+)\s*([hdwm])$/);
  if (match) {
    const amount = Math.min(Math.max(1, parseInt(match[1], 10)), MAX_DURATION_AMOUNT);
    const unit = match[2];
    return { kind: 'temporary', ms: amount * PERMISSION_UNIT_MS[unit], amount, unit };
  }
  return null;
}

const VALID_ROLES = ['admin', 'she', 'representative', 'inspector'];
const GUEST_ROLE = 'guest';

const ROLE_PRIORITY = {
  admin: 0,
  she: 1,
  representative: 2,
  inspector: 3
};

function isGuestRole(userOrRole) {
  const raw = typeof userOrRole === 'string' ? userOrRole : userOrRole?.role;
  return String(raw || '').trim().toLowerCase() === GUEST_ROLE;
}

function normalizeUserRole(role) {
  if (role === 'she_officer') return 'she';
  const norm = String(role || '').trim();
  if (VALID_ROLES.includes(norm)) return norm;
  return 'inspector';
}

function getRoleSortPriority(role) {
  const normRole = normalizeUserRole(role);
  return Object.prototype.hasOwnProperty.call(ROLE_PRIORITY, normRole) ? ROLE_PRIORITY[normRole] : 99;
}

function sortUsersForHierarchy(users = []) {
  const toMs = (val) => {
    if (!val) return 0;
    const t = Date.parse(val);
    return Number.isFinite(t) ? t : 0;
  };
  return [...(users || [])].sort((a, b) => {
    const aPinned = Boolean(a?.isPinned);
    const bPinned = Boolean(b?.isPinned);
    if (aPinned !== bPinned) return aPinned ? -1 : 1;

    const rankDiff = getRoleSortPriority(a?.role) - getRoleSortPriority(b?.role);
    if (rankDiff !== 0) return rankDiff;

    const aTime = Math.max(toMs(a?.updatedAt), toMs(a?.createdAt), toMs(a?.pinnedAt));
    const bTime = Math.max(toMs(b?.updatedAt), toMs(b?.createdAt), toMs(b?.pinnedAt));
    if (bTime !== aTime) return bTime - aTime;

    return String(a?.name || '').localeCompare(String(b?.name || ''), 'th');
  });
}

function isDepartmentScopedRole(role) {
  if (isGuestRole(role)) return false;
  const normRole = normalizeUserRole(role);
  return normRole === 'representative' || normRole === 'inspector';
}

function getDefaultEquipmentPermissions(role) {
  if (isGuestRole(role)) {
    return {
      canAddEquipment: false,
      canEditEquipment: false,
      canDeleteEquipment: false
    };
  }
  const normRole = normalizeUserRole(role);
  if (normRole === 'admin') {
    return {
      canAddEquipment: true,
      canEditEquipment: true,
      canDeleteEquipment: true
    };
  }
  if (normRole === 'she') {
    return {
      canAddEquipment: true,
      canEditEquipment: true,
      canDeleteEquipment: false
    };
  }
  return {
    canAddEquipment: false,
    canEditEquipment: false,
    canDeleteEquipment: false
  };
}

function getDefaultCrossDeptPermission(role) {
  if (isGuestRole(role)) return true;
  const normRole = normalizeUserRole(role);
  return normRole === 'admin' || normRole === 'she';
}

function parseNullableBoolean(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return undefined;
}

function normalizePermissionExpiries(raw) {
  let obj = raw;
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj);
    } catch {
      obj = {};
    }
  }
  if (!obj || Array.isArray(obj) || typeof obj !== 'object') {
    return {};
  }
  const out = {};
  for (const key of ALL_PERMISSION_KEYS) {
    const val = obj[key];
    if (!val) continue;
    const ms = Date.parse(val);
    if (Number.isFinite(ms)) {
      out[key] = new Date(ms).toISOString();
    }
  }
  return out;
}

function isPermissionExpired(expVal, nowMs = Date.now()) {
  if (!expVal) return false;
  const ms = Date.parse(expVal);
  return Number.isFinite(ms) && ms <= nowMs;
}

function pickRawBooleanPermission(user, key, roleDefault) {
  const direct = user?.[key];
  if (typeof direct === 'boolean') return direct;
  const nested = user?.permissions?.[key];
  if (typeof nested === 'boolean') return nested;
  return roleDefault;
}

/**
 * Resolve effective equipment CRUD permissions for a user, taking expiration timestamps into account.
 * Admins always receive all three permissions; other roles automatically lose expired temporary grants.
 */
function resolveUserEquipmentPermissions(user, nowMs = Date.now()) {
  if (isGuestRole(user)) {
    return getDefaultEquipmentPermissions(GUEST_ROLE);
  }
  const role = normalizeUserRole(user?.role);
  const defaults = getDefaultEquipmentPermissions(role);
  if (role === 'admin') {
    return defaults;
  }

  const expiries = normalizePermissionExpiries(user?.permissionExpiries || user?.permissions?.expiries);
  const resolved = {};
  for (const key of EQUIPMENT_PERMISSION_KEYS) {
    const rawBool = pickRawBooleanPermission(user, key, defaults[key]);
    resolved[key] = Boolean(rawBool) && !isPermissionExpired(expiries[key], nowMs);
  }
  return resolved;
}

function canUserCrossDepartmentInspect(user, nowMs = Date.now()) {
  if (isGuestRole(user)) return true;
  const role = normalizeUserRole(user?.role);
  if (role === 'admin') return true;
  const expiries = normalizePermissionExpiries(user?.permissionExpiries || user?.permissions?.expiries);
  const rawBool = pickRawBooleanPermission(user, 'canCrossDepartmentInspect', getDefaultCrossDeptPermission(role));
  return Boolean(rawBool) && !isPermissionExpired(expiries.canCrossDepartmentInspect, nowMs);
}

function resolveActivePermissionExpiries(user, nowMs = Date.now()) {
  if (isGuestRole(user)) return {};
  const role = normalizeUserRole(user?.role);
  if (role === 'admin') return {};
  const eqPerms = resolveUserEquipmentPermissions(user, nowMs);
  const crossDept = canUserCrossDepartmentInspect(user, nowMs);
  const effective = { ...eqPerms, canCrossDepartmentInspect: crossDept };
  const expiries = normalizePermissionExpiries(user?.permissionExpiries || user?.permissions?.expiries);
  const out = {};
  for (const key of ALL_PERMISSION_KEYS) {
    if (effective[key] && expiries[key] && !isPermissionExpired(expiries[key], nowMs)) {
      out[key] = expiries[key];
    }
  }
  return out;
}

function collectExpiredPermissionPatch(user, nowMs = Date.now()) {
  if (!user) return null;
  const role = normalizeUserRole(user.role);
  if (role === 'admin') return null;

  const currentExpiries = normalizePermissionExpiries(user.permissionExpiries);
  const patch = {};
  const nextExpiries = { ...currentExpiries };
  let dirty = false;

  for (const key of ALL_PERMISSION_KEYS) {
    const expStr = currentExpiries[key];
    if (expStr && isPermissionExpired(expStr, nowMs)) {
      patch[key] = false;
      delete nextExpiries[key];
      dirty = true;
    }
  }

  if (!dirty) return null;
  patch.permissionExpiries = nextExpiries;
  return patch;
}

async function syncExpiredUserPermissions(DB, user, nowMs = Date.now()) {
  if (!user) return user;
  const patch = collectExpiredPermissionPatch(user, nowMs);
  if (!patch) return user;
  const userId = user._id || user.id;
  if (DB?.User?.findByIdAndUpdate && userId) {
    try {
      const updated = await DB.User.findByIdAndUpdate(userId, patch, { new: true });
      if (updated) return updated;
    } catch {
      // Fallback to in-memory patch if storage update fails transiently
    }
  }
  return { ...user, ...patch };
}

function buildAuthUserPayload(user, nowMs = Date.now()) {
  if (!user) return null;
  const role = normalizeUserRole(user.role);
  const permissions = resolveUserEquipmentPermissions({ ...user, role }, nowMs);
  const canCrossDepartmentInspect = canUserCrossDepartmentInspect({ ...user, role }, nowMs);
  const permissionExpiries = resolveActivePermissionExpiries({ ...user, role }, nowMs);
  return {
    id: user._id || user.id,
    _id: user._id || user.id,
    name: user.name,
    username: user.username,
    role,
    department: user.department ?? null,
    position: user.position || '',
    responsibleArea: user.responsibleArea || '',
    employeeId: user.employeeId || '',
    phone: user.phone || '',
    isActive: user.isActive !== false,
    isPinned: Boolean(user.isPinned),
    pinnedAt: user.pinnedAt || null,
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
    ...permissions,
    canCrossDepartmentInspect,
    permissionExpiries,
    permissions: {
      ...permissions,
      canCrossDepartmentInspect,
      expiries: permissionExpiries
    }
  };
}

function extractPermissionOverridesFromBody(body = {}, targetRole = 'inspector', existingUser = null, nowMs = Date.now()) {
  const role = normalizeUserRole(targetRole);
  if (role === 'admin') {
    return {
      canAddEquipment: true,
      canEditEquipment: true,
      canDeleteEquipment: true,
      canCrossDepartmentInspect: true,
      permissionExpiries: {}
    };
  }

  const out = {};
  const source = body?.permissions && typeof body.permissions === 'object' ? body.permissions : body;
  const rawDurations =
    (body?.permissionDurations && typeof body.permissionDurations === 'object' ? body.permissionDurations : null) ||
    (source?.durations && typeof source.durations === 'object' ? source.durations : {}) ||
    {};
  const rawExpiries =
    (body?.permissionExpiries && typeof body.permissionExpiries === 'object' && !Array.isArray(body.permissionExpiries)
      ? body.permissionExpiries
      : null) ||
    (source?.expiries && typeof source.expiries === 'object' && !Array.isArray(source.expiries) ? source.expiries : {}) ||
    {};

  const nextExpiries = normalizePermissionExpiries(existingUser?.permissionExpiries || {});
  let touchedExpiries = false;

  for (const key of ALL_PERMISSION_KEYS) {
    const raw = body[key] !== undefined ? body[key] : source[key];
    const parsed = parseNullableBoolean(raw);
    const parsedDur = parsePermissionDuration(rawDurations[key]);
    const hasExplicitExpiry = Object.prototype.hasOwnProperty.call(rawExpiries, key);

    if (parsed !== undefined) {
      out[key] = parsed;
    }

    if (parsed === false || parsed === null) {
      if (nextExpiries[key]) {
        delete nextExpiries[key];
        touchedExpiries = true;
      }
      continue;
    }

    const willBeActive = parsed === true || (parsed === undefined && Boolean(existingUser?.[key]));
    if (!willBeActive && !parsedDur && !hasExplicitExpiry) {
      continue;
    }

    if (parsedDur?.kind === 'keep') {
      continue;
    }

    if (parsedDur && (parsedDur.kind === 'permanent' || parsedDur.kind === 'temporary')) {
      if (parsedDur.ms === null) {
        delete nextExpiries[key];
      } else {
        out[key] = true;
        nextExpiries[key] = new Date(nowMs + parsedDur.ms).toISOString();
      }
      touchedExpiries = true;
    } else if (hasExplicitExpiry) {
      const val = rawExpiries[key];
      if (!val) {
        delete nextExpiries[key];
        touchedExpiries = true;
      } else {
        const expMs = Date.parse(val);
        if (Number.isFinite(expMs)) {
          out[key] = true;
          nextExpiries[key] = new Date(expMs).toISOString();
          touchedExpiries = true;
        }
      }
    } else if (parsed === true) {
      // Explicit true without duration defaults to permanent (clears old temporary countdown)
      if (nextExpiries[key]) {
        delete nextExpiries[key];
        touchedExpiries = true;
      }
    }
  }

  if (touchedExpiries) {
    out.permissionExpiries = nextExpiries;
  }
  return out;
}

function requireEquipmentPermission(action) {
  const keyMap = {
    add: 'canAddEquipment',
    edit: 'canEditEquipment',
    delete: 'canDeleteEquipment'
  };
  const field = keyMap[action];
  const label = EQUIPMENT_PERMISSION_LABELS[action] || action;

  return (req, res, next) => {
    const perms = resolveUserEquipmentPermissions(req.user);
    if (!field || !perms[field]) {
      return res.status(403).json({
        success: false,
        message: `บัญชีผู้ใช้นี้ไม่ได้รับสิทธิ์ในการ${label}`
      });
    }
    return next();
  };
}

function buildGuestUserPayload() {
  const permissions = getDefaultEquipmentPermissions(GUEST_ROLE);
  return {
    id: GUEST_ROLE,
    _id: GUEST_ROLE,
    name: 'ผู้เยี่ยมชม (Guest Mode)',
    username: GUEST_ROLE,
    role: GUEST_ROLE,
    isGuest: true,
    department: null,
    position: 'Guest Viewer (ดูข้อมูลอย่างเดียว)',
    responsibleArea: 'ทุกแผนก (อ่านอย่างเดียว)',
    employeeId: 'GUEST',
    phone: '',
    isActive: true,
    isPinned: false,
    pinnedAt: null,
    ...permissions,
    canCrossDepartmentInspect: true,
    permissionExpiries: {},
    permissions: {
      ...permissions,
      canCrossDepartmentInspect: true,
      expiries: {}
    }
  };
}

module.exports = {
  ALL_PERMISSION_KEYS,
  VALID_ROLES,
  GUEST_ROLE,
  ROLE_PRIORITY,
  PERMISSION_UNIT_MS,
  PERMISSION_DURATION_MS,
  MAX_DURATION_AMOUNT,
  parsePermissionDuration,
  isGuestRole,
  normalizeUserRole,
  getRoleSortPriority,
  sortUsersForHierarchy,
  isDepartmentScopedRole,
  getDefaultEquipmentPermissions,
  getDefaultCrossDeptPermission,
  parseNullableBoolean,
  normalizePermissionExpiries,
  isPermissionExpired,
  resolveUserEquipmentPermissions,
  canUserCrossDepartmentInspect,
  resolveActivePermissionExpiries,
  collectExpiredPermissionPatch,
  syncExpiredUserPermissions,
  buildAuthUserPayload,
  buildGuestUserPayload,
  extractPermissionOverridesFromBody,
  requireEquipmentPermission
};
