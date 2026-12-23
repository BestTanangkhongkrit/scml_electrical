/**
 * Session-scoped client read cache for E-Electrical Safety Web App.
 * Prevents automatic or redundant GET refetches when switching pages/tabs;
 * cached entries stay active until a user mutation (Add / Delete / Edit / Inspect / Sticker / Reset),
 * explicit manual Refresh (`forceRefresh: true`), or login/logout occurs.
 */

const DEFAULT_MAX_ENTRIES = 120

const MUTATION_INVALIDATION_RULES = [
  { match: ['/auth/login', '/auth/guest', '/auth/register', '/auth/logout'], targets: '*' },
  { match: ['/auth/forgot-password'], targets: ['/users'] },
  { match: ['/auth/profile', '/auth/change-password', '/users'], targets: ['/users', '/auth/me', '/dashboard', '/system/status'] },
  { match: ['/departments'], targets: ['/departments', '/equipment', '/inspections', '/dashboard', '/stickers', '/users', '/system/status'] },
  { match: ['/equipment-types'], targets: ['/equipment-types', '/equipment', '/inspections', '/dashboard', '/stickers', '/system/status'] },
  { match: ['/equipment'], targets: ['/equipment', '/inspections', '/dashboard', '/stickers', '/system/status'] },
  { match: ['/inspections'], targets: ['/inspections', '/equipment', '/dashboard', '/stickers', '/system/status'] },
  { match: ['/stickers'], targets: ['/stickers', '/dashboard', '/system/status'] },
  { match: ['/dashboard'], targets: ['/dashboard', '/inspections', '/equipment', '/stickers', '/system/status'] },
  { match: ['/settings/branding'], targets: ['/settings/branding', '/system/status'] },
  { match: ['/settings/customization'], targets: ['/settings/customization', '/dashboard', '/system/status'] },
  { match: ['/settings/equipment-display'], targets: ['/settings/equipment-display', '/equipment', '/inspections', '/system/status'] },
  { match: ['/settings'], targets: ['/settings', '/dashboard', '/equipment', '/system/status'] }
]

const UNCACHEABLE_GET_PATTERNS = [
  /^\/equipment\/check-asset-id(?:$|\?)/,
  /^\/users\/[^/]+\/password(?:$|\?)/,
  /^\/health(?:$|\?)/
]

export function normalizeApiPath(rawUrl = '') {
  let clean = String(rawUrl || '').trim()
  if (/^https?:\/\//i.test(clean)) {
    try {
      const parsed = new URL(clean)
      clean = `${parsed.pathname}${parsed.search}`
    } catch {
      // keep raw fallback
    }
  }
  const qIdx = clean.indexOf('?')
  let pathname = qIdx >= 0 ? clean.slice(0, qIdx) : clean
  if (pathname === '/api') pathname = '/'
  else if (pathname.startsWith('/api/')) pathname = pathname.slice(4)
  if (!pathname.startsWith('/')) pathname = `/${pathname}`
  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1)
  }
  return {
    pathname,
    query: qIdx >= 0 ? clean.slice(qIdx + 1) : ''
  }
}

export function normalizeGetCacheKey(rawUrl = '', params = undefined) {
  const { pathname, query } = normalizeApiPath(rawUrl)
  const merged = []

  if (query) {
    const inlineParams = new URLSearchParams(query)
    for (const [k, v] of inlineParams.entries()) {
      if (k === '_t') continue
      merged.push([k, v])
    }
  }

  if (params instanceof URLSearchParams) {
    for (const [k, v] of params.entries()) {
      if (k === '_t') continue
      merged.push([k, v])
    }
  } else if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      if (k === '_t' || v === undefined || v === null) continue
      if (Array.isArray(v)) {
        for (const item of v) {
          if (item !== undefined && item !== null) {
            merged.push([k, String(item)])
          }
        }
      } else {
        merged.push([k, String(v)])
      }
    }
  }

  if (merged.length === 0) return pathname
  merged.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
  const sortedSearch = new URLSearchParams()
  for (const [k, v] of merged) {
    sortedSearch.append(k, v)
  }
  const qs = sortedSearch.toString()
  return qs ? `${pathname}?${qs}` : pathname
}

export function isUncacheableGetPath(rawUrl = '') {
  const { pathname } = normalizeApiPath(rawUrl)
  return UNCACHEABLE_GET_PATTERNS.some(re => re.test(pathname))
}

export function resolveInvalidationTargets(rawUrl = '') {
  const { pathname } = normalizeApiPath(rawUrl)
  for (const rule of MUTATION_INVALIDATION_RULES) {
    const matched = rule.match.some(
      prefix => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
    if (matched) return rule.targets
  }
  return '*'
}

export function cloneCachedPayload(value) {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value
  }
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value)
    } catch {
      // fall through to JSON clone
    }
  }
  try {
    return JSON.parse(JSON.stringify(value))
  } catch {
    return value
  }
}

export function createClientReadCache({ maxEntries = DEFAULT_MAX_ENTRIES } = {}) {
  const store = new Map()
  const stats = {
    hits: 0,
    misses: 0,
    invalidations: 0,
    writeEpoch: 0
  }

  const getWriteEpoch = () => stats.writeEpoch

  const bumpWriteEpoch = () => {
    stats.writeEpoch += 1
    return stats.writeEpoch
  }

  const matchesPrefix = (cacheKey, prefix) => {
    const { pathname: keyPath } = normalizeApiPath(cacheKey)
    const { pathname: normPrefix } = normalizeApiPath(prefix)
    return keyPath === normPrefix || keyPath.startsWith(`${normPrefix}/`)
  }

  const get = (cacheKey) => {
    if (!cacheKey || !store.has(cacheKey)) {
      stats.misses += 1
      return null
    }
    const entry = store.get(cacheKey)
    stats.hits += 1
    return {
      ...entry,
      data: cloneCachedPayload(entry.data)
    }
  }

  const set = (cacheKey, payload, meta = {}) => {
    if (!cacheKey) return null
    if (store.size >= maxEntries && !store.has(cacheKey)) {
      const oldestKey = store.keys().next().value
      if (oldestKey !== undefined) store.delete(oldestKey)
    }
    const cachedAt = Number(meta.cachedAt) || Date.now()
    const entry = {
      status: Number(meta.status) || 200,
      statusText: meta.statusText || 'OK',
      headers: meta.headers ? { ...meta.headers } : {},
      data: cloneCachedPayload(payload),
      cachedAt
    }
    // Refresh insertion order cleanly
    store.delete(cacheKey)
    store.set(cacheKey, entry)
    return cachedAt
  }

  const invalidate = (prefixes) => {
    stats.writeEpoch += 1
    if (!prefixes || prefixes === '*') {
      const cleared = store.size
      store.clear()
      stats.invalidations += Math.max(1, cleared)
      return cleared
    }
    const list = Array.isArray(prefixes) ? prefixes : [prefixes]
    let removed = 0
    for (const key of Array.from(store.keys())) {
      if (list.some(prefix => matchesPrefix(key, prefix))) {
        store.delete(key)
        removed += 1
      }
    }
    stats.invalidations += 1
    return removed
  }

  const invalidateForMutation = (mutationUrl) => {
    const targets = resolveInvalidationTargets(mutationUrl)
    return invalidate(targets)
  }

  const clear = () => invalidate('*')

  const getStats = () => ({
    size: store.size,
    hits: stats.hits,
    misses: stats.misses,
    invalidations: stats.invalidations,
    writeEpoch: stats.writeEpoch
  })

  return {
    getWriteEpoch,
    bumpWriteEpoch,
    get,
    set,
    invalidate,
    invalidateForMutation,
    clear,
    getStats
  }
}
