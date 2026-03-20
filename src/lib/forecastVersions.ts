// ── Forecast Versions — persistence & week-label helpers ──────────────────

export interface WeekAdjustment {
  weekLabel: string   // YYYYWW e.g. "202613"
  proposed: number    // model output (immutable reference)
  adjusted: number    // user-corrected value
  comment: string     // required when adjusted !== proposed
}

export interface ForecastVersion {
  id: string
  skuId: string
  savedAt: string         // ISO 8601
  user: string
  modelName: string
  mape: number
  horizon: number
  weeks: WeekAdjustment[]
  overallComment: string
}

// ── ISO week helpers ───────────────────────────────────────────────────────

function isoWeeksInYear(year: number): number {
  // A year has 53 ISO weeks iff Jan 1 or Dec 31 falls on Thursday
  const jan1 = new Date(year, 0, 1).getDay()
  const dec31 = new Date(year, 11, 31).getDay()
  return jan1 === 4 || dec31 === 4 ? 53 : 52
}

/** Given a YYYYWW week code, return the next `count` week codes. */
export function computeFutureWeeks(lastWeek: string, count: number): string[] {
  let year = parseInt(lastWeek.slice(0, 4), 10)
  let week = parseInt(lastWeek.slice(4, 6), 10)
  const result: string[] = []
  for (let i = 0; i < count; i++) {
    week++
    if (week > isoWeeksInYear(year)) { week = 1; year++ }
    result.push(`${year}${String(week).padStart(2, '0')}`)
  }
  return result
}

// ── localStorage helpers ───────────────────────────────────────────────────

const LS_USER_KEY = 'fcst_user'
const versionsKey = (skuId: string) => `fcst_v_${skuId}`

export function loadUserName(): string {
  return localStorage.getItem(LS_USER_KEY) ?? ''
}

export function saveUserName(name: string): void {
  localStorage.setItem(LS_USER_KEY, name)
}

export function loadVersions(skuId: string): ForecastVersion[] {
  try {
    return JSON.parse(localStorage.getItem(versionsKey(skuId)) ?? '[]')
  } catch { return [] }
}

export function saveVersion(version: ForecastVersion): void {
  const updated = [version, ...loadVersions(version.skuId)]
  localStorage.setItem(versionsKey(version.skuId), JSON.stringify(updated))
}

export function deleteVersion(skuId: string, id: string): void {
  const updated = loadVersions(skuId).filter(v => v.id !== id)
  localStorage.setItem(versionsKey(skuId), JSON.stringify(updated))
}

/** Load all saved versions across every SKU, newest first. */
export function loadAllVersions(): ForecastVersion[] {
  const PREFIX = 'fcst_v_'
  const result: ForecastVersion[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key?.startsWith(PREFIX)) continue
    try { result.push(...JSON.parse(localStorage.getItem(key) ?? '[]')) } catch { /* skip */ }
  }
  return result.sort((a, b) => b.savedAt.localeCompare(a.savedAt))
}

/** Flatten all versions for one SKU into CSV text. */
export function exportVersionsCSV(skuId: string): string {
  const versions = loadVersions(skuId)
  const header = 'VersionId,SKU,SavedAt,User,Model,MAPE,WeekLabel,Proposed,Adjusted,Delta,WeekComment,OverallComment'
  const rows: string[] = [header]
  for (const v of versions) {
    for (const w of v.weeks) {
      const esc = (s: string) => `"${s.replace(/"/g, '""')}"`
      rows.push([
        v.id, v.skuId, v.savedAt, esc(v.user), esc(v.modelName),
        v.mape.toFixed(1), w.weekLabel, w.proposed, w.adjusted,
        w.adjusted - w.proposed, esc(w.comment), esc(v.overallComment),
      ].join(','))
    }
  }
  return rows.join('\n')
}

/** Flatten ALL versions across all SKUs into one CSV. */
export function exportAllVersionsCSV(): string {
  return exportVersionsCSV_from(loadAllVersions())
}

function exportVersionsCSV_from(versions: ForecastVersion[]): string {
  const header = 'VersionId,SKU,SavedAt,User,Model,MAPE,WeekLabel,Proposed,Adjusted,Delta,WeekComment,OverallComment'
  const rows: string[] = [header]
  for (const v of versions) {
    for (const w of v.weeks) {
      const esc = (s: string) => `"${s.replace(/"/g, '""')}"`
      rows.push([
        v.id, v.skuId, v.savedAt, esc(v.user), esc(v.modelName),
        v.mape.toFixed(1), w.weekLabel, w.proposed, w.adjusted,
        w.adjusted - w.proposed, esc(w.comment), esc(v.overallComment),
      ].join(','))
    }
  }
  return rows.join('\n')
}
