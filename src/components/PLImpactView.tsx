import { useState, useMemo } from 'react'
import { useStore } from '../store/useStore'
import type { ClassifiedSKU } from '../lib/types'
import ReactECharts from 'echarts-for-react'

// ── Types ─────────────────────────────────────────────────────────────────

interface PLRow {
  sku: ClassifiedSKU
  unitPrice: number        // MST per unit
  stockValue: number       // safety stock × unit price
  holdingCost: number      // annual
  stockoutRisk: number     // annual lost revenue estimate
  netImpact: number        // holdingCost + stockoutRisk
}

// ── Helpers ───────────────────────────────────────────────────────────────

function fmt(n: number) {
  return Math.round(n).toLocaleString()
}
function fmtK(n: number) {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (Math.abs(n) >= 1_000)    return `${(n / 1_000).toFixed(1)}K`
  return Math.round(n).toString()
}

const STRAT_COLOR: Record<string, string> = {
  MTS: '#22c55e', MTO: '#f59e0b', Hybrid: '#a855f7', Discontinue: '#ef4444',
}

// ── Component ─────────────────────────────────────────────────────────────

export function PLImpactView() {
  const classified = useStore(s => s.filteredSKUs)
  const periodWeeks = useStore(s => s.periodWeeks)

  // User-configurable parameters
  const [carryPct, setCarryPct]     = useState(25)   // % of stock value per year (carrying cost)
  const [stockoutPct, setStockoutPct] = useState(15) // % of at-risk revenue lost per stockout event
  const [leadTime, setLeadTime]     = useState(4)    // weeks — used for MTO risk window
  const [sortCol, setSortCol]       = useState<'holdingCost' | 'stockoutRisk' | 'netImpact'>('netImpact')
  const [sortDir, setSortDir]       = useState<'desc' | 'asc'>('desc')

  const rows = useMemo<PLRow[]>(() => {
    return classified.map(sku => {
      // Unit price: revenue / (avgDemand * periodWeeks). Fallback to 0.
      const unitPrice = sku.avgDemand > 0 && periodWeeks > 0
        ? sku.revenue / (sku.avgDemand * periodWeeks)
        : 0

      const stockValue = sku.safetyStockUnits * unitPrice

      // Annual holding cost: only for SKUs that carry stock
      const holdingCost = (sku.strategy === 'MTS' || sku.strategy === 'Hybrid')
        ? stockValue * (carryPct / 100)
        : 0

      // Annual stockout risk estimate
      let stockoutRisk = 0
      const annualRevenue = sku.avgDemand * 52 * unitPrice
      if (sku.strategy === 'MTS' || sku.strategy === 'Hybrid') {
        // Residual risk above safety stock — scales with CoV (demand unpredictability)
        stockoutRisk = annualRevenue * (sku.cov / 100) * (stockoutPct / 100)
      } else if (sku.strategy === 'MTO') {
        // Lead-time risk: demand during lead time that may be lost / delayed
        stockoutRisk = sku.avgDemand * leadTime * unitPrice * (stockoutPct / 100)
      }
      // Discontinue: 0 (no stock, no ongoing risk)

      const netImpact = holdingCost + stockoutRisk

      return { sku, unitPrice, stockValue, holdingCost, stockoutRisk, netImpact }
    })
  }, [classified, periodWeeks, carryPct, stockoutPct, leadTime])

  const sorted = useMemo(() => {
    return [...rows].sort((a, b) =>
      sortDir === 'desc' ? b[sortCol] - a[sortCol] : a[sortCol] - b[sortCol]
    )
  }, [rows, sortCol, sortDir])

  // Summary totals
  const totalHolding  = rows.reduce((s, r) => s + r.holdingCost, 0)
  const totalStockout = rows.reduce((s, r) => s + r.stockoutRisk, 0)
  const totalNet      = totalHolding + totalStockout
  const topN = sorted.slice(0, 15)

  // ECharts bar chart — top 15 by netImpact
  const chartOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { data: ['Holding Cost', 'Stockout Risk'], textStyle: { color: 'var(--muted)', fontSize: 11 } },
    grid: { top: 40, right: 20, bottom: 60, left: 60 },
    xAxis: {
      type: 'category',
      data: topN.map(r => r.sku.name),
      axisLabel: { color: 'var(--muted)', fontSize: 9, rotate: 35 },
      axisLine: { lineStyle: { color: 'var(--border)' } },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: 'var(--muted)', fontSize: 10, formatter: (v: number) => fmtK(v) },
      splitLine: { lineStyle: { color: 'var(--border)', opacity: 0.5 } },
    },
    series: [
      {
        name: 'Holding Cost',
        type: 'bar',
        stack: 'total',
        data: topN.map(r => Math.round(r.holdingCost)),
        itemStyle: { color: '#6366f1' },
      },
      {
        name: 'Stockout Risk',
        type: 'bar',
        stack: 'total',
        data: topN.map(r => Math.round(r.stockoutRisk)),
        itemStyle: { color: '#f59e0b' },
      },
    ],
  }

  function toggleSort(col: typeof sortCol) {
    if (sortCol === col) setSortDir(d => d === 'desc' ? 'asc' : 'desc')
    else { setSortCol(col); setSortDir('desc') }
  }

  const thBase: React.CSSProperties = {
    padding: '8px 12px', fontSize: 10, color: 'var(--muted)', fontWeight: 700,
    textTransform: 'uppercase', letterSpacing: 0.5, borderBottom: '1px solid var(--border)',
    whiteSpace: 'nowrap', userSelect: 'none',
  }
  const th = (col?: typeof sortCol): React.CSSProperties => ({
    ...thBase,
    textAlign: col ? 'right' : 'left',
    cursor: col ? 'pointer' : 'default',
    background: col && sortCol === col ? 'var(--surface2)' : 'var(--surface)',
  })

  const sliderStyle = { width: '100%', accentColor: '#818cf8' }
  const inputLabel: React.CSSProperties = { fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 700 }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Parameters bar */}
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', padding: 16, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', alignSelf: 'center', marginRight: 8 }}>
          Parameters
        </div>

        {/* Carrying cost */}
        <div style={{ minWidth: 180 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={inputLabel}>Carrying cost / yr</span>
            <span style={{ fontSize: 11, color: '#818cf8', fontWeight: 700 }}>{carryPct}%</span>
          </div>
          <input type="range" min={5} max={50} step={1} value={carryPct} style={sliderStyle}
            onChange={e => setCarryPct(+e.target.value)} />
          <div style={{ fontSize: 9, color: 'var(--muted)', marginTop: 2 }}>
            Storage, capital, obsolescence
          </div>
        </div>

        {/* Stockout cost */}
        <div style={{ minWidth: 180 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={inputLabel}>Stockout cost rate</span>
            <span style={{ fontSize: 11, color: '#f59e0b', fontWeight: 700 }}>{stockoutPct}%</span>
          </div>
          <input type="range" min={1} max={50} step={1} value={stockoutPct} style={sliderStyle}
            onChange={e => setStockoutPct(+e.target.value)} />
          <div style={{ fontSize: 9, color: 'var(--muted)', marginTop: 2 }}>
            % of at-risk revenue lost per event
          </div>
        </div>

        {/* Lead time */}
        <div style={{ minWidth: 140 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={inputLabel}>MTO lead time</span>
            <span style={{ fontSize: 11, color: '#818cf8', fontWeight: 700 }}>{leadTime} wk</span>
          </div>
          <input type="range" min={1} max={16} step={1} value={leadTime} style={sliderStyle}
            onChange={e => setLeadTime(+e.target.value)} />
          <div style={{ fontSize: 9, color: 'var(--muted)', marginTop: 2 }}>
            Demand at-risk window for MTO
          </div>
        </div>

        <div style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--muted)', alignSelf: 'center', lineHeight: 1.7 }}>
          Period: {periodWeeks} wks · {classified.length} SKUs (filtered)<br />
          Amounts in MST (Wolf Group currency)
        </div>
      </div>

      {/* KPI strip */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {[
          { label: 'Annual Holding Cost',  value: totalHolding,  color: '#6366f1' },
          { label: 'Annual Stockout Risk', value: totalStockout, color: '#f59e0b' },
          { label: 'Total P&L Impact',     value: totalNet,      color: totalNet > 0 ? '#ef4444' : '#22c55e' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ flex: 1, minWidth: 140, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '14px 18px' }}>
            <div style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>{label}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color }}>{fmtK(value)}</div>
            <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>MST / year</div>
          </div>
        ))}

        {/* Strategy breakdown */}
        <div style={{ flex: 2, minWidth: 220, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '14px 18px' }}>
          <div style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>By Strategy</div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            {(['MTS', 'MTO', 'Hybrid', 'Discontinue'] as const).map(strat => {
              const stratRows = rows.filter(r => r.sku.strategy === strat)
              const total = stratRows.reduce((s, r) => s + r.netImpact, 0)
              const c = STRAT_COLOR[strat]
              return (
                <div key={strat}>
                  <span style={{ padding: '1px 6px', borderRadius: 4, fontSize: 10, fontWeight: 700, background: c + '22', color: c }}>{strat}</span>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginTop: 2 }}>{fmtK(total)}</div>
                  <div style={{ fontSize: 10, color: 'var(--muted)' }}>{stratRows.length} SKUs</div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Bar chart */}
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: 16 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>
          Top {Math.min(15, sorted.length)} SKUs by P&L Impact (MST/yr)
        </div>
        <ReactECharts option={chartOption} style={{ height: 220 }} opts={{ renderer: 'canvas' }} />
      </div>

      {/* Detail table */}
      <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ background: 'var(--surface)' }}>
              <th style={th()}>SKU</th>
              <th style={th()}>Class</th>
              <th style={th()}>Strategy</th>
              <th style={{ ...th(), textAlign: 'right' }}>Unit Price</th>
              <th style={{ ...th(), textAlign: 'right' }}>Stock Value</th>
              <th style={th('holdingCost')} onClick={() => toggleSort('holdingCost')}>
                Holding/yr {sortCol === 'holdingCost' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
              </th>
              <th style={th('stockoutRisk')} onClick={() => toggleSort('stockoutRisk')}>
                Stockout Risk/yr {sortCol === 'stockoutRisk' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
              </th>
              <th style={th('netImpact')} onClick={() => toggleSort('netImpact')}>
                Net Impact/yr {sortCol === 'netImpact' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, i) => {
              const c = STRAT_COLOR[r.sku.strategy]
              const abcColor = { A: '#f59e0b', B: '#6366f1', C: '#64748b' }[r.sku.abc]!
              const impactShare = totalNet > 0 ? r.netImpact / totalNet : 0
              return (
                <tr key={r.sku.name}
                  style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                  <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', fontWeight: 600, color: 'var(--text)' }}>
                    {r.sku.name}
                    {r.sku.isSeasonal && (
                      <span style={{ marginLeft: 6, fontSize: 9, padding: '1px 5px', borderRadius: 3, background: '#06b6d422', color: '#06b6d4', fontWeight: 700 }}>~seasonal</span>
                    )}
                  </td>
                  <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)' }}>
                    <span style={{ padding: '1px 6px', borderRadius: 4, fontSize: 10, fontWeight: 700, background: abcColor + '22', color: abcColor }}>{r.sku.abc}</span>
                    {' '}
                    <span style={{ padding: '1px 6px', borderRadius: 4, fontSize: 10, fontWeight: 700, background: ({ X: '#22c55e', Y: '#f59e0b', Z: '#ef4444' }[r.sku.xyz] ?? '#64748b') + '22', color: ({ X: '#22c55e', Y: '#f59e0b', Z: '#ef4444' }[r.sku.xyz] ?? '#64748b') }}>{r.sku.xyz}</span>
                  </td>
                  <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)' }}>
                    <span style={{ padding: '1px 7px', borderRadius: 4, fontSize: 10, fontWeight: 700, background: c + '22', color: c }}>{r.sku.strategy}</span>
                  </td>
                  <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', textAlign: 'right', color: 'var(--muted)', fontFamily: 'monospace' }}>
                    {r.unitPrice > 0 ? fmt(r.unitPrice) : '—'}
                  </td>
                  <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', textAlign: 'right', color: 'var(--muted)', fontFamily: 'monospace' }}>
                    {r.stockValue > 0 ? fmt(r.stockValue) : '—'}
                  </td>
                  <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', textAlign: 'right', color: '#6366f1', fontWeight: 600, fontFamily: 'monospace' }}>
                    {r.holdingCost > 0 ? fmt(r.holdingCost) : '—'}
                  </td>
                  <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', textAlign: 'right', color: '#f59e0b', fontWeight: 600, fontFamily: 'monospace' }}>
                    {r.stockoutRisk > 0 ? fmt(r.stockoutRisk) : '—'}
                  </td>
                  <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
                      <div style={{ width: 50, height: 4, background: 'var(--border)', borderRadius: 2, flexShrink: 0 }}>
                        <div style={{ width: `${Math.min(100, impactShare * 100 * 5)}%`, height: '100%', background: '#ef4444', borderRadius: 2 }} />
                      </div>
                      <span style={{ fontWeight: 700, color: 'var(--text)', fontFamily: 'monospace', minWidth: 60, textAlign: 'right' }}>
                        {r.netImpact > 0 ? fmt(r.netImpact) : '—'}
                      </span>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Methodology note */}
      <div style={{ fontSize: 10, color: 'var(--muted)', lineHeight: 1.7, padding: '10px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 }}>
        <b>Methodology:</b> Holding cost = safety stock units × unit price × carrying cost %.
        MTS/Hybrid stockout risk = annual revenue × CoV% × stockout rate (demand variability drives service failure probability).
        MTO stockout risk = lead-time demand × unit price × stockout rate (order fulfilment delay risk).
        Unit price = total revenue ÷ (avg weekly demand × period weeks). All figures are estimates — use for relative comparison only.
      </div>
    </div>
  )
}
