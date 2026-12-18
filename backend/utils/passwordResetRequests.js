const crypto = require('crypto');
const DB = require('../database');

const PASSWORD_RESET_REQUESTS_KEY = 'password_reset_requests';
const MAX_RESET_REQUEST_HISTORY = 60;

function parseResetRequestsList(raw) {
  let parsed = raw;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      parsed = [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(item => item && typeof item === 'object' && item.id && item.username)
    .map(item => ({
      id: String(item.id),
      userId: String(item.userId || ''),
      username: String(item.username || ''),
      name: String(item.name || ''),
      employeeId: String(item.employeeId || ''),
      department: item.department || null,
      role: String(item.role || 'inspector'),
      status: ['pending', 'resolved', 'dismissed'].includes(item.status) ? item.status : 'pending',
      requestedAt: item.requestedAt || null,
      resolvedAt: item.resolvedAt || null,
      resolvedBy: String(item.resolvedBy || '')
    }));
}

async function readRequestsDoc() {
  if (!DB?.AppSetting?.findOne) {
    return { doc: null, items: [] };
  }
  const doc = await DB.AppSetting.findOne({ settingKey: PASSWORD_RESET_REQUESTS_KEY });
  return {
    doc,
    items: parseResetRequestsList(doc?.settingValue || [])
  };
}

async function writeRequestsList(items, existingDoc, updatedBy = '') {
  if (!DB?.AppSetting) return parseResetRequestsList(items);
  const trimmed = parseResetRequestsList(items).slice(0, MAX_RESET_REQUEST_HISTORY);
  if (existingDoc) {
    await DB.AppSetting.findByIdAndUpdate(
      existingDoc._id || existingDoc.id,
      { settingValue: trimmed, updatedBy: String(updatedBy || '') },
      { new: true }
    );
  } else {
    await DB.AppSetting.create({
      settingKey: PASSWORD_RESET_REQUESTS_KEY,
      settingValue: trimmed,
      updatedBy: String(updatedBy || '')
    });
  }
  return trimmed;
}

async function listPasswordResetRequests({ status = '' } = {}) {
  const { items } = await readRequestsDoc();
  const sorted = [...items].sort((a, b) => Date.parse(b.requestedAt || 0) - Date.parse(a.requestedAt || 0));
  if (status) {
    return sorted.filter(it => it.status === status);
  }
  return sorted;
}

async function createOrTouchPasswordResetRequest(user) {
  if (!user) return null;
  const userId = String(user._id || user.id || '');
  const now = new Date().toISOString();
  const { doc, items } = await readRequestsDoc();

  const existingIdx = items.findIndex(
    it => it.status === 'pending' && (it.userId === userId || it.username.toLowerCase() === String(user.username || '').toLowerCase())
  );

  let entry;
  if (existingIdx !== -1) {
    entry = {
      ...items[existingIdx],
      userId,
      username: String(user.username || ''),
      name: String(user.name || ''),
      employeeId: String(user.employeeId || ''),
      department: user.department || null,
      role: String(user.role || 'inspector'),
      requestedAt: now
    };
    items.splice(existingIdx, 1);
  } else {
    entry = {
      id: `pwr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      userId,
      username: String(user.username || ''),
      name: String(user.name || ''),
      employeeId: String(user.employeeId || ''),
      department: user.department || null,
      role: String(user.role || 'inspector'),
      status: 'pending',
      requestedAt: now,
      resolvedAt: null,
      resolvedBy: ''
    };
  }

  const next = [entry, ...items];
  await writeRequestsList(next, doc, user.username || 'self-request');
  return entry;
}

async function updatePasswordResetRequestStatus(requestId, status, adminName = '') {
  const { doc, items } = await readRequestsDoc();
  const idx = items.findIndex(it => it.id === String(requestId));
  if (idx === -1) return null;

  const nextStatus = status === 'dismissed' ? 'dismissed' : 'resolved';
  const updated = {
    ...items[idx],
    status: nextStatus,
    resolvedAt: new Date().toISOString(),
    resolvedBy: String(adminName || '')
  };
  items[idx] = updated;
  await writeRequestsList(items, doc, adminName);
  return updated;
}

async function resolvePendingRequestsForUser(userId, adminName = '') {
  if (!userId || !DB?.AppSetting?.findOne) return 0;
  try {
    const targetId = String(userId);
    const { doc, items } = await readRequestsDoc();
    let changed = 0;
    const now = new Date().toISOString();
    const next = items.map(it => {
      if (it.userId === targetId && it.status === 'pending') {
        changed++;
        return {
          ...it,
          status: 'resolved',
          resolvedAt: now,
          resolvedBy: String(adminName || '')
        };
      }
      return it;
    });
    if (changed > 0) {
      await writeRequestsList(next, doc, adminName);
    }
    return changed;
  } catch {
    return 0;
  }
}

module.exports = {
  PASSWORD_RESET_REQUESTS_KEY,
  listPasswordResetRequests,
  createOrTouchPasswordResetRequest,
  updatePasswordResetRequestStatus,
  resolvePendingRequestsForUser
};
