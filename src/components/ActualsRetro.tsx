import { useMemo, useState } from 'react'
import { useStore } from '../store/useStore'
import { loadAllVersions } from '../lib/forecastVersions'

function fmtPct(n: number) { return n >= 999 ? 'N/A' : `${n.toFixed(1)}%` }
function fmtNum(n: number) { return Math.round(n).toLocaleString() }

interface RetroRow {
  skuId: string
  versionId: string
  savedAt: string
  user: string
  weekLabel: string
  forecast: number   // adjusted value
  actual: number
  error: number      // actual - forecast
  errorPct: number   // abs(error)/forecast * 100
}

export function ActualsRetro() {
  const wolfAgg = useStore(s => s.wolfAgg)
  const [search, setSearch] = useState('')
  const [sortCol, setSortCol] = useState<'skuId' | 'weekLabel' | 'errorPct'>('errorPct')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  const rows = useMemo<RetroRow[]>(() => {
    if (!wolfAgg) return []
    const allVersions = loadAllVersions()
    const out: RetroRow[] = []
    for (const v of allVersions) {
      const skuWeeks = wolfAgg.skuWeeks[v.skuId]
      if (!skuWeeks) continue
      for (const w of v.weeks) {
        const actual_d = skuWeeks[w.weekLabel]
        if (!actual_d) continue
        const actual = actual_d.salQty > 0 ? actual_d.salQty : actual_d.ordQty
        const error = actual - w.adjusted
        const errorPct = w.adjusted > 0 ? Math.abs(error) / w.adjusted * 100 : 999
        out.push({
          skuId: v.skuId,
          versionId: v.id,
          savedAt: v.savedAt,
          user: v.user,
          weekLabel: w.weekLabel,
          forecast: w.adjusted,
          actual,
          error,
          errorPct: Math.round(errorPct * 10) / 10,
        })
      }
    }
    return out
  }, [wolfAgg])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    const base = q ? rows.filter(r => r.skuId.toLowerCase().includes(q)) : rows
    return [...base].sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1
      if (sortCol === 'skuId') return dir * a.skuId.localeCompare(b.skuId)
      if (sortCol === 'weekLabel') return dir * a.weekLabel.localeCompare(b.weekLabel)
      return dir * (a.errorPct - b.errorPct)
    })
  }, [rows, search, sortCol, sortDir])

  // Summary stats
  const validRows = rows.filter(r => r.errorPct < 999)
  const overallMAPE = validRows.length > 0
    ? validRows.reduce((s, r) => s + r.errorPct, 0) / validRows.length
    : null
  const biasPct = validRows.length > 0
    ? validRows.reduce((s, r) => s + r.error, 0) / validRows.reduce((s, r) => s + r.forecast, 0) * 100
    : null
  const skuCount = new Set(rows.map(r => r.skuId)).size

  function toggleSort(col: typeof sortCol) {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortCol(col); setSortDir('desc') }
  }

  const thStyle = (col: typeof sortCol): React.CSSProperties => ({
    padding: '8px 12px', textAlign: 'left', fontSize: 10, color: 'var(--muted)', fontWeight: 700,
    textTransform: 'uppercase', letterSpacing: 0.5, borderBottom: '1px solid var(--border)',
    cursor: 'pointer', whiteSpace: 'nowrap', userSelect: 'none',
    background: sortCol === col ? 'var(--surface2)' : 'var(--surface)',
  })

  if (!wolfAgg) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 300, gap: 12 }}>
        <div style={{ fontSize: 32 }}>📊</div>
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>No Wolf data loaded</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'center', lineHeight: 1.6 }}>
          Import a Wolf Group CSV to compare approved forecasts against actual sales.<br />
          Forecast versions are matched by SKU and ISO week number.
        </div>
      </div>
    )
  }

  if (rows.length === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 300, gap: 12 }}>
        <div style={{ fontSize: 32 }}>📋</div>
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>No matching data</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'center', lineHeight: 1.6 }}>
          Save forecast versions in the Demand Plan tab, then import a newer dataset<br />
          that covers the forecasted weeks to see Actuals vs Forecast.
        </div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Summary KPIs */}
      <div style={{ display: 'flex', gap: 12 }}>
        {[
          { label: 'Matched weeks', value: rows.length, color: 'var(--text)' },
          { label: 'SKUs covered', value: skuCount, color: 'var(--text)' },
          { label: 'Overall MAPE', value: overallMAPE != null ? fmtPct(overallMAPE) : '—', color: overallMAPE != null && overallMAPE > 20 ? '#ef4444' : '#22c55e' },
          { label: 'Forecast Bias', value: biasPct != null ? `${biasPct > 0 ? '+' : ''}${biasPct.toFixed(1)}%` : '—', color: biasPct != null && Math.abs(biasPct) > 10 ? '#f59e0b' : 'var(--text)' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '12px 16px', minWidth: 120 }}>
            <div style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>{label}</div>
            <div style={{ fontSize: 18, fontWeight: 700, color }}>{value}</div>
          </div>
        ))}
        <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--muted)', alignSelf: 'center', lineHeight: 1.6 }}>
          MAPE = mean absolute % error<br />
          Bias &gt; 0 = over-forecast, &lt; 0 = under-forecast
        </div>
      </div>

      {/* Search */}
      <input
        value={search} onChange={e => setSearch(e.target.value)}
        placeholder="Filter by SKU…"
        style={{ padding: '7px 12px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 12, fontFamily: 'inherit', width: 220 }}
      />

      {/* Table */}
      <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr>
              <th style={thStyle('skuId')} onClick={() => toggleSort('skuId')}>
                SKU {sortCol === 'skuId' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </th>
              <th style={thStyle('weekLabel')} onClick={() => toggleSort('weekLabel')}>
                Week {sortCol === 'weekLabel' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </th>
              <th style={{ ...thStyle('errorPct'), textAlign: 'right' }}>Forecast</th>
              <th style={{ ...thStyle('errorPct'), textAlign: 'right' }}>Actual</th>
              <th style={{ ...thStyle('errorPct'), textAlign: 'right' }}>Error</th>
              <th style={thStyle('errorPct')} onClick={() => toggleSort('errorPct')}>
                Error % {sortCol === 'errorPct' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </th>
              <th style={{ ...thStyle('skuId'), cursor: 'default' }}>Saved by</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, 200).map((r, i) => {
              const errColor = r.errorPct > 30 ? '#ef4444' : r.errorPct > 15 ? '#f59e0b' : '#22c55e'
              return (
                <tr key={`${r.versionId}-${r.weekLabel}`}
                  style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                  <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', fontWeight: 600, color: 'var(--text)' }}>{r.skuId}</td>
                  <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>{r.weekLabel}</td>
                  <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', color: 'var(--muted)', textAlign: 'right' }}>{fmtNum(r.forecast)}</td>
                  <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', fontWeight: 700, color: 'var(--text)', textAlign: 'right' }}>{fmtNum(r.actual)}</td>
                  <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', textAlign: 'right', color: r.error > 0 ? '#22c55e' : '#ef4444', fontWeight: 600 }}>
                    {r.error > 0 ? '+' : ''}{fmtNum(r.error)}
                  </td>
                  <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 50, height: 5, background: 'var(--border)', borderRadius: 2, flexShrink: 0 }}>
                        <div style={{ width: `${Math.min(100, r.errorPct)}%`, height: '100%', background: errColor, borderRadius: 2 }} />
                      </div>
                      <span style={{ color: errColor, fontWeight: 700, fontSize: 11 }}>{fmtPct(r.errorPct)}</span>
                    </div>
                  </td>
                  <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', color: 'var(--muted)', fontSize: 11 }}>{r.user || '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {filtered.length > 200 && (
          <div style={{ padding: '8px 12px', fontSize: 11, color: 'var(--muted)', borderTop: '1px solid var(--border)' }}>
            Showing first 200 of {filtered.length} rows
          </div>
        )}
      </div>
    </div>
  )
}
