import { useStore } from '../store/useStore'

export function ThresholdControls() {
  const abcT = useStore(s => s.abcThresholds)
  const xyzT = useStore(s => s.xyzThresholds)
  const maxW = useStore(s => s.stockPolicy.maxStockWeeks)
  const breached = useStore(s => s.stockCapBreachedCount)
  const classified = useStore(s => s.classified)
  const setThresholds = useStore(s => s.setThresholds)
  const setMaxStockWeeks = useStore(s => s.setMaxStockWeeks)

  const aCount = classified.filter(s => s.abc === 'A').length
  const bCount = classified.filter(s => s.abc === 'B').length
  const cCount = classified.filter(s => s.abc === 'C').length
  const breachColor = breached === 0 ? '#22c55e' : breached < 5 ? '#f59e0b' : '#ef4444'

  const label = { fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase' as const, letterSpacing: 0.5, fontWeight: 700, marginBottom: 6, marginTop: 12 }
  const sliderStyle = { width: '100%', accentColor: '#818cf8' }

  return (
    <div style={{ padding: '0 16px 16px', fontSize: 12 }}>
      <div style={label}>ABC Thresholds</div>
      <div style={{ marginBottom: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: 10, marginBottom: 3 }}>
          <span>A cutoff</span><span style={{ color: '#f59e0b' }}>{abcT.a}% · {aCount} SKUs</span>
        </div>
        <input type="range" min={50} max={90} value={abcT.a} style={sliderStyle}
          onChange={e => setThresholds({ a: +e.target.value })} />
      </div>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: 10, marginBottom: 3 }}>
          <span>B cutoff</span><span style={{ color: '#6366f1' }}>{abcT.b}% · {bCount} SKUs (A+B={aCount + bCount})</span>
        </div>
        <input type="range" min={abcT.a + 1} max={99} value={abcT.b} style={sliderStyle}
          onChange={e => setThresholds({ b: +e.target.value })} />
      </div>
      <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 4 }}>C: {cCount} SKUs</div>

      <div style={label}>XYZ Thresholds (CoV %)</div>
      <div style={{ marginBottom: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: 10, marginBottom: 3 }}>
          <span>X cutoff</span><span style={{ color: '#22c55e' }}>≤{xyzT.x}%</span>
        </div>
        <input type="range" min={10} max={50} value={xyzT.x} style={sliderStyle}
          onChange={e => setThresholds(undefined, { x: +e.target.value })} />
      </div>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: 10, marginBottom: 3 }}>
          <span>Y cutoff</span><span style={{ color: '#f59e0b' }}>≤{xyzT.y}%</span>
        </div>
        <input type="range" min={xyzT.x + 1} max={100} value={xyzT.y} style={sliderStyle}
          onChange={e => setThresholds(undefined, { y: +e.target.value })} />
      </div>

      <div style={label}>Stock Policy</div>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: 10, marginBottom: 3 }}>
          <span>Max stock</span>
          <span style={{ color: '#818cf8' }}>≤ {maxW} weeks</span>
        </div>
        <input type="range" min={1} max={12} step={0.5} value={maxW} style={sliderStyle}
          onChange={e => setMaxStockWeeks(+e.target.value)} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 10 }}>
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: breachColor }} />
          <span style={{ color: breachColor }}>{breached} SKUs exceed cap</span>
        </div>
      </div>

      <button
        onClick={() => { setThresholds({ a: 80, b: 95 }, { x: 30, y: 60 }); setMaxStockWeeks(3) }}
        style={{ marginTop: 14, width: '100%', padding: '6px', borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', color: 'var(--muted)', fontSize: 10, cursor: 'pointer', fontFamily: 'inherit' }}>
        Reset to defaults
      </button>
    </div>
  )
}
