const EQUIPMENT_PERMISSION_LABELS = {
  add: 'เพิ่มอุปกรณ์',
  edit: 'แก้ไขอุปกรณ์',
  delete: 'ลบอุปกรณ์'
};

function normalizeUserRole(role) {
  if (role === 'she_officer') return 'she';
  return role || 'representative';
}

function getDefaultEquipmentPermissions(role) {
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

function parseNullableBoolean(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return undefined;
}

function getDefaultCrossDeptPermission(role) {
  const normRole = normalizeUserRole(role);
  return normRole === 'admin' || normRole === 'she';
}

/**
 * Resolve effective equipment CRUD permissions for a user.
 * Admins always receive all three permissions; other roles use explicit per-user flags
 * when assigned by Admin and fall back to their role defaults otherwise.
 */
function resolveUserEquipmentPermissions(user) {
  const role = normalizeUserRole(user?.role);
  const defaults = getDefaultEquipmentPermissions(role);
  if (role === 'admin') {
    return defaults;
  }

  const pick = (key) => {
    const direct = user?.[key];
    if (typeof direct === 'boolean') return direct;
    const nested = user?.permissions?.[key];
    if (typeof nested === 'boolean') return nested;
    return defaults[key];
  };

  return {
    canAddEquipment: pick('canAddEquipment'),
    canEditEquipment: pick('canEditEquipment'),
    canDeleteEquipment: pick('canDeleteEquipment')
  };
}

function canUserCrossDepartmentInspect(user) {
  const role = normalizeUserRole(user?.role);
  if (role === 'admin') return true;
  if (typeof user?.canCrossDepartmentInspect === 'boolean') {
    return user.canCrossDepartmentInspect;
  }
  if (typeof user?.permissions?.canCrossDepartmentInspect === 'boolean') {
    return user.permissions.canCrossDepartmentInspect;
  }
  return getDefaultCrossDeptPermission(role);
}

function buildAuthUserPayload(user) {
  if (!user) return null;
  const role = normalizeUserRole(user.role);
  const permissions = resolveUserEquipmentPermissions({ ...user, role });
  const canCrossDepartmentInspect = canUserCrossDepartmentInspect({ ...user, role });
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
    ...permissions,
    canCrossDepartmentInspect,
    permissions: {
      ...permissions,
      canCrossDepartmentInspect
    }
  };
}

function extractPermissionOverridesFromBody(body = {}, targetRole = 'representative') {
  const role = normalizeUserRole(targetRole);
  if (role === 'admin') {
    return {
      canAddEquipment: true,
      canEditEquipment: true,
      canDeleteEquipment: true,
      canCrossDepartmentInspect: true
    };
  }

  const out = {};
  const source = body?.permissions && typeof body.permissions === 'object' ? body.permissions : body;
  for (const key of ['canAddEquipment', 'canEditEquipment', 'canDeleteEquipment', 'canCrossDepartmentInspect']) {
    const raw = body[key] !== undefined ? body[key] : source[key];
    const parsed = parseNullableBoolean(raw);
    if (parsed !== undefined) {
      out[key] = parsed;
    }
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

module.exports = {
  normalizeUserRole,
  getDefaultEquipmentPermissions,
  getDefaultCrossDeptPermission,
  parseNullableBoolean,
  resolveUserEquipmentPermissions,
  canUserCrossDepartmentInspect,
  buildAuthUserPayload,
  extractPermissionOverridesFromBody,
  requireEquipmentPermission
};
