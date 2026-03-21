import { useState, useMemo } from 'react'
import { useStore } from '../store/useStore'
import { classifySKUs } from '../lib/classify'
import type { ClassifiedSKU } from '../lib/types'

function countBy<K extends string>(skus: ClassifiedSKU[], key: keyof ClassifiedSKU): Record<string, number> {
  const out: Record<string, number> = {}
  for (const s of skus) {
    const v = String(s[key])
    out[v] = (out[v] ?? 0) + 1
  }
  return out
}

function DiffCell({ cur, sim }: { cur: number; sim: number }) {
  const diff = sim - cur
  const color = diff > 0 ? '#22c55e' : diff < 0 ? '#ef4444' : 'var(--muted)'
  return (
    <td style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)', textAlign: 'right', color: 'var(--text)' }}>
      {sim}
      {diff !== 0 && (
        <span style={{ fontSize: 10, color, marginLeft: 4 }}>({diff > 0 ? '+' : ''}{diff})</span>
      )}
    </td>
  )
}

export function WhatIfPanel() {
  const rawSKUs = useStore(s => s.rawSKUs)
  const classified = useStore(s => s.classified)
  const abcT = useStore(s => s.abcThresholds)
  const xyzT = useStore(s => s.xyzThresholds)
  const maxW = useStore(s => s.stockPolicy.maxStockWeeks)
  const setThresholds = useStore(s => s.setThresholds)
  const setMaxStockWeeks = useStore(s => s.setMaxStockWeeks)

  // Simulation state — starts at current values
  const [simAbc, setSimAbc] = useState({ a: abcT.a, b: abcT.b })
  const [simXyz, setSimXyz] = useState({ x: xyzT.x, y: xyzT.y })
  const [simMax, setSimMax] = useState(maxW)
  const [applied, setApplied] = useState(false)

  const skus = rawSKUs.length ? rawSKUs : []

  const simClassified = useMemo(() => {
    if (skus.length === 0) return []
    return classifySKUs(skus, { maxStockWeeks: simMax })
  }, [skus, simMax])

  // Stats helpers
  const curAbc  = countBy(classified, 'abc')
  const simAbcC = countBy(simClassified, 'abc')
  const curXyz  = countBy(classified, 'xyz')
  const simXyzC = countBy(simClassified, 'xyz')
  const curStrat  = countBy(classified, 'strategy')
  const simStratC = countBy(simClassified, 'strategy')
  const curBreached = classified.filter(s => s.stockCapBreached).length
  const simBreached = simClassified.filter(s => s.stockCapBreached).length
  const curSafetyUnits = classified.reduce((s, r) => s + r.safetyStockUnits, 0)
  const simSafetyUnits = simClassified.reduce((s, r) => s + r.safetyStockUnits, 0)

  const sliderStyle = { width: '100%', accentColor: '#818cf8' }
  const hasChanges = simAbc.a !== abcT.a || simAbc.b !== abcT.b ||
                     simXyz.x !== xyzT.x || simXyz.y !== xyzT.y || simMax !== maxW

  function handleApply() {
    setThresholds({ a: simAbc.a, b: simAbc.b }, { x: simXyz.x, y: simXyz.y })
    setMaxStockWeeks(simMax)
    setApplied(true)
    setTimeout(() => setApplied(false), 3000)
  }

  function handleReset() {
    setSimAbc({ a: abcT.a, b: abcT.b })
    setSimXyz({ x: xyzT.x, y: xyzT.y })
    setSimMax(maxW)
  }

  if (skus.length === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 300, gap: 12 }}>
        <div style={{ fontSize: 32 }}>🔬</div>
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>No data loaded</div>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>Import a CSV to use What-if scenario planning.</div>
      </div>
    )
  }

  const label: React.CSSProperties = { fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 700, marginBottom: 6, marginTop: 14 }
  const thStyle: React.CSSProperties = { padding: '6px 12px', textAlign: 'right', fontSize: 10, color: 'var(--muted)', fontWeight: 700, borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }

  return (
    <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>

      {/* Controls */}
      <div style={{ width: 260, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: 20, flexShrink: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>🔬 Simulate Thresholds</div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 16, lineHeight: 1.5 }}>
          Adjust sliders to preview the impact before applying to the live classification.
        </div>

        <div style={label}>ABC Thresholds</div>
        <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 3, display: 'flex', justifyContent: 'space-between' }}>
          <span>A cutoff</span><span style={{ color: '#f59e0b' }}>{simAbc.a}%</span>
        </div>
        <input type="range" min={50} max={90} value={simAbc.a} style={sliderStyle}
          onChange={e => setSimAbc(p => ({ ...p, a: +e.target.value }))} />

        <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 3, marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
          <span>B cutoff</span><span style={{ color: '#6366f1' }}>{simAbc.b}%</span>
        </div>
        <input type="range" min={simAbc.a + 1} max={99} value={simAbc.b} style={sliderStyle}
          onChange={e => setSimAbc(p => ({ ...p, b: +e.target.value }))} />

        <div style={label}>XYZ Thresholds (CoV %)</div>
        <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 3, display: 'flex', justifyContent: 'space-between' }}>
          <span>X cutoff</span><span style={{ color: '#22c55e' }}>≤{simXyz.x}%</span>
        </div>
        <input type="range" min={10} max={50} value={simXyz.x} style={sliderStyle}
          onChange={e => setSimXyz(p => ({ ...p, x: +e.target.value }))} />

        <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 3, marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
          <span>Y cutoff</span><span style={{ color: '#f59e0b' }}>≤{simXyz.y}%</span>
        </div>
        <input type="range" min={simXyz.x + 1} max={100} value={simXyz.y} style={sliderStyle}
          onChange={e => setSimXyz(p => ({ ...p, y: +e.target.value }))} />

        <div style={label}>Stock Policy</div>
        <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 3, display: 'flex', justifyContent: 'space-between' }}>
          <span>Max stock</span><span style={{ color: '#818cf8' }}>≤{simMax} wk</span>
        </div>
        <input type="range" min={1} max={12} step={0.5} value={simMax} style={sliderStyle}
          onChange={e => setSimMax(+e.target.value)} />

        <div style={{ marginTop: 20, display: 'flex', gap: 8 }}>
          <button
            onClick={handleApply}
            disabled={!hasChanges}
            style={{ flex: 1, padding: '8px', borderRadius: 6, border: 'none', fontFamily: 'inherit', fontSize: 11, fontWeight: 700,
              background: hasChanges ? '#4f46e5' : 'var(--border)', color: hasChanges ? '#fff' : 'var(--muted)', cursor: hasChanges ? 'pointer' : 'default' }}>
            {applied ? '✓ Applied' : 'Apply to live'}
          </button>
          {hasChanges && (
            <button onClick={handleReset}
              style={{ padding: '8px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', color: 'var(--muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>
              Reset
            </button>
          )}
        </div>
        {applied && (
          <div style={{ marginTop: 8, fontSize: 11, color: '#22c55e', textAlign: 'center' }}>
            ✓ Live classification updated
          </div>
        )}
      </div>

      {/* Comparison table */}
      <div style={{ flex: 1, minWidth: 300 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginBottom: 16 }}>
          Impact Preview
          {!hasChanges && <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 400, marginLeft: 8 }}>— adjust sliders to see changes</span>}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* ABC */}
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ padding: '8px 12px', background: 'var(--surface2)', fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>ABC Classes</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead><tr>
                <th style={{ ...thStyle, textAlign: 'left' }}>Class</th>
                <th style={thStyle}>Current</th>
                <th style={thStyle}>Simulated</th>
              </tr></thead>
              <tbody>
                {['A', 'B', 'C'].map(cls => {
                  const c = { A: '#f59e0b', B: '#6366f1', C: '#64748b' }[cls]!
                  return (
                    <tr key={cls}>
                      <td style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)' }}>
                        <span style={{ padding: '1px 7px', borderRadius: 4, fontSize: 11, fontWeight: 700, background: c + '22', color: c }}>{cls}</span>
                      </td>
                      <td style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)', textAlign: 'right', color: 'var(--muted)' }}>{curAbc[cls] ?? 0}</td>
                      <DiffCell cur={curAbc[cls] ?? 0} sim={simAbcC[cls] ?? 0} />
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* XYZ */}
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ padding: '8px 12px', background: 'var(--surface2)', fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>XYZ Classes</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead><tr>
                <th style={{ ...thStyle, textAlign: 'left' }}>Class</th>
                <th style={thStyle}>Current</th>
                <th style={thStyle}>Simulated</th>
              </tr></thead>
              <tbody>
                {['X', 'Y', 'Z'].map(cls => {
                  const c = { X: '#22c55e', Y: '#f59e0b', Z: '#ef4444' }[cls]!
                  return (
                    <tr key={cls}>
                      <td style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)' }}>
                        <span style={{ padding: '1px 7px', borderRadius: 4, fontSize: 11, fontWeight: 700, background: c + '22', color: c }}>{cls}</span>
                      </td>
                      <td style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)', textAlign: 'right', color: 'var(--muted)' }}>{curXyz[cls] ?? 0}</td>
                      <DiffCell cur={curXyz[cls] ?? 0} sim={simXyzC[cls] ?? 0} />
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Strategy */}
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ padding: '8px 12px', background: 'var(--surface2)', fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>Strategy Distribution</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead><tr>
                <th style={{ ...thStyle, textAlign: 'left' }}>Strategy</th>
                <th style={thStyle}>Current</th>
                <th style={thStyle}>Simulated</th>
              </tr></thead>
              <tbody>
                {(['MTS', 'MTO', 'Hybrid', 'Discontinue'] as const).map(strat => {
                  const c = { MTS: '#22c55e', MTO: '#f59e0b', Hybrid: '#a855f7', Discontinue: '#ef4444' }[strat]
                  return (
                    <tr key={strat}>
                      <td style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)' }}>
                        <span style={{ padding: '1px 7px', borderRadius: 4, fontSize: 11, fontWeight: 700, background: c + '22', color: c }}>{strat}</span>
                      </td>
                      <td style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)', textAlign: 'right', color: 'var(--muted)' }}>{curStrat[strat] ?? 0}</td>
                      <DiffCell cur={curStrat[strat] ?? 0} sim={simStratC[strat] ?? 0} />
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ padding: '8px 12px', background: 'var(--surface2)', fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>Key Metrics</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead><tr>
                <th style={{ ...thStyle, textAlign: 'left' }}>Metric</th>
                <th style={thStyle}>Current</th>
                <th style={thStyle}>Simulated</th>
              </tr></thead>
              <tbody>
                <tr>
                  <td style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>Cap breaches</td>
                  <td style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)', textAlign: 'right', color: 'var(--muted)' }}>{curBreached}</td>
                  <DiffCell cur={curBreached} sim={simBreached} />
                </tr>
                <tr>
                  <td style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>Total safety stock units</td>
                  <td style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)', textAlign: 'right', color: 'var(--muted)' }}>{curSafetyUnits.toLocaleString()}</td>
                  <DiffCell cur={curSafetyUnits} sim={simSafetyUnits} />
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
