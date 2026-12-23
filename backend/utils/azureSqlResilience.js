/**
 * Helpers for Microsoft Azure SQL Database Free Offer (Serverless Auto-Pause)
 * & Azure App Service Free Tier (F1) connection resilience.
 */

const AZURE_SQL_TRANSIENT_CODES = new Set([
  -2,    // Client timeout
  53,    // Network path / server not found during resume
  64,    // Connection terminated
  233,   // Connection initialization failed
  10928, // Resource ID limit
  10929, // Resource limit
  40197, // Service error processing request
  40501, // Service busy
  40540, // Service busy / transient
  40613, // Database is not currently available (Serverless auto-paused / resuming)
  40615, // Firewall / transient routing during failover
  49918, // Cannot process request: not enough resources
  49919, // Cannot process create/update request
  49920  // Cannot process request: too many operations
]);

const AZURE_SQL_TRANSIENT_ERRNOS = new Set([
  'ETIMEOUT',
  'ESOCKET',
  'ECONNRESET',
  'ECONNREFUSED',
  'ECONNCLOSED',
  'ENOTOPEN',
  'EPIPE',
  'ELOGIN'
]);

const TRANSIENT_MESSAGE_PATTERNS = [
  'not currently available',
  'auto-paused',
  'paused',
  'resuming',
  'connection lost',
  'connection is closed',
  'connection closed',
  'failed to connect',
  'timeout',
  'timed out',
  'socket hang up',
  'server is not found or was not accessible',
  'pool is draining',
  'resource governor'
];

function extractSqlErrorNumber(err) {
  if (!err || typeof err !== 'object') return null;
  const raw =
    err.number ??
    err.originalError?.info?.number ??
    err.originalError?.number ??
    err.precedingErrors?.[0]?.number;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function isTransientAzureSqlError(err) {
  if (!err) return false;
  const sqlNum = extractSqlErrorNumber(err);
  // Unique constraint / key violation is never transient
  if (sqlNum === 2627 || sqlNum === 2601 || err.code === 11000) {
    return false;
  }
  if (sqlNum !== null && AZURE_SQL_TRANSIENT_CODES.has(sqlNum)) {
    return true;
  }

  const code = String(err.code || err.originalError?.code || '').trim().toUpperCase();
  if (code && AZURE_SQL_TRANSIENT_ERRNOS.has(code)) {
    return true;
  }

  const msg = String(err.message || err.originalError?.message || '').toLowerCase();
  if (!msg) return false;
  return TRANSIENT_MESSAGE_PATTERNS.some(pattern => msg.includes(pattern));
}

function computeRetryDelayMs(attempt, baseDelayMs = 1500, maxDelayMs = 10000) {
  const safeAttempt = Math.max(1, Number(attempt) || 1);
  const exp = baseDelayMs * Math.pow(2, safeAttempt - 1);
  return Math.min(maxDelayMs, Math.round(exp));
}

function defaultSleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runWithAzureSqlRetry(operationFn, options = {}) {
  const maxRetries = Math.max(0, Number(options.maxRetries ?? 3));
  const baseDelayMs = Math.max(10, Number(options.baseDelayMs ?? 1500));
  const maxDelayMs = Math.max(baseDelayMs, Number(options.maxDelayMs ?? 10000));
  const sleepFn = typeof options.sleepFn === 'function' ? options.sleepFn : defaultSleep;
  const onRetry = typeof options.onRetry === 'function' ? options.onRetry : null;

  let attempt = 0;
  while (true) {
    try {
      return await operationFn(attempt);
    } catch (err) {
      attempt += 1;
      if (attempt > maxRetries || !isTransientAzureSqlError(err)) {
        throw err;
      }
      const delayMs = computeRetryDelayMs(attempt, baseDelayMs, maxDelayMs);
      if (onRetry) {
        await onRetry({ err, attempt, maxRetries, delayMs });
      }
      await sleepFn(delayMs);
    }
  }
}

module.exports = {
  AZURE_SQL_TRANSIENT_CODES,
  AZURE_SQL_TRANSIENT_ERRNOS,
  extractSqlErrorNumber,
  isTransientAzureSqlError,
  computeRetryDelayMs,
  runWithAzureSqlRetry
};
