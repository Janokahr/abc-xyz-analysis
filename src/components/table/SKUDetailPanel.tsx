import { useStore } from '../../store/useStore'
import { STRATEGY_MAP } from '../../lib/classify'
import type { ClassifiedSKU } from '../../lib/types'
import ReactECharts from 'echarts-for-react'

const COMPARISON_ROWS: Array<{ label: string; render: (s: ClassifiedSKU) => React.ReactNode }> = [
  { label: 'ABC',        render: s => s.abc },
  { label: 'XYZ',        render: s => s.xyz },
  { label: 'Strategy',   render: s => s.strategy },
  { label: 'Revenue',    render: s => s.revenue.toLocaleString() },
  { label: 'Avg Demand', render: s => `${s.avgDemand}/wk` },
  { label: 'CoV',        render: s => `${s.cov}%` },
  { label: 'Stock Wk',   render: s => `${s.recommendedStockWeeks} wk` },
]

const thStyle: React.CSSProperties = {
  padding: '5px 8px', textAlign: 'left', fontSize: 10, color: 'var(--muted)',
  fontWeight: 700, borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap',
}
const tdStyle: React.CSSProperties = {
  padding: '5px 8px', borderBottom: '1px solid var(--border)', color: 'var(--text)', fontSize: 11,
}
const tdLabelStyle: React.CSSProperties = {
  ...tdStyle, color: 'var(--muted)', fontWeight: 700, whiteSpace: 'nowrap',
}

export function SKUDetailPanel() {
  const sku = useStore(s => s.selectedSKU)
  const maxW = useStore(s => s.stockPolicy.maxStockWeeks)
  const setSelectedSKU = useStore(s => s.setSelectedSKU)
  const comparedSKUs = useStore(s => s.comparedSKUs)
  const removeFromComparison = useStore(s => s.removeFromComparison)

  if (!sku) return null

  const entry = STRATEGY_MAP[sku.abcxyz] ?? STRATEGY_MAP['CZ']
  const fillPct = Math.min(1, sku.recommendedStockWeeks / maxW)
  const fillColor = sku.stockCapBreached ? '#ef4444' : fillPct >= 1 ? '#f59e0b' : '#22c55e'

  // Simulated demand sparkline
  const sparkData = Array.from({ length: 12 }, () =>
    Math.round(sku.avgDemand * (0.5 + Math.random()))
  )

  const sparkOption = {
    backgroundColor: 'transparent',
    xAxis: { show: false, data: sparkData.map((_, i) => i) },
    yAxis: { show: false },
    series: [{ type: 'bar', data: sparkData, itemStyle: { color: entry.color + 'aa' } }],
    grid: { top: 5, right: 5, bottom: 5, left: 5 },
  }

  const panelWidth = comparedSKUs.length > 0 ? 640 : 400

  return (
    <div
      style={{ position: 'fixed', right: 0, top: 0, bottom: 0, width: panelWidth, background: 'var(--surface)', borderLeft: '1px solid var(--border)', zIndex: 100, overflowY: 'auto', display: 'flex', flexDirection: 'column', transition: 'width 0.2s' }}
      onClick={e => e.stopPropagation()}
    >
      {/* Header */}
      <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)' }}>{sku.name}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              <span style={{ padding: '2px 8px', borderRadius: 5, fontSize: 11, fontWeight: 700, background: '#f59e0b22', color: '#f59e0b' }}>{sku.abc}</span>
              <span style={{ padding: '2px 8px', borderRadius: 5, fontSize: 11, fontWeight: 700, background: '#6366f122', color: '#818cf8' }}>{sku.xyz}</span>
              <span style={{ padding: '2px 8px', borderRadius: 5, fontSize: 11, fontWeight: 700, background: entry.color + '22', color: entry.color }}>{sku.strategy}</span>
            </div>
          </div>
          <button onClick={() => setSelectedSKU(null)}
            style={{ background: 'transparent', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 18, padding: 4 }}>✕</button>
        </div>
        {sku.stockCapBreached && (
          <div style={{ marginTop: 10, padding: '6px 10px', background: '#ef444422', border: '1px solid #ef444466', borderRadius: 6, fontSize: 11, color: '#ef4444' }}>
            ⚠ Stock cap breached — strategy overridden to MTO
          </div>
        )}
      </div>

      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Metrics */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
          {[
            { label: 'Revenue', value: sku.revenue.toLocaleString() },
            { label: 'Avg Demand', value: `${sku.avgDemand}/wk` },
            { label: 'CoV', value: `${sku.cov}%` },
          ].map(({ label, value }) => (
            <div key={label} style={{ background: 'var(--surface2)', borderRadius: 8, padding: '10px 12px' }}>
              <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 4 }}>{label}</div>
              <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text)' }}>{value}</div>
            </div>
          ))}
        </div>

        {/* Stock policy */}
        <div style={{ background: 'var(--surface2)', borderRadius: 8, padding: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 }}>Stock Policy</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text)', marginBottom: 6 }}>
            <span>Max allowed: <b>{maxW} wk</b></span>
            <span>Recommended: <b>{sku.recommendedStockWeeks} wk</b></span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>{sku.safetyStockUnits} units</div>
          <div style={{ height: 8, background: 'var(--border)', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{ width: `${fillPct * 100}%`, height: '100%', background: fillColor, borderRadius: 4, transition: 'width 0.3s' }} />
          </div>
        </div>

        {/* Recommendation */}
        <div style={{ background: entry.color + '12', border: `1px solid ${entry.color}33`, borderRadius: 8, padding: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: entry.color, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1 }}>Strategy: {entry.label}</div>
          <div style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.5 }}>{sku.strategyReason}</div>
        </div>

        {/* Action suggestions */}
        <div style={{ background: 'var(--surface2)', borderRadius: 8, padding: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 }}>Actions</div>
          <ul style={{ margin: 0, paddingLeft: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {sku.strategy === 'MTS' && <>
              <li style={{ fontSize: 12, color: 'var(--text)' }}>Order up to <b>{sku.safetyStockUnits}</b> units ({sku.recommendedStockWeeks} wk cover)</li>
              <li style={{ fontSize: 12, color: 'var(--text)' }}>Review stock weekly against average demand of {sku.avgDemand} units/wk</li>
              <li style={{ fontSize: 12, color: 'var(--text)' }}>Reorder when stock drops below safety buffer</li>
            </>}
            {sku.strategy === 'MTO' && <>
              <li style={{ fontSize: 12, color: 'var(--text)' }}>Do not stock — produce only on confirmed orders</li>
              <li style={{ fontSize: 12, color: 'var(--text)' }}>Set lead time expectations with customers</li>
              {sku.stockCapBreached && <li style={{ fontSize: 12, color: '#ef4444' }}>Stock cap breached — holding costs too high for MTS</li>}
            </>}
            {sku.strategy === 'Hybrid' && <>
              <li style={{ fontSize: 12, color: 'var(--text)' }}>Maintain a light buffer of <b>{sku.safetyStockUnits}</b> units</li>
              <li style={{ fontSize: 12, color: 'var(--text)' }}>Trigger production for demand spikes above buffer</li>
              <li style={{ fontSize: 12, color: 'var(--text)' }}>Monitor CoV ({sku.cov}%) — if it drops, move to full MTS</li>
            </>}
            {sku.strategy === 'Discontinue' && <>
              <li style={{ fontSize: 12, color: '#ef4444' }}>Candidate for phase-out — low value + erratic demand</li>
              <li style={{ fontSize: 12, color: 'var(--text)' }}>Review with sales team before discontinuing</li>
              <li style={{ fontSize: 12, color: 'var(--text)' }}>Run down existing stock before new production</li>
            </>}
          </ul>
        </div>

        {/* Seasonality */}
        {sku.isSeasonal && (
          <div style={{ background: '#06b6d412', border: '1px solid #06b6d433', borderRadius: 8, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#06b6d4', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1 }}>
              Seasonal Pattern Detected
            </div>
            <div style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.6 }}>
              Peak quarter demand is <b>{sku.seasonalityIndex}×</b> higher than trough quarter.
              {sku.xyz === 'Z' && ' High CoV may reflect seasonality rather than true erratic demand — consider seasonal replenishment instead of MTO.'}
            </div>
          </div>
        )}

        {/* Sparkline */}
        <div>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 6 }}>Simulated 12-month demand</div>
          <ReactECharts option={sparkOption} style={{ height: 80 }} opts={{ renderer: 'canvas' }} />
        </div>

        {/* SKU Comparison */}
        {comparedSKUs.length > 0 && (
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 }}>
              SKU Comparison
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--surface2)' }}>
                    <th style={thStyle}>Metric</th>
                    {comparedSKUs.map(s => (
                      <th key={s.name} style={{ ...thStyle, maxWidth: 120 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text)', fontWeight: 700 }} title={s.name}>
                            {s.name}
                          </span>
                          <button
                            onClick={() => removeFromComparison(s.name)}
                            style={{ background: 'transparent', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 10, padding: 0, flexShrink: 0, fontFamily: 'inherit' }}>
                            ✕
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_ROWS.map(({ label, render }) => (
                    <tr key={label}>
                      <td style={tdLabelStyle}>{label}</td>
                      {comparedSKUs.map(s => (
                        <td key={s.name} style={tdStyle}>{render(s)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
