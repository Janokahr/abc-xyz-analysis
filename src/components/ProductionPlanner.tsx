import { useState, useMemo, useEffect } from 'react'
import ReactECharts from 'echarts-for-react'
import { useStore } from '../store/useStore'
import { loadVersions, computeFutureWeeks } from '../lib/forecastVersions'

// ── Types ─────────────────────────────────────────────────────────────────────

interface PlanRow {
  skuId: string
  abc: string
  xyz: string
  strategy: string
  forecast: number    // demand forecast for this week (from approved version or avgDemand)
  capacity: number    // max production (avgDemand × 1.5, min forecast + 1)
  plan: number        // planner-set volume
  confirmed: boolean
}

type SkuStatus = 'pending' | 'confirmed' | 'over'

// ── Helpers ───────────────────────────────────────────────────────────────────

function getStatus(row: PlanRow): SkuStatus {
  if (row.plan > row.capacity) return 'over'
  if (row.confirmed) return 'confirmed'
  return 'pending'
}

const fmt = (n: number) => Math.round(n).toLocaleString()

/** Compute the current ISO week code (YYYYWW). */
function currentISOWeek(): string {
  const d = new Date()
  const thursday = new Date(d)
  thursday.setDate(d.getDate() + (4 - (d.getDay() || 7)))
  const year = thursday.getFullYear()
  const jan4 = new Date(year, 0, 4)
  const diff = (thursday.getTime() - jan4.getTime()) / 86400000
  const week = Math.ceil((diff + (jan4.getDay() || 7) - 6) / 7)
  return `${year}${String(week).padStart(2, '0')}`
}

/** Format a YYYYWW code as "Week N — Mon D". */
function weekLabel(code: string): string {
  const year = parseInt(code.slice(0, 4))
  const week = parseInt(code.slice(4))
  const jan4 = new Date(year, 0, 4)
  const monday = new Date(jan4)
  monday.setDate(jan4.getDate() - (jan4.getDay() || 7) + 1 + (week - 1) * 7)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `Week ${week} — ${months[monday.getMonth()]} ${monday.getDate()}`
}

const PLAN_KEY = (week: string) => `prod_plan_${week}`

function loadPlanOverrides(week: string): Record<string, { plan: number; confirmed: boolean }> {
  try {
    const raw = localStorage.getItem(PLAN_KEY(week))
    if (!raw) return {}
    const arr: PlanRow[] = JSON.parse(raw)
    return Object.fromEntries(arr.map(r => [r.skuId, { plan: r.plan, confirmed: r.confirmed }]))
  } catch { return {} }
}

function savePlan(week: string, rows: PlanRow[]) {
  localStorage.setItem(PLAN_KEY(week), JSON.stringify(rows))
}

function exportCsv(rows: PlanRow[], week: string) {
  const header = 'SKU,ABC,XYZ,Strategy,Forecast,Planned,Variance,Status\n'
  const body = rows
    .map(r => `${r.skuId},${r.abc},${r.xyz},${r.strategy},${r.forecast},${r.plan},${r.plan - r.forecast},${getStatus(r)}`)
    .join('\n')
  const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `production_plan_${week}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

// ── Style helpers ─────────────────────────────────────────────────────────────

const thStyle = (align: 'left' | 'right' | 'center' = 'left'): React.CSSProperties => ({
  textAlign: align,
  padding: '8px 12px',
  fontSize: 10,
  color: 'var(--muted)',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  letterSpacing: 0.3,
})

const tdStyle = (align: 'left' | 'right' | 'center' = 'left'): React.CSSProperties => ({
  textAlign: align,
  padding: '8px 12px',
  color: 'var(--text)',
  fontSize: 12,
})

// ── Sub-components ────────────────────────────────────────────────────────────

function MetricCard({ label, value, sub, valueColor }: {
  label: string; value: string; sub?: string; valueColor?: string
}) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '12px 14px' }}>
      <p style={{ fontSize: 10, color: 'var(--muted)', margin: '0 0 4px', letterSpacing: 0.3 }}>{label}</p>
      <p style={{ fontSize: 22, fontWeight: 500, margin: '0 0 2px', color: valueColor ?? 'var(--text)' }}>{value}</p>
      {sub && <p style={{ fontSize: 10, color: 'var(--muted)', margin: 0 }}>{sub}</p>}
    </div>
  )
}

function VariancePill({ diff }: { diff: number }) {
  if (diff === 0) {
    return <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: 'var(--surface2)', color: 'var(--muted)' }}>±0</span>
  }
  const sign = diff > 0 ? '+' : ''
  const bg = diff > 0 ? 'rgba(29,158,117,0.12)' : 'rgba(216,90,48,0.12)'
  const color = diff > 0 ? '#1D9E75' : '#D85A30'
  return (
    <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: bg, color, fontWeight: 500 }}>
      {sign}{fmt(diff)}
    </span>
  )
}

function StatusBadge({ status }: { status: SkuStatus }) {
  const styles: Record<SkuStatus, { bg: string; color: string; label: string }> = {
    pending:   { bg: 'rgba(245,158,11,0.12)',  color: '#d97706', label: 'Pending' },
    confirmed: { bg: 'rgba(29,158,117,0.12)',  color: '#1D9E75', label: 'Confirmed' },
    over:      { bg: 'rgba(216,90,48,0.12)',   color: '#D85A30', label: 'Over cap.' },
  }
  const { bg, color, label } = styles[status]
  return (
    <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: bg, color, fontWeight: 500 }}>
      {label}
    </span>
  )
}

function ClassBadge({ abc, xyz }: { abc: string; xyz: string }) {
  const abcColor: Record<string, string> = { A: '#1D9E75', B: '#378ADD', C: '#94a3b8' }
  return (
    <span style={{ fontSize: 11, fontWeight: 700, fontFamily: 'monospace', color: abcColor[abc] ?? 'var(--muted)' }}>
      {abc}{xyz}
    </span>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export function ProductionPlanner() {
  const filteredSKUs = useStore(s => s.filteredSKUs)
  const wolfAgg      = useStore(s => s.wolfAgg)
  const theme        = useStore(s => s.theme)
  const isDark       = theme === 'dark'

  // Planning weeks: 4 future weeks after the last historical week (or current week)
  const planningWeeks = useMemo(() => {
    const lastWeek = wolfAgg?.allWeeks.at(-1) ?? currentISOWeek()
    return computeFutureWeeks(lastWeek, 4)
  }, [wolfAgg])

  const [selectedWeek, setSelectedWeek]   = useState(planningWeeks[0])
  const [filterABC,    setFilterABC]      = useState('')
  const [filterStatus, setFilterStatus]   = useState('')
  const [searchQuery,  setSearchQuery]    = useState('')
  const [bannerMsg,    setBannerMsg]      = useState<string | null>(null)
  const [rows,         setRows]           = useState<PlanRow[]>([])

  // Update selected week when planning weeks change (e.g. after data import)
  useEffect(() => {
    setSelectedWeek(planningWeeks[0])
  }, [planningWeeks[0]])

  // Build base rows from the store + approved forecast versions for the selected week
  const baseRows = useMemo((): PlanRow[] => {
    return filteredSKUs.map(sku => {
      const versions = loadVersions(sku.name)
      let forecast = Math.round(sku.avgDemand)
      // Use the adjusted quantity from the most recent approved version that covers this week
      for (const v of versions) {
        const we = v.weeks.find(w => w.weekLabel === selectedWeek)
        if (we) { forecast = Math.round(we.adjusted); break }
      }
      // Capacity: 150% of avg demand, always at least forecast + 1
      const capacity = Math.max(Math.round(sku.avgDemand * 1.5), forecast + 1)
      return {
        skuId:     sku.name,
        abc:       sku.abc,
        xyz:       sku.xyz,
        strategy:  sku.strategy,
        forecast,
        capacity,
        plan:      forecast,
        confirmed: false,
      }
    })
  }, [filteredSKUs, selectedWeek])

  // Merge baseRows with any previously saved plan for this week
  useEffect(() => {
    const overrides = loadPlanOverrides(selectedWeek)
    setRows(baseRows.map(r => {
      const o = overrides[r.skuId]
      return o ? { ...r, plan: o.plan, confirmed: o.confirmed } : r
    }))
  }, [baseRows])

  // ── Derived metrics ──────────────────────────────────────────────────────────

  const totalForecast  = useMemo(() => rows.reduce((s, r) => s + r.forecast, 0), [rows])
  const totalPlanned   = useMemo(() => rows.reduce((s, r) => s + r.plan, 0), [rows])
  const variance       = totalPlanned - totalForecast
  const confirmedCount = useMemo(() => rows.filter(r => r.confirmed).length, [rows])

  const visibleRows = useMemo(() => {
    const q = searchQuery.toLowerCase()
    return rows.filter(r => {
      if (filterABC && r.abc !== filterABC) return false
      if (filterStatus && getStatus(r) !== filterStatus) return false
      if (q && !r.skuId.toLowerCase().includes(q)) return false
      return true
    })
  }, [rows, filterABC, filterStatus, searchQuery])

  // ── Chart ────────────────────────────────────────────────────────────────────

  const chartOption = useMemo(() => {
    // Top 25 SKUs by forecast, descending
    const top = [...rows].sort((a, b) => b.forecast - a.forecast).slice(0, 25)
    const muted = isDark ? '#64748b' : '#94a3b8'
    const grid  = isDark ? '#1e293b' : '#f1f5f9'
    return {
      backgroundColor: 'transparent',
      grid: { left: 58, right: 10, top: 8, bottom: 48 },
      xAxis: {
        type: 'category',
        data: top.map(r => r.skuId),
        axisLabel: { fontSize: 10, color: muted, rotate: top.length > 10 ? 35 : 0, interval: 0 },
        axisLine: { lineStyle: { color: isDark ? '#334155' : '#e2e8f0' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        axisLabel: {
          formatter: (v: number) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v),
          fontSize: 10,
          color: muted,
        },
        splitLine: { lineStyle: { color: grid } },
      },
      tooltip: {
        trigger: 'axis',
        formatter: (params: { seriesName: string; value: number }[]) =>
          params.map(p => `${p.seriesName}: <b>${fmt(p.value)}</b>`).join('<br/>'),
      },
      series: [
        {
          name: 'Forecast',
          type: 'bar',
          data: top.map(r => r.forecast),
          itemStyle: { color: '#B5D4F4', borderRadius: [3, 3, 0, 0] },
          barMaxWidth: 22,
        },
        {
          name: 'Planned',
          type: 'bar',
          data: top.map(r => r.plan),
          itemStyle: { color: '#378ADD', borderRadius: [3, 3, 0, 0] },
          barMaxWidth: 22,
        },
      ],
    }
  }, [rows, isDark])

  // ── Handlers ──────────────────────────────────────────────────────────────────

  function handleVolumeChange(skuId: string, val: number) {
    setRows(prev => prev.map(r => r.skuId === skuId ? { ...r, plan: val, confirmed: false } : r))
  }

  function toggleConfirm(skuId: string) {
    setRows(prev => prev.map(r => {
      if (r.skuId !== skuId || getStatus(r) === 'over') return r
      return { ...r, confirmed: !r.confirmed }
    }))
  }

  function confirmAllPending() {
    setRows(prev => prev.map(r => getStatus(r) === 'over' ? r : { ...r, confirmed: true }))
  }

  function resetAllVolumes() {
    setRows(prev => prev.map(r => ({ ...r, plan: r.forecast, confirmed: false })))
  }

  function releasePlan() {
    savePlan(selectedWeek, rows)
    setBannerMsg(`Plan released: ${confirmedCount} of ${rows.length} SKUs confirmed for ${weekLabel(selectedWeek)}`)
    setTimeout(() => setBannerMsg(null), 5000)
  }

  // ── Render ────────────────────────────────────────────────────────────────────

  const selectStyle: React.CSSProperties = {
    fontSize: 11,
    border: '1px solid var(--border)',
    borderRadius: 6,
    padding: '4px 8px',
    background: 'var(--surface)',
    color: 'var(--text)',
    cursor: 'pointer',
    fontFamily: 'inherit',
  }

  return (
    <div style={{ fontFamily: 'inherit' }}>

      {/* ── Success banner ── */}
      {bannerMsg && (
        <div style={{
          marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8,
          background: 'rgba(29,158,117,0.08)', border: '1px solid rgba(29,158,117,0.3)',
          borderRadius: 8, padding: '8px 14px', fontSize: 13, color: 'var(--text)',
        }}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="7" fill="#1D9E75" />
            <path d="M4.5 8l2.5 2.5L11.5 5.5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {bannerMsg}
        </div>
      )}

      {/* ── Top bar ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
        <h2 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)', margin: 0 }}>Production Planner</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--muted)' }}>
          <span>Planning week</span>
          <select value={selectedWeek} onChange={e => setSelectedWeek(e.target.value)} style={{ ...selectStyle, fontSize: 12 }}>
            {planningWeeks.map(w => <option key={w} value={w}>{weekLabel(w)}</option>)}
          </select>
        </div>
      </div>

      {/* ── Metric cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 16 }}>
        <MetricCard label="FORECAST TOTAL"  value={fmt(totalForecast)} sub="units planned" />
        <MetricCard label="PLANNED TOTAL"   value={fmt(totalPlanned)}  sub="adjusted volume" />
        <MetricCard
          label="VARIANCE"
          value={(variance >= 0 ? '+' : '') + fmt(variance)}
          sub="vs forecast"
          valueColor={variance > 0 ? '#1D9E75' : variance < 0 ? '#D85A30' : undefined}
        />
        <MetricCard label="CONFIRMED SKUs"  value={`${confirmedCount} / ${rows.length}`} sub="ready to release" />
      </div>

      {/* ── Bar chart ── */}
      {rows.length > 0 && (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
          <div style={{ display: 'flex', gap: 16, marginBottom: 8, fontSize: 11, color: 'var(--muted)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 10, height: 10, borderRadius: 2, background: '#B5D4F4', display: 'inline-block' }} />
              Forecast
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 10, height: 10, borderRadius: 2, background: '#378ADD', display: 'inline-block' }} />
              Planned
            </span>
            {rows.length > 25 && (
              <span style={{ marginLeft: 'auto', fontStyle: 'italic' }}>Top 25 by forecast shown</span>
            )}
          </div>
          <ReactECharts option={chartOption} style={{ height: 200 }} notMerge />
        </div>
      )}

      {/* ── Filters ── */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <select value={filterABC} onChange={e => setFilterABC(e.target.value)} style={selectStyle}>
          <option value="">All classes</option>
          <option value="A">A class</option>
          <option value="B">B class</option>
          <option value="C">C class</option>
        </select>
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={selectStyle}>
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="over">Over capacity</option>
        </select>
        <input
          type="text"
          placeholder="Search SKU…"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          style={{ ...selectStyle, width: 140, outline: 'none' }}
        />
        <button
          onClick={resetAllVolumes}
          style={{ fontSize: 11, border: 'none', background: 'none', color: 'var(--muted)', cursor: 'pointer', padding: '4px', fontFamily: 'inherit' }}
        >
          Reset all volumes
        </button>
      </div>

      {/* ── SKU table ── */}
      <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', marginBottom: 14 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
              <th style={thStyle('left')}>SKU</th>
              <th style={thStyle('center')}>CLASS</th>
              <th style={thStyle('center')}>STRATEGY</th>
              <th style={thStyle('right')}>FORECAST</th>
              <th style={thStyle('right')}>CAPACITY</th>
              <th style={{ ...thStyle('left'), minWidth: 200 }}>VOLUME (units)</th>
              <th style={thStyle('right')}>VARIANCE</th>
              <th style={thStyle('center')}>STATUS</th>
              <th style={thStyle('center')}></th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, i) => {
              const status = getStatus(row)
              const diff   = row.plan - row.forecast
              const minVol = Math.max(0, Math.round(row.forecast * 0.5))
              const maxVol = row.capacity
              const step   = Math.max(1, Math.round(row.forecast * 0.01))

              return (
                <tr
                  key={row.skuId}
                  style={{
                    borderBottom: i < visibleRows.length - 1 ? '1px solid var(--border)' : 'none',
                    background: 'var(--bg)',
                    transition: 'background 0.1s',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg)')}
                >
                  <td style={tdStyle()}>
                    <span style={{ fontFamily: 'monospace', fontSize: 11 }}>{row.skuId}</span>
                  </td>
                  <td style={tdStyle('center')}>
                    <ClassBadge abc={row.abc} xyz={row.xyz} />
                  </td>
                  <td style={{ ...tdStyle('center'), color: 'var(--muted)', fontSize: 11 }}>
                    {row.strategy}
                  </td>
                  <td style={{ ...tdStyle('right'), color: 'var(--muted)' }}>{fmt(row.forecast)}</td>
                  <td style={{ ...tdStyle('right'), color: 'var(--muted)' }}>{fmt(row.capacity)}</td>
                  <td style={{ ...tdStyle(), minWidth: 200 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="range"
                        min={minVol}
                        max={maxVol}
                        step={step}
                        value={Math.min(row.plan, maxVol)}
                        onChange={e => handleVolumeChange(row.skuId, parseInt(e.target.value, 10))}
                        style={{ flex: 1, accentColor: 'var(--accent)' }}
                      />
                      <span style={{ fontSize: 12, fontWeight: 500, minWidth: 60, textAlign: 'right', color: 'var(--text)' }}>
                        {fmt(row.plan)}
                      </span>
                    </div>
                  </td>
                  <td style={tdStyle('right')}>
                    <VariancePill diff={diff} />
                  </td>
                  <td style={tdStyle('center')}>
                    <StatusBadge status={status} />
                  </td>
                  <td style={tdStyle('center')}>
                    <button
                      onClick={() => toggleConfirm(row.skuId)}
                      disabled={status === 'over'}
                      style={{
                        fontSize: 11, border: '1px solid var(--border)', borderRadius: 6,
                        padding: '3px 10px', background: 'var(--surface)', color: 'var(--text)',
                        cursor: status === 'over' ? 'not-allowed' : 'pointer',
                        opacity: status === 'over' ? 0.4 : 1,
                        fontFamily: 'inherit',
                      }}
                    >
                      {row.confirmed && status !== 'over' ? 'Unconfirm' : 'Confirm'}
                    </button>
                  </td>
                </tr>
              )
            })}
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={9} style={{ padding: '32px 0', textAlign: 'center', color: 'var(--muted)', fontSize: 12 }}>
                  No SKUs match the current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ── Action bar ── */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
        <button
          onClick={() => exportCsv(rows, selectedWeek)}
          style={{ fontSize: 12, border: '1px solid var(--border)', borderRadius: 7, padding: '6px 14px', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', fontFamily: 'inherit' }}
        >
          Export plan
        </button>
        <button
          onClick={confirmAllPending}
          style={{ fontSize: 12, border: '1px solid var(--border)', borderRadius: 7, padding: '6px 14px', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', fontFamily: 'inherit' }}
        >
          Confirm all pending
        </button>
        <button
          onClick={releasePlan}
          style={{ fontSize: 12, border: 'none', borderRadius: 7, padding: '6px 14px', background: 'var(--accent)', color: '#fff', cursor: 'pointer', fontWeight: 500, fontFamily: 'inherit' }}
        >
          Release plan ↗
        </button>
      </div>

    </div>
  )
}
