import { useStore } from '../store/useStore'
import { STRATEGY_MAP } from '../lib/classify'

const ABC = ['A', 'B', 'C'] as const
const XYZ = ['X', 'Y', 'Z'] as const
const XYZ_LABELS = { X: 'Stable', Y: 'Variable', Z: 'Erratic' }
const ABC_COLORS = { A: '#f59e0b', B: '#6366f1', C: '#64748b' }

export function MatrixView() {
  const classified = useStore(s => s.filteredSKUs)
  const setFilterABC = useStore(s => s.setFilterABC)
  const setFilterXYZ = useStore(s => s.setFilterXYZ)
  const setActiveTab = useStore(s => s.setActiveTab)

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>ABC × XYZ Matrix</div>
        <div style={{ fontSize: 11, color: 'var(--muted)' }}>Click a cell to filter the table to that segment</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '60px 1fr 1fr 1fr', gap: 6, maxWidth: 700 }}>
        {/* Header row */}
        <div />
        {XYZ.map(x => (
          <div key={x} style={{ textAlign: 'center', padding: '8px 4px', fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 1 }}>
            {x} — {XYZ_LABELS[x]}
          </div>
        ))}

        {/* Rows */}
        {ABC.map(a => (
          <>
            <div key={`row-${a}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 16, color: ABC_COLORS[a] }}>
              {a}
            </div>
            {XYZ.map(x => {
              const key = a + x
              const entry = STRATEGY_MAP[key]
              const count = classified.filter(s => s.abc === a && s.xyz === x).length
              return (
                <div key={key}
                  onClick={() => { setFilterABC(a); setFilterXYZ(x); setActiveTab('table') }}
                  style={{ background: entry.color + '12', border: `1px solid ${entry.color}33`, borderRadius: 10, padding: 14, cursor: 'pointer', transition: 'all 0.15s' }}
                  onMouseEnter={e => (e.currentTarget.style.transform = 'translateY(-2px)')}
                  onMouseLeave={e => (e.currentTarget.style.transform = 'none')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                    <span style={{ fontWeight: 700, fontSize: 15, color: entry.color }}>{key}</span>
                    <span style={{ fontSize: 10, background: entry.color + '22', color: entry.color, padding: '2px 7px', borderRadius: 10 }}>{count} SKUs</span>
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: entry.color, marginBottom: 4 }}>{entry.label}</div>
                  <div style={{ fontSize: 10, color: 'var(--muted)', lineHeight: 1.4 }}>{entry.reason}</div>
                </div>
              )
            })}
          </>
        ))}
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: 16, marginTop: 20, flexWrap: 'wrap' }}>
        {[
          { color: '#22c55e', label: 'Make to Stock' },
          { color: '#f59e0b', label: 'Make to Order' },
          { color: '#a855f7', label: 'Hybrid' },
          { color: '#ef4444', label: 'Discontinue' },
        ].map(({ color, label }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--muted)' }}>
            <div style={{ width: 10, height: 10, borderRadius: 2, background: color }} />
            {label}
          </div>
        ))}
      </div>
    </div>
  )
}
