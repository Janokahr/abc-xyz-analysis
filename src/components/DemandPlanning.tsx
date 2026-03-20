import { useMemo, useState } from 'react'
import ReactECharts from 'echarts-for-react'
import { useStore } from '../store/useStore'
import { bestFit, buildSeries, trendDirection, type BestFitResult } from '../lib/forecast'
import { computeFutureWeeks, loadAllVersions } from '../lib/forecastVersions'
import { ForecastEditor } from './ForecastEditor'
import { ApprovedVersions } from './ApprovedVersions'
import { ProductionPlanner } from './ProductionPlanner'
import type { ClassifiedSKU } from '../lib/types'

const HORIZONS = [
  { label: '4 wk', weeks: 4 },
  { label: '8 wk', weeks: 8 },
  { label: '13 wk', weeks: 13 },
  { label: '26 wk', weeks: 26 },
]

// ── SKU row result (pre-computed) ──────────────────────────────────────────
interface SkuForecast {
  sku: ClassifiedSKU
  result: BestFitResult
  trend: '↑' | '↓' | '→'
  next4avg: number
  next13avg: number
}

// ── Utility ───────────────────────────────────────────────────────────────
function fmt(n: number) { return Math.round(n).toLocaleString() }
function fmtMape(n: number) { return n >= 999 ? 'N/A' : `${n.toFixed(1)}%` }

const TREND_COLORS: Record<string, string> = { '↑': '#22c55e', '↓': '#ef4444', '→': '#94a3b8' }
const ABC_COLORS: Record<string, string> = { A: '#f59e0b', B: '#6366f1', C: '#64748b' }
const XYZ_COLORS: Record<string, string> = { X: '#22c55e', Y: '#f59e0b', Z: '#ef4444' }

function Badge({ val, colors }: { val: string; colors: Record<string, string> }) {
  const c = colors[val] ?? '#64748b'
  return (
    <span style={{ padding: '2px 7px', borderRadius: 4, fontSize: 10, fontWeight: 700, background: c + '22', color: c }}>
      {val}
    </span>
  )
}

// ── Mini sparkline (SVG) ──────────────────────────────────────────────────
function Sparkline({ series, forecast }: { series: number[]; forecast: number[] }) {
  const all = [...series, ...forecast]
  const max = Math.max(...all, 1)
  const W = 90, H = 28, hPad = 4

  const px = (i: number, len: number) => (i / Math.max(len - 1, 1)) * W
  const py = (v: number) => H - hPad - (v / max) * (H - hPad * 2) + hPad

  const histPts = series.map((v, i) => `${px(i, series.length + forecast.length)},${py(v)}`).join(' ')
  const fcstOffset = series.length
  const fcstPts = forecast.map((v, i) =>
    `${px(fcstOffset + i, series.length + forecast.length)},${py(v)}`
  ).join(' ')

  return (
    <svg width={W} height={H} style={{ overflow: 'visible' }}>
      <polyline points={histPts} fill="none" stroke="#6366f1" strokeWidth={1.5} />
      {forecast.length > 0 && (
        <polyline points={`${px(series.length - 1, series.length + forecast.length)},${py(series[series.length - 1] ?? 0)} ${fcstPts}`}
          fill="none" stroke="#22c55e" strokeWidth={1.5} strokeDasharray="3 2" />
      )}
    </svg>
  )
}

// ── Detail chart (ECharts) ────────────────────────────────────────────────
function DetailChart({ sf, weeks }: { sf: SkuForecast; weeks: string[] }) {
  const { result } = sf
  const { series, best, holdoutSize } = result
  const histLen = series.length
  const fcstLen = best.forecast.length

  // Build x-axis labels: past week codes + "Fcst+N"
  const xLabels = [
    ...weeks.slice(-histLen),
    ...Array.from({ length: fcstLen }, (_, i) => `F+${i + 1}`),
  ]

  // Confidence interval (±1 residual std dev from holdout)
  const residuals = best.fitted.slice(-holdoutSize)
    .map((f, i) => series[series.length - holdoutSize + i] - f)
  const resSd = residuals.length > 1
    ? Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / residuals.length)
    : 0

  const lower = best.forecast.map(v => Math.max(0, v - resSd))
  const upper = best.forecast.map(v => v + resSd)

  const option = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
    legend: { bottom: 0, textStyle: { color: '#94a3b8', fontSize: 10 } },
    grid: { top: 16, right: 16, bottom: 60, left: 56 },
    xAxis: {
      type: 'category', data: xLabels,
      axisLabel: { color: '#64748b', fontSize: 9, rotate: 45 },
      axisLine: { lineStyle: { color: '#334155' } },
      splitLine: { show: false },
    },
    yAxis: {
      name: 'Units/wk', nameTextStyle: { color: '#64748b', fontSize: 10 },
      axisLabel: { color: '#64748b', fontSize: 10 },
      splitLine: { lineStyle: { color: '#1e293b' } },
    },
    series: [
      {
        name: 'Historical',
        type: 'bar',
        data: [...series.map(v => ({ value: v, itemStyle: { color: '#334155' } })), ...Array(fcstLen).fill(null)],
        barMaxWidth: 12,
        z: 1,
      },
      {
        name: 'Fitted',
        type: 'line',
        data: [...best.fitted, ...Array(fcstLen).fill(null)],
        lineStyle: { color: '#6366f1', width: 1.5, type: 'dashed' },
        symbol: 'none', z: 2,
      },
      {
        name: best.name,
        type: 'line',
        data: [...Array(histLen).fill(null), ...best.forecast],
        lineStyle: { color: '#22c55e', width: 2 },
        itemStyle: { color: '#22c55e' },
        symbol: 'circle', symbolSize: 4, z: 3,
      },
      // Confidence band (upper)
      {
        name: '±1σ upper',
        type: 'line',
        data: [...Array(histLen).fill(null), ...upper],
        lineStyle: { color: '#22c55e', width: 0 },
        areaStyle: { color: '#22c55e', opacity: 0.08 },
        symbol: 'none', stack: 'ci_upper', legendHoverLink: false,
        tooltip: { show: false },
      },
      // CI lower (subtract from upper to form band via stack trick)
      {
        name: '±1σ lower',
        type: 'line',
        data: [...Array(histLen).fill(null), ...lower],
        lineStyle: { color: '#22c55e', width: 0 },
        areaStyle: { color: 'transparent' },
        symbol: 'none', stack: 'ci_lower', legendHoverLink: false,
        tooltip: { show: false },
      },
      // Holdout marker
      ...(holdoutSize > 0 ? [{
        name: 'Holdout',
        type: 'line',
        markArea: {
          silent: true,
          itemStyle: { color: 'rgba(245,158,11,0.06)' },
          data: [[
            { xAxis: xLabels[histLen - holdoutSize] },
            { xAxis: xLabels[histLen - 1] },
          ]],
        },
        data: [], symbol: 'none',
      }] : []),
    ],
  }

  return <ReactECharts option={option} style={{ height: 280 }} />
}

// ── Model comparison table ────────────────────────────────────────────────
function ModelTable({ models, bestName }: { models: BestFitResult['allModels']; bestName: string }) {
  return (
    <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 6 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
        <thead>
          <tr style={{ background: 'var(--surface2)' }}>
            {['Model', 'MAPE', 'MAE', 'RMSE', '4wk avg', '13wk avg'].map(h => (
              <th key={h} style={{ padding: '6px 10px', textAlign: 'left', color: 'var(--muted)', fontWeight: 700, fontSize: 10, borderBottom: '1px solid var(--border)' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...models].sort((a, b) => a.mape - b.mape).map(m => {
            const isBest = m.name === bestName
            const fc4 = m.forecast.slice(0, 4).reduce((s, v) => s + v, 0) / 4
            const fc13 = m.forecast.slice(0, 13).reduce((s, v) => s + v, 0) / Math.min(13, m.forecast.length)
            return (
              <tr key={m.name} style={{ background: isBest ? 'rgba(99,102,241,0.08)' : 'transparent' }}>
                <td style={{ padding: '5px 10px', borderBottom: '1px solid var(--border)', fontWeight: isBest ? 700 : 400, color: isBest ? 'var(--accent)' : 'var(--text)' }}>
                  {isBest ? '★ ' : ''}{m.name}
                </td>
                <td style={{ padding: '5px 10px', borderBottom: '1px solid var(--border)', color: m.mape < 20 ? '#22c55e' : m.mape < 50 ? '#f59e0b' : '#ef4444' }}>{fmtMape(m.mape)}</td>
                <td style={{ padding: '5px 10px', borderBottom: '1px solid var(--border)', color: 'var(--text)' }}>{fmt(m.mae)}</td>
                <td style={{ padding: '5px 10px', borderBottom: '1px solid var(--border)', color: 'var(--text)' }}>{fmt(m.rmse)}</td>
                <td style={{ padding: '5px 10px', borderBottom: '1px solid var(--border)', color: 'var(--text)' }}>{fmt(fc4)}</td>
                <td style={{ padding: '5px 10px', borderBottom: '1px solid var(--border)', color: 'var(--text)' }}>{fmt(fc13)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}



// ── Main DemandPlanning component ─────────────────────────────────────────
export function DemandPlanning() {
  const wolfAgg = useStore(s => s.wolfAgg)
  const periodWeeks = useStore(s => s.periodWeeks)
  const filteredSKUs = useStore(s => s.filteredSKUs)

  const [activeView, setActiveView] = useState<'forecast' | 'approved' | 'production'>('forecast')
  const [approvedCount, setApprovedCount] = useState(() => loadAllVersions().length)

  const [horizon, setHorizon] = useState(13)
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [sortCol, setSortCol] = useState<'mape' | 'revenue' | 'next4' | 'trend'>('revenue')
  const [sortAsc, setSortAsc] = useState(false)
  const [search, setSearch] = useState('')

  // Build sorted ascending weeks list (used for charting)
  const ascWeeks = useMemo(() => {
    if (!wolfAgg) return []
    const keep = periodWeeks > 0 ? wolfAgg.allWeeks.slice(0, periodWeeks) : wolfAgg.allWeeks
    return [...keep].reverse()
  }, [wolfAgg, periodWeeks])

  // Compute best-fit for every filtered SKU
  const forecasts = useMemo<SkuForecast[]>(() => {
    if (!wolfAgg || ascWeeks.length === 0) return []
    return filteredSKUs.map(sku => {
      const series = buildSeries(wolfAgg.skuWeeks[sku.name], ascWeeks)
      const result = bestFit(series, horizon)
      const trend = trendDirection(series)
      const fc = result.best.forecast
      const next4avg = fc.slice(0, 4).reduce((s, v) => s + v, 0) / 4
      const next13avg = fc.slice(0, Math.min(13, fc.length)).reduce((s, v) => s + v, 0) / Math.min(13, fc.length)
      return { sku, result, trend, next4avg, next13avg }
    })
  }, [wolfAgg, ascWeeks, filteredSKUs, horizon])

  // Sort
  const sorted = useMemo(() => {
    const q = search.toLowerCase()
    const base = search ? forecasts.filter(f => f.sku.name.toLowerCase().includes(q)) : forecasts
    return [...base].sort((a, b) => {
      let diff = 0
      if (sortCol === 'mape')    diff = a.result.best.mape - b.result.best.mape
      if (sortCol === 'revenue') diff = b.sku.revenue - a.sku.revenue
      if (sortCol === 'next4')   diff = b.next4avg - a.next4avg
      if (sortCol === 'trend')   diff = a.trend.localeCompare(b.trend)
      return sortAsc ? -diff : diff
    })
  }, [forecasts, sortCol, sortAsc, search])

  const selectedFc = sorted.find(f => f.sku.name === selectedName) ?? sorted[0] ?? null

  // Extend ascWeeks by horizon for label generation (chart x-axis)
  const extWeeks = useMemo(() => [
    ...ascWeeks,
    ...Array.from({ length: horizon }, (_, i) => `F+${i + 1}`),
  ], [ascWeeks, horizon])

  // Actual YYYYWW codes for forecast weeks (used by ForecastEditor for version storage)
  const forecastWeekLabels = useMemo(() => {
    const last = ascWeeks[ascWeeks.length - 1]
    if (!last || !/^\d{6}$/.test(last)) return []
    return computeFutureWeeks(last, horizon)
  }, [ascWeeks, horizon])

  // Summary stats
  const avgMape = useMemo(() => {
    const valid = forecasts.filter(f => f.result.best.mape < 999)
    if (!valid.length) return null
    return valid.reduce((s, f) => s + f.result.best.mape, 0) / valid.length
  }, [forecasts])

  function toggleSort(col: typeof sortCol) {
    if (sortCol === col) setSortAsc(a => !a)
    else { setSortCol(col); setSortAsc(true) }
  }

  // ── View toggle (shared header for all three views) ──────────────────
  const viewToggle = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '2px', background: 'var(--surface2)', borderRadius: 7, border: '1px solid var(--border)', alignSelf: 'flex-start', marginBottom: 12 }}>
      {([
        { id: 'forecast',   label: '📈 Forecast' },
        { id: 'approved',   label: `✓ Approved${approvedCount > 0 ? ` (${approvedCount})` : ''}` },
        { id: 'production', label: '🏭 Production' },
      ] as const).map(v => (
        <button key={v.id} onClick={() => {
          setActiveView(v.id)
          if (v.id === 'approved') setApprovedCount(loadAllVersions().length)
        }}
          style={{ padding: '5px 14px', borderRadius: 5, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: activeView === v.id ? 700 : 400, background: activeView === v.id ? 'var(--accent-muted)' : 'transparent', color: activeView === v.id ? 'var(--accent)' : 'var(--muted)' }}>
          {v.label}
        </button>
      ))}
    </div>
  )

  // ── Approved view (works even without wolfAgg) ─────────────────────────
  if (activeView === 'approved') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        {viewToggle}
        <ApprovedVersions />
      </div>
    )
  }

  // ── Production view (uses filteredSKUs + approved versions) ────────────
  if (activeView === 'production') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        {viewToggle}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          <ProductionPlanner />
        </div>
      </div>
    )
  }

  // ── No Wolf data ──────────────────────────────────────────────────────
  if (!wolfAgg) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        {viewToggle}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 12, color: 'var(--muted)' }}>
          <div style={{ fontSize: 32 }}>📈</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>Import Wolf Group CSV to enable Demand Planning</div>
          <div style={{ fontSize: 12 }}>Weekly demand history is required to fit forecasting models.</div>
        </div>
      </div>
    )
  }

  const thStyle = (col: typeof sortCol): React.CSSProperties => ({
    padding: '9px 12px', textAlign: 'left', fontSize: 10, color: sortCol === col ? 'var(--accent)' : 'var(--muted)',
    fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5,
    cursor: 'pointer', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap',
    userSelect: 'none',
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
    {viewToggle}
    <div style={{ display: 'flex', gap: 16, flex: 1, minHeight: 0 }}>

      {/* ── Left: table ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>

        {/* Controls */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search SKU…"
            style={{ padding: '6px 11px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 12, fontFamily: 'inherit', width: 160 }} />
          <span style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase' }}>Horizon</span>
          {HORIZONS.map(h => (
            <button key={h.weeks} onClick={() => setHorizon(h.weeks)}
              style={{ padding: '5px 10px', borderRadius: 5, border: `1px solid ${horizon === h.weeks ? 'var(--accent)' : 'var(--border)'}`, background: horizon === h.weeks ? 'var(--accent-muted)' : 'var(--surface2)', color: horizon === h.weeks ? 'var(--accent)' : 'var(--muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit', fontWeight: horizon === h.weeks ? 700 : 400 }}>
              {h.label}
            </button>
          ))}
          <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--muted)' }}>
            {sorted.length} SKUs{avgMape != null ? ` · Avg MAPE ${avgMape.toFixed(1)}%` : ''}
          </span>
        </div>

        {/* Table */}
        <div style={{ flex: 1, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead style={{ position: 'sticky', top: 0, background: 'var(--surface)', zIndex: 1 }}>
              <tr>
                <th style={thStyle('revenue')} onClick={() => toggleSort('revenue')}>SKU {sortCol === 'revenue' ? (sortAsc ? '↑' : '↓') : ''}</th>
                <th style={{ ...thStyle('revenue'), cursor: 'default' }}>ABC</th>
                <th style={{ ...thStyle('revenue'), cursor: 'default' }}>XYZ</th>
                <th style={{ ...thStyle('revenue'), cursor: 'default' }}>Avg Dem</th>
                <th style={{ ...thStyle('revenue'), cursor: 'default' }}>Best Model</th>
                <th style={thStyle('mape')} onClick={() => toggleSort('mape')}>MAPE {sortCol === 'mape' ? (sortAsc ? '↑' : '↓') : ''}</th>
                <th style={thStyle('trend')} onClick={() => toggleSort('trend')}>Trend {sortCol === 'trend' ? (sortAsc ? '↑' : '↓') : ''}</th>
                <th style={thStyle('next4')} onClick={() => toggleSort('next4')}>Next 4wk {sortCol === 'next4' ? (sortAsc ? '↑' : '↓') : ''}</th>
                <th style={{ ...thStyle('revenue'), cursor: 'default' }}>Next 13wk</th>
                <th style={{ ...thStyle('revenue'), cursor: 'default' }}>Sparkline</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((f, i) => {
                const isSel = f.sku.name === (selectedFc?.sku.name)
                return (
                  <tr key={f.sku.name}
                    onClick={() => setSelectedName(f.sku.name)}
                    style={{ background: isSel ? 'rgba(99,102,241,0.1)' : i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)', cursor: 'pointer', transition: 'background 0.1s' }}
                    onMouseEnter={e => { if (!isSel) e.currentTarget.style.background = 'rgba(99,102,241,0.05)' }}
                    onMouseLeave={e => { if (!isSel) e.currentTarget.style.background = i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>
                    <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', fontWeight: 600, color: 'var(--text)' }}>{f.sku.name}</td>
                    <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)' }}><Badge val={f.sku.abc} colors={ABC_COLORS} /></td>
                    <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)' }}><Badge val={f.sku.xyz} colors={XYZ_COLORS} /></td>
                    <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>{fmt(f.sku.avgDemand)}/wk</td>
                    <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', color: 'var(--text)', fontSize: 11 }}>{f.result.best.name}</td>
                    <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', color: f.result.best.mape < 20 ? '#22c55e' : f.result.best.mape < 50 ? '#f59e0b' : '#ef4444' }}>{fmtMape(f.result.best.mape)}</td>
                    <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', color: TREND_COLORS[f.trend], fontWeight: 700, fontSize: 14 }}>{f.trend}</td>
                    <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', color: 'var(--text)', fontWeight: 600 }}>{fmt(f.next4avg)}/wk</td>
                    <td style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>{fmt(f.next13avg)}/wk</td>
                    <td style={{ padding: '7px 6px', borderBottom: '1px solid var(--border)' }}>
                      <Sparkline series={f.result.series.slice(-26)} forecast={f.result.best.forecast.slice(0, 4)} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Right: detail panel ── */}
      {selectedFc && (
        <div style={{ width: 520, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto', borderLeft: '1px solid var(--border)', paddingLeft: 16 }}>

          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingTop: 2 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{selectedFc.sku.name}</div>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                {selectedFc.sku.brand ?? ''} · {selectedFc.sku.byFirst ?? ''} · {selectedFc.sku.abc}{selectedFc.sku.xyz} · {selectedFc.sku.strategy}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>Best Model</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>{selectedFc.result.best.name}</div>
              <div style={{ fontSize: 11, color: selectedFc.result.best.mape < 20 ? '#22c55e' : selectedFc.result.best.mape < 50 ? '#f59e0b' : '#ef4444' }}>
                MAPE {fmtMape(selectedFc.result.best.mape)}
              </div>
            </div>
          </div>

          {/* KPI row */}
          <div style={{ display: 'flex', gap: 8 }}>
            {[
              { label: 'Hist avg', value: `${fmt(selectedFc.sku.avgDemand)}/wk` },
              { label: 'Next 4wk', value: `${fmt(selectedFc.next4avg)}/wk` },
              { label: 'Next 13wk', value: `${fmt(selectedFc.next13avg)}/wk` },
              { label: 'CoV', value: `${selectedFc.sku.cov}%` },
              { label: 'Trend', value: selectedFc.trend, color: TREND_COLORS[selectedFc.trend] },
            ].map(k => (
              <div key={k.label} style={{ flex: 1, padding: '8px 10px', background: 'var(--surface2)', borderRadius: 6, textAlign: 'center' }}>
                <div style={{ fontSize: 9, color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 700 }}>{k.label}</div>
                <div style={{ fontSize: 12, fontWeight: 700, color: k.color ?? 'var(--text)', marginTop: 2 }}>{k.value}</div>
              </div>
            ))}
          </div>

          {/* Chart */}
          <DetailChart sf={selectedFc} weeks={extWeeks} />

          {/* Editable forecast + version history */}
          <ForecastEditor
            key={selectedFc.sku.name}
            skuId={selectedFc.sku.name}
            result={selectedFc.result}
            forecastWeekLabels={forecastWeekLabels}
            onSave={() => setApprovedCount(loadAllVersions().length)}
          />

          {/* Model comparison */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 4 }}>Model comparison (holdout {selectedFc.result.holdoutSize} wks)</div>
            <ModelTable models={selectedFc.result.allModels} bestName={selectedFc.result.best.name} />
          </div>
        </div>
      )}
    </div>
    </div>
  )
}
