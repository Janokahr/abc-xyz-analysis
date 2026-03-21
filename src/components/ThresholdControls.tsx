import { useState } from 'react'
import { useStore } from '../store/useStore'
import { loadPresets, savePreset, deletePreset, type ThresholdPreset } from '../lib/thresholdPresets'

export function ThresholdControls() {
  const abcT = useStore(s => s.abcThresholds)
  const xyzT = useStore(s => s.xyzThresholds)
  const maxW = useStore(s => s.stockPolicy.maxStockWeeks)
  const breached = useStore(s => s.stockCapBreachedCount)
  const classified = useStore(s => s.classified)
  const setThresholds = useStore(s => s.setThresholds)
  const setMaxStockWeeks = useStore(s => s.setMaxStockWeeks)

  const [presets, setPresets] = useState<ThresholdPreset[]>(() => loadPresets())
  const [presetName, setPresetName] = useState('')

  const aCount = classified.filter(s => s.abc === 'A').length
  const bCount = classified.filter(s => s.abc === 'B').length
  const cCount = classified.filter(s => s.abc === 'C').length
  const breachColor = breached === 0 ? '#22c55e' : breached < 5 ? '#f59e0b' : '#ef4444'

  const label = { fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase' as const, letterSpacing: 0.5, fontWeight: 700, marginBottom: 6, marginTop: 12 }
  const sliderStyle = { width: '100%', accentColor: '#818cf8' }

  function handleSavePreset() {
    if (!presetName.trim()) return
    const preset: ThresholdPreset = {
      id: crypto.randomUUID(),
      name: presetName.trim(),
      savedAt: new Date().toISOString(),
      abcThresholds: { ...abcT },
      xyzThresholds: { ...xyzT },
      maxStockWeeks: maxW,
    }
    savePreset(preset)
    setPresets(loadPresets())
    setPresetName('')
  }

  function handleLoadPreset(preset: ThresholdPreset) {
    setThresholds({ a: preset.abcThresholds.a, b: preset.abcThresholds.b }, { x: preset.xyzThresholds.x, y: preset.xyzThresholds.y })
    setMaxStockWeeks(preset.maxStockWeeks)
  }

  function handleDeletePreset(id: string) {
    deletePreset(id)
    setPresets(loadPresets())
  }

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

      <div style={label}>Presets</div>
      <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
        <input
          value={presetName}
          onChange={e => setPresetName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSavePreset()}
          placeholder="Preset name…"
          style={{
            flex: 1, padding: '4px 7px', borderRadius: 5, fontSize: 11, fontFamily: 'inherit',
            border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)',
          }}
        />
        <button
          onClick={handleSavePreset}
          disabled={!presetName.trim()}
          style={{
            padding: '4px 8px', borderRadius: 5, border: 'none', fontSize: 10, fontFamily: 'inherit',
            background: presetName.trim() ? '#4f46e5' : 'var(--border)',
            color: presetName.trim() ? '#fff' : 'var(--muted)',
            cursor: presetName.trim() ? 'pointer' : 'default',
          }}>
          Save
        </button>
      </div>
      {presets.length === 0 && (
        <div style={{ fontSize: 10, color: 'var(--muted)', fontStyle: 'italic', marginBottom: 6 }}>No saved presets.</div>
      )}
      {presets.map(p => (
        <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 }}>
          <button
            onClick={() => handleLoadPreset(p)}
            title={`A≤${p.abcThresholds.a}% B≤${p.abcThresholds.b}% · X≤${p.xyzThresholds.x}% Y≤${p.xyzThresholds.y}% · ${p.maxStockWeeks}wk`}
            style={{
              flex: 1, textAlign: 'left', padding: '4px 8px', borderRadius: 5, fontSize: 11,
              fontFamily: 'inherit', border: '1px solid var(--border)', background: 'var(--surface2)',
              color: 'var(--text)', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
            {p.name}
          </button>
          <button
            onClick={() => handleDeletePreset(p.id)}
            style={{
              padding: '4px 6px', borderRadius: 5, border: '1px solid var(--border)',
              background: 'transparent', color: '#ef4444', fontSize: 10, cursor: 'pointer', fontFamily: 'inherit',
            }}>
            ✕
          </button>
        </div>
      ))}

      <button
        onClick={() => { setThresholds({ a: 80, b: 95 }, { x: 30, y: 60 }); setMaxStockWeeks(3) }}
        style={{ marginTop: 14, width: '100%', padding: '6px', borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', color: 'var(--muted)', fontSize: 10, cursor: 'pointer', fontFamily: 'inherit' }}>
        Reset to defaults
      </button>
    </div>
  )
}
