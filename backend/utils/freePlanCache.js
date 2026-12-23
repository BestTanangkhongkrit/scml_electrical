/**
 * Lightweight bounded in-memory TTL cache for rarely changing factory catalogs & settings
 * (departments, equipment types, site branding, UI customization, equipment display config).
 * Dramatically lowers Azure App Service F1 CPU minutes & Azure SQL Free vCore usage
 * while immediately invalidating on Admin mutations and isolating mocked test scopes.
 */

const DEFAULT_TTL_MS = Math.max(
  0,
  Number(process.env.FREE_PLAN_CACHE_TTL_MS || 5 * 60 * 1000)
);
const MAX_CACHE_ENTRIES = 120;

const globalStore = new Map();
const scopedStores = new WeakMap();
const stats = {
  hits: 0,
  misses: 0,
  invalidations: 0
};

function getStoreForScope(scopeObj) {
  if (!scopeObj || typeof scopeObj !== 'object') {
    return globalStore;
  }
  let store = scopedStores.get(scopeObj);
  if (!store) {
    store = new Map();
    scopedStores.set(scopeObj, store);
  }
  return store;
}

function getCachedValue(key, scopeObj = null) {
  if (DEFAULT_TTL_MS === 0) return { hit: false, value: undefined };
  const store = getStoreForScope(scopeObj);
  const entry = store.get(String(key));
  if (!entry) return { hit: false, value: undefined };
  if (entry.expiresAt <= Date.now()) {
    store.delete(String(key));
    return { hit: false, value: undefined };
  }
  stats.hits += 1;
  return { hit: true, value: entry.value };
}

function setCachedValue(key, value, scopeObj = null, ttlMs = DEFAULT_TTL_MS) {
  if (ttlMs <= 0) return;
  const store = getStoreForScope(scopeObj);
  const strKey = String(key);
  if (store.size >= MAX_CACHE_ENTRIES && !store.has(strKey)) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) store.delete(oldestKey);
  }
  store.set(strKey, {
    value,
    expiresAt: Date.now() + ttlMs
  });
}

async function getOrLoadCached(key, loaderFn, options = {}) {
  const scopeObj = options.scope || null;
  const ttlMs = options.ttlMs !== undefined ? Math.max(0, Number(options.ttlMs)) : DEFAULT_TTL_MS;
  if (ttlMs === 0) {
    return await loaderFn();
  }

  const cached = getCachedValue(key, scopeObj);
  if (cached.hit) {
    return cached.value;
  }

  stats.misses += 1;
  const loaded = await loaderFn();
  setCachedValue(key, loaded, scopeObj, ttlMs);
  return loaded;
}

function invalidateCachedKey(prefixOrKey, scopeObj = null) {
  const prefix = String(prefixOrKey || '');
  const stores = [globalStore];
  if (scopeObj && typeof scopeObj === 'object' && scopedStores.has(scopeObj)) {
    stores.push(scopedStores.get(scopeObj));
  }
  for (const store of stores) {
    for (const k of [...store.keys()]) {
      if (!prefix || k === prefix || k.startsWith(prefix)) {
        store.delete(k);
        stats.invalidations += 1;
      }
    }
  }
}

function clearAllCaches(scopeObj = null) {
  globalStore.clear();
  if (scopeObj && typeof scopeObj === 'object' && scopedStores.has(scopeObj)) {
    scopedStores.get(scopeObj).clear();
  }
  stats.invalidations += 1;
}

function getCacheStats() {
  return {
    ttlMs: DEFAULT_TTL_MS,
    globalKeys: globalStore.size,
    hits: stats.hits,
    misses: stats.misses,
    invalidations: stats.invalidations
  };
}

module.exports = {
  DEFAULT_TTL_MS,
  getCachedValue,
  setCachedValue,
  getOrLoadCached,
  invalidateCachedKey,
  clearAllCaches,
  getCacheStats
};
