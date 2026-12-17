export function getInspectionEquipId(insp) {
  if (!insp || !insp.equipment) return ''
  if (typeof insp.equipment === 'object') {
    return String(insp.equipment._id || insp.equipment.id || '')
  }
  return String(insp.equipment)
}

export function collectInspectionPhotos(insp) {
  if (!insp || typeof insp !== 'object') return []
  const seen = new Set()
  const out = []
  const pushUrl = (u) => {
    if (!u || typeof u !== 'string') return
    if (!seen.has(u)) {
      seen.add(u)
      out.push(u)
    }
  }
  if (Array.isArray(insp.photosAfter)) insp.photosAfter.forEach(pushUrl)
  if (Array.isArray(insp.checklist)) {
    for (const c of insp.checklist) {
      if (Array.isArray(c?.photos)) c.photos.forEach(pushUrl)
    }
  }
  if (out.length === 0 && Array.isArray(insp.photosBefore)) {
    insp.photosBefore.forEach(pushUrl)
  }
  return out
}

function parseMs(val) {
  if (!val) return 0
  const ms = Date.parse(val)
  return Number.isNaN(ms) ? 0 : ms
}

export function getInspectionActivityMs(insp) {
  if (!insp) return 0
  let maxMs = Math.max(
    parseMs(insp.submittedAt),
    parseMs(insp.createdAt),
    parseMs(insp.repairedAt)
  )
  if (Array.isArray(insp.editHistory)) {
    for (const entry of insp.editHistory) {
      const ems = parseMs(entry?.editedAt)
      if (ems > maxMs) maxMs = ems
    }
  }
  return maxMs
}

function isNewerInspection(prev, candidate) {
  if (!prev) return true
  const prevMs = getInspectionActivityMs(prev)
  const candMs = getInspectionActivityMs(candidate)
  if (prevMs !== candMs) return candMs > prevMs
  const prevDate = String(prev.inspectionDate || '')
  const candDate = String(candidate.inspectionDate || '')
  if (prevDate !== candDate) return candDate > prevDate
  return String(candidate.submittedAt || '') > String(prev.submittedAt || '')
}

/**
 * Group current-month inspections by equipmentId, tracking latest check/edit
 * and total checks/unique dates for fast lookup on picker and equipment cards.
 */
export function buildMonthlyInspectionMap(inspections = []) {
  const map = new Map()
  for (const insp of inspections) {
    const eqId = getInspectionEquipId(insp)
    if (!eqId) continue

    const entry = map.get(eqId) || {
      latest: null,
      count: 0,
      datesSet: new Set()
    }
    entry.count += 1
    const dateKey = String(insp.inspectionDate || String(insp.submittedAt || '').slice(0, 10)).trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      entry.datesSet.add(dateKey)
    }
    if (isNewerInspection(entry.latest, insp)) {
      entry.latest = insp
    }
    map.set(eqId, entry)
  }

  for (const entry of map.values()) {
    const hist = Array.isArray(entry.latest?.editHistory) ? entry.latest.editHistory : []
    entry.latestEdit = hist.length > 0 ? hist[hist.length - 1] : null
  }
  return map
}
