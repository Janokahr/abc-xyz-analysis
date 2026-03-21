import { useMemo } from 'react'
import { useStore } from '../store/useStore'
import { loadAllVersions } from '../lib/forecastVersions'

// ISO week number of a date
function isoWeek(d: Date): number {
  const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  tmp.setUTCDate(tmp.getUTCDate() + 4 - (tmp.getUTCDay() || 7))
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1))
  return Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

function currentYYYYWW(): string {
  const d = new Date()
  const y = d.getFullYear()
  const w = String(isoWeek(d)).padStart(2, '0')
  return `${y}${w}`
}

function weekDiff(yyyyww: string): number {
  const cur = currentYYYYWW()
  const [cy, cw] = [parseInt(cur.slice(0, 4)), parseInt(cur.slice(4))]
  const [vy, vw] = [parseInt(yyyyww.slice(0, 4)), parseInt(yyyyww.slice(4))]
  return (cy - vy) * 52 + (cw - vw)
}

interface Alert {
  id: string
  severity: 'high' | 'medium' | 'low'
  category: string
  skuName: string
  abcxyz?: string
  message: string
  action: string
}

const SEV_COLOR = { high: '#ef4444', medium: '#f59e0b', low: '#06b6d4' }
const SEV_BG    = { high: '#ef444415', medium: '#f59e0b15', low: '#06b6d415' }

export function AlertDashboard() {
  const classified = useStore(s => s.classified)
  const wolfAgg = useStore(s => s.wolfAgg)
  const setSelectedSKU = useStore(s => s.setSelectedSKU)
  const setActiveTab = useStore(s => s.setActiveTab)

  const alerts = useMemo<Alert[]>(() => {
    const out: Alert[] = []

    // ── 1. Cap breaches ────────────────────────────────────────────────────
    for (const sku of classified) {
      if (sku.stockCapBreached) {
        out.push({
          id: `cap-${sku.name}`,
          severity: 'high',
          category: 'Cap Breach',
          skuName: sku.name,
          abcxyz: sku.abcxyz,
          message: `MTS stock cap exceeded — switched to MTO. Recommended ${sku.recommendedStockWeeks} wk vs max ${sku.recommendedStockWeeks} wk.`,
          action: 'Review stock policy or raise max stock weeks',
        })
      }
    }

    // ── 2. Discontinue candidates ──────────────────────────────────────────
    for (const sku of classified) {
      if (sku.abcxyz === 'CZ' && !sku.isSeasonal) {
        out.push({
          id: `cz-${sku.name}`,
          severity: 'medium',
          category: 'Discontinue Candidate',
          skuName: sku.name,
          abcxyz: sku.abcxyz,
          message: `Low value (C) + erratic demand (Z). Revenue: ${sku.revenue.toLocaleString()}, CoV: ${sku.cov}%.`,
          action: 'Review with sales team for phase-out',
        })
      }
    }

    // ── 3. Seasonal Z SKUs (mis-classified) ───────────────────────────────
    if (wolfAgg) {
      for (const sku of classified) {
        if (sku.xyz === 'Z' && sku.isSeasonal) {
          out.push({
            id: `seasonal-${sku.name}`,
            severity: 'medium',
            category: 'Seasonal Pattern',
            skuName: sku.name,
            abcxyz: sku.abcxyz,
            message: `Classified Z (CoV ${sku.cov}%) but seasonal pattern detected (index ${sku.seasonalityIndex}×). MTO may be incorrect.`,
            action: 'Consider seasonal replenishment strategy',
          })
        }
      }
    }

    // ── 4. Stale forecasts ────────────────────────────────────────────────
    if (wolfAgg) {
      const allVersions = loadAllVersions()
      const latestBySku = new Map<string, string>() // skuId → weekLabel of latest version
      for (const v of allVersions) {
        if (!latestBySku.has(v.skuId)) {
          // versions are sorted newest first, so first entry is latest
          const firstWeek = v.weeks[0]?.weekLabel ?? ''
          latestBySku.set(v.skuId, firstWeek)
        }
      }
      for (const sku of classified) {
        if (sku.strategy === 'MTS' || sku.strategy === 'Hybrid') {
          const latest = latestBySku.get(sku.name)
          if (!latest) {
            out.push({
              id: `stale-none-${sku.name}`,
              severity: 'low',
              category: 'No Forecast',
              skuName: sku.name,
              abcxyz: sku.abcxyz,
              message: `${sku.strategy} SKU has no approved forecast version.`,
              action: 'Create a forecast in the Demand Plan tab',
            })
          } else {
            const weeksAgo = weekDiff(latest)
            if (weeksAgo > 4) {
              out.push({
                id: `stale-${sku.name}`,
                severity: 'low',
                category: 'Stale Forecast',
                skuName: sku.name,
                abcxyz: sku.abcxyz,
                message: `Latest forecast covers week ${latest}, which is ${weeksAgo} weeks ago.`,
                action: 'Update forecast in Demand Plan tab',
              })
            }
          }
        }
      }
    }

    return out
  }, [classified, wolfAgg])

  const categories = Array.from(new Set(alerts.map(a => a.category)))
  const countBySev = (s: Alert['severity']) => alerts.filter(a => a.severity === s).length

  if (alerts.length === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 300, gap: 12 }}>
        <div style={{ fontSize: 32 }}>✅</div>
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>No alerts</div>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>All SKUs look healthy. Import Wolf data for stale forecast checks.</div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Summary strip */}
      <div style={{ display: 'flex', gap: 10 }}>
        {(['high', 'medium', 'low'] as const).map(s => {
          const n = countBySev(s)
          if (n === 0) return null
          return (
            <div key={s} style={{ padding: '8px 16px', borderRadius: 8, background: SEV_BG[s], border: `1px solid ${SEV_COLOR[s]}44`, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 18, fontWeight: 900, color: SEV_COLOR[s] }}>{n}</span>
              <span style={{ fontSize: 11, color: SEV_COLOR[s], fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>{s}</span>
            </div>
          )
        })}
        <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--muted)', alignSelf: 'center' }}>
          {alerts.length} total alerts across {classified.length} SKUs
          {!wolfAgg && <span style={{ marginLeft: 8, color: '#f59e0b' }}>· Import Wolf data for forecast alerts</span>}
        </div>
      </div>

      {/* Alerts by category */}
      {categories.map(cat => {
        const catAlerts = alerts.filter(a => a.category === cat)
        return (
          <div key={cat}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
              {cat} <span style={{ fontWeight: 400 }}>({catAlerts.length})</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {catAlerts.map(alert => {
                const c = SEV_COLOR[alert.severity]
                const sku = classified.find(s => s.name === alert.skuName)
                return (
                  <div key={alert.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderRadius: 8, background: SEV_BG[alert.severity], border: `1px solid ${c}33` }}>
                    {/* Severity dot */}
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: c, flexShrink: 0, marginTop: 4 }} />

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--text)' }}>{alert.skuName}</span>
                        {alert.abcxyz && (
                          <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 3, background: 'var(--surface2)', color: 'var(--muted)', fontWeight: 700 }}>
                            {alert.abcxyz}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text)', marginBottom: 4, lineHeight: 1.5 }}>{alert.message}</div>
                      <div style={{ fontSize: 11, color: 'var(--muted)', fontStyle: 'italic' }}>→ {alert.action}</div>
                    </div>

                    {/* Action buttons */}
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      {sku && (
                        <button
                          onClick={() => setSelectedSKU(sku)}
                          style={{ padding: '4px 10px', borderRadius: 5, border: `1px solid ${c}44`, background: 'transparent', color: c, fontSize: 10, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>
                          Detail
                        </button>
                      )}
                      {(alert.category === 'Stale Forecast' || alert.category === 'No Forecast') && (
                        <button
                          onClick={() => { if (sku) setSelectedSKU(sku); setActiveTab('demand') }}
                          style={{ padding: '4px 10px', borderRadius: 5, border: `1px solid ${c}44`, background: 'transparent', color: c, fontSize: 10, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>
                          Forecast
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
