import { useState } from 'react'
import type { BestFitResult } from '../lib/forecast'
import {
  type WeekAdjustment, type ForecastVersion,
  loadUserName, saveUserName, loadVersions, saveVersion, deleteVersion, exportVersionsCSV,
} from '../lib/forecastVersions'

export interface ForecastEditorProps {
  skuId: string
  result: BestFitResult
  forecastWeekLabels: string[]   // YYYYWW codes; length === result.horizon
  onSave?: () => void            // called after a version is successfully saved
}

// ── helpers ────────────────────────────────────────────────────────────────
function fmt(n: number) { return Math.round(n).toLocaleString() }
function fmtTs(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}
function downloadText(filename: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  a.download = filename
  a.click()
}
function initRows(result: BestFitResult, labels: string[]): WeekAdjustment[] {
  return result.best.forecast.map((v, i) => ({
    weekLabel: labels[i] ?? `F+${i + 1}`,
    proposed: Math.round(v),
    adjusted: Math.round(v),
    comment: '',
  }))
}

// ── Sub-components ─────────────────────────────────────────────────────────

function VersionCard({
  version, onDelete,
}: { version: ForecastVersion; onDelete: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const changed = version.weeks.filter(w => w.adjusted !== w.proposed)

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 7, overflow: 'hidden', marginBottom: 6 }}>
      {/* Header row */}
      <div
        onClick={() => setExpanded(e => !e)}
        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', cursor: 'pointer', background: 'var(--surface2)', userSelect: 'none' }}>
        <span style={{ fontSize: 10, color: 'var(--muted)', flexShrink: 0 }}>{fmtTs(version.savedAt)}</span>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text)', flexShrink: 0 }}>{version.user || '—'}</span>
        <span style={{ fontSize: 11, color: 'var(--accent)', flexShrink: 0 }}>{version.modelName}</span>
        {changed.length > 0 && (
          <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 9, background: '#f59e0b22', color: '#f59e0b', flexShrink: 0 }}>
            {changed.length} adj
          </span>
        )}
        <span style={{ flex: 1, fontSize: 11, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {version.overallComment}
        </span>
        <span style={{ fontSize: 9, color: 'var(--muted)' }}>{expanded ? '▲' : '▼'}</span>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div style={{ padding: '8px 10px', borderTop: '1px solid var(--border)' }}>
          {version.overallComment && (
            <div style={{ fontSize: 11, color: 'var(--text)', marginBottom: 8, fontStyle: 'italic' }}>
              "{version.overallComment}"
            </div>
          )}

          {/* Adjusted weeks */}
          {changed.length > 0 && (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginBottom: 8 }}>
              <thead>
                <tr style={{ background: 'var(--surface)' }}>
                  {['Week', 'Proposed', 'Adjusted', 'Δ', 'Comment'].map(h => (
                    <th key={h} style={{ padding: '4px 8px', textAlign: 'left', color: 'var(--muted)', fontWeight: 700, fontSize: 10, borderBottom: '1px solid var(--border)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {changed.map(w => (
                  <tr key={w.weekLabel}>
                    <td style={{ padding: '3px 8px', color: 'var(--text)', borderBottom: '1px solid var(--border)' }}>{w.weekLabel}</td>
                    <td style={{ padding: '3px 8px', color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>{fmt(w.proposed)}</td>
                    <td style={{ padding: '3px 8px', fontWeight: 700, color: 'var(--text)', borderBottom: '1px solid var(--border)' }}>{fmt(w.adjusted)}</td>
                    <td style={{ padding: '3px 8px', color: w.adjusted > w.proposed ? '#22c55e' : '#ef4444', fontWeight: 700, borderBottom: '1px solid var(--border)' }}>
                      {w.adjusted > w.proposed ? '+' : ''}{fmt(w.adjusted - w.proposed)}
                    </td>
                    <td style={{ padding: '3px 8px', color: 'var(--muted)', borderBottom: '1px solid var(--border)', fontStyle: 'italic' }}>{w.comment}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {changed.length === 0 && (
            <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>No adjustments — model forecast accepted as-is.</div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => downloadText(`${version.skuId}_${version.savedAt.slice(0, 10)}.csv`, exportVersionsCSV(version.skuId))}
              style={btnStyle('ghost')}>⬇ Export SKU CSV</button>
            <button
              onClick={() => { if (confirm('Delete this version?')) onDelete() }}
              style={btnStyle('danger')}>✕ Delete</button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Shared button style helper ─────────────────────────────────────────────
function btnStyle(variant: 'primary' | 'ghost' | 'danger'): React.CSSProperties {
  const base: React.CSSProperties = {
    padding: '6px 12px', borderRadius: 6, fontSize: 11,
    cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600,
  }
  if (variant === 'primary') return { ...base, background: '#4f46e5', color: '#fff', border: 'none' }
  if (variant === 'danger')  return { ...base, background: 'transparent', border: '1px solid #ef444466', color: '#ef4444' }
  return { ...base, background: 'transparent', border: '1px solid var(--border)', color: 'var(--muted)' }
}

// ── Main ForecastEditor ───────────────────────────────────────────────────
// NOTE: mount with key={skuId} in parent so state resets on SKU change automatically.

export function ForecastEditor({ skuId, result, forecastWeekLabels, onSave }: ForecastEditorProps) {
  const [rows, setRows] = useState<WeekAdjustment[]>(() => initRows(result, forecastWeekLabels))
  const [overallComment, setOverallComment] = useState('')
  const [user, setUser] = useState(() => loadUserName())
  const [versions, setVersions] = useState<ForecastVersion[]>(() => loadVersions(skuId))
  const [touched, setTouched] = useState(false)
  const [saveMsg, setSaveMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [showHistory, setShowHistory] = useState(versions.length > 0)
  const [bulkPct, setBulkPct] = useState('')
  const [bulkComment, setBulkComment] = useState('')
  const [bulkError, setBulkError] = useState<string | null>(null)

  const anyChanged = rows.some(r => r.adjusted !== r.proposed)
  const totalProposed = rows.reduce((s, r) => s + r.proposed, 0)
  const totalAdjusted = rows.reduce((s, r) => s + r.adjusted, 0)

  // ── row handlers ────────────────────────────────────────────────────────
  function updateAdjusted(idx: number, raw: string) {
    const val = Math.max(0, Math.round(parseFloat(raw) || 0))
    setRows(prev => prev.map((r, i) => i === idx ? { ...r, adjusted: val } : r))
  }
  function updateComment(idx: number, text: string) {
    setRows(prev => prev.map((r, i) => i === idx ? { ...r, comment: text } : r))
  }

  // ── validation ──────────────────────────────────────────────────────────
  function validate(): string | null {
    if (!user.trim()) return 'Enter your name before saving.'
    if (!overallComment.trim()) return 'Overall comment is required.'
    const missing = rows.filter(r => r.adjusted !== r.proposed && !r.comment.trim())
    if (missing.length > 0)
      return `Comment required for: ${missing.map(r => r.weekLabel).join(', ')}`
    return null
  }

  // ── save ────────────────────────────────────────────────────────────────
  function handleSave() {
    setTouched(true)
    const err = validate()
    if (err) { setSaveMsg({ type: 'err', text: err }); return }

    const version: ForecastVersion = {
      id: crypto.randomUUID(),
      skuId,
      savedAt: new Date().toISOString(),
      user: user.trim(),
      modelName: result.best.name,
      mape: result.best.mape,
      horizon: result.horizon,
      weeks: rows.map(r => ({ ...r })),
      overallComment: overallComment.trim(),
    }

    saveUserName(user.trim())
    saveVersion(version)
    const updated = loadVersions(skuId)
    setVersions(updated)
    onSave?.()
    setOverallComment('')
    setSaveMsg({ type: 'ok', text: `Version saved — ${new Date().toLocaleTimeString()}` })
    setShowHistory(true)
    setTimeout(() => setSaveMsg(null), 4000)
  }

  // ── delete ──────────────────────────────────────────────────────────────
  function handleDelete(id: string) {
    deleteVersion(skuId, id)
    setVersions(loadVersions(skuId))
  }

  // ── reset ──────────────────────────────────────────────────────────────
  function handleReset() {
    setRows(initRows(result, forecastWeekLabels))
    setTouched(false)
    setSaveMsg(null)
  }

  const needsComment = (r: WeekAdjustment) => r.adjusted !== r.proposed && !r.comment.trim()

  // ── bulk adjust ─────────────────────────────────────────────────────────
  function handleBulkApply() {
    const pct = parseFloat(bulkPct)
    if (isNaN(pct)) { setBulkError('Enter a valid number.'); return }
    if (pct < -100) { setBulkError('Cannot reduce by more than 100%.'); return }
    if (!bulkComment.trim()) { setBulkError('Comment is required.'); return }
    setBulkError(null)
    const multiplier = 1 + pct / 100
    setRows(prev => prev.map(r => ({
      ...r,
      adjusted: Math.max(0, Math.round(r.proposed * multiplier)),
      comment: bulkComment.trim(),
    })))
  }

  // ── render ──────────────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>

      {/* Section header + user field */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
          Forecast Adjustment
        </span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
          <label style={{ fontSize: 10, color: 'var(--muted)' }}>User</label>
          <input
            value={user}
            onChange={e => setUser(e.target.value)}
            placeholder="Your name…"
            style={{
              padding: '4px 8px', borderRadius: 5, fontSize: 11, fontFamily: 'inherit',
              border: `1px solid ${touched && !user.trim() ? '#ef4444' : 'var(--border)'}`,
              background: 'var(--surface)', color: 'var(--text)', width: 130,
            }}
          />
        </div>
      </div>

      {/* Totals badge */}
      {anyChanged && (
        <div style={{ display: 'flex', gap: 8, fontSize: 11 }}>
          <span style={{ color: 'var(--muted)' }}>Total proposed: <b style={{ color: 'var(--text)' }}>{fmt(totalProposed)}</b></span>
          <span style={{ color: 'var(--muted)' }}>Adjusted: <b style={{ color: totalAdjusted > totalProposed ? '#22c55e' : totalAdjusted < totalProposed ? '#ef4444' : 'var(--text)' }}>{fmt(totalAdjusted)}</b></span>
          <span style={{ color: totalAdjusted > totalProposed ? '#22c55e' : '#ef4444' }}>
            ({totalAdjusted >= totalProposed ? '+' : ''}{fmt(totalAdjusted - totalProposed)})
          </span>
        </div>
      )}

      {/* Bulk adjustment bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', background: 'var(--surface2)', borderRadius: 7, border: '1px solid var(--border)', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>
          Bulk Adjust
        </span>
        <input
          type="number"
          value={bulkPct}
          onChange={e => { setBulkPct(e.target.value); setBulkError(null) }}
          placeholder="% e.g. +10 or -5"
          style={{
            width: 110, padding: '4px 7px', borderRadius: 5, fontSize: 11, fontFamily: 'inherit',
            border: `1px solid ${bulkError ? '#ef4444' : 'var(--border)'}`,
            background: 'var(--surface)', color: 'var(--text)',
          }}
        />
        <input
          type="text"
          value={bulkComment}
          onChange={e => { setBulkComment(e.target.value); setBulkError(null) }}
          placeholder="Comment (required)…"
          style={{
            flex: 1, minWidth: 120, padding: '4px 7px', borderRadius: 5, fontSize: 11, fontFamily: 'inherit',
            border: `1px solid ${bulkError ? '#ef4444' : 'var(--border)'}`,
            background: 'var(--surface)', color: 'var(--text)',
          }}
        />
        <button onClick={handleBulkApply} style={btnStyle('primary')}>Apply to all</button>
        {bulkError && <span style={{ fontSize: 10, color: '#ef4444', whiteSpace: 'nowrap' }}>{bulkError}</span>}
      </div>

      {/* Editable forecast table */}
      <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 7 }}>
        <table style={{ borderCollapse: 'collapse', fontSize: 11, minWidth: '100%' }}>
          <thead>
            <tr style={{ background: 'var(--surface2)' }}>
              {['Week', 'Proposed', 'Adjusted', 'Δ', 'Comment (required if changed)'].map(h => (
                <th key={h} style={{ padding: '6px 8px', textAlign: 'left', color: 'var(--muted)', fontWeight: 700, fontSize: 10, borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const changed = row.adjusted !== row.proposed
              const missing = touched && needsComment(row)
              const delta = row.adjusted - row.proposed
              return (
                <tr key={row.weekLabel} style={{ background: changed ? 'rgba(99,102,241,0.05)' : 'transparent' }}>
                  {/* Week */}
                  <td style={{ padding: '5px 8px', borderBottom: '1px solid var(--border)', color: 'var(--muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {row.weekLabel}
                  </td>
                  {/* Proposed */}
                  <td style={{ padding: '5px 8px', borderBottom: '1px solid var(--border)', color: 'var(--muted)', textAlign: 'right' }}>
                    {fmt(row.proposed)}
                  </td>
                  {/* Adjusted input */}
                  <td style={{ padding: '4px 6px', borderBottom: '1px solid var(--border)' }}>
                    <input
                      type="number" min={0} value={row.adjusted}
                      onChange={e => updateAdjusted(i, e.target.value)}
                      style={{
                        width: 72, padding: '3px 6px', borderRadius: 4, fontSize: 11, fontFamily: 'inherit',
                        border: `1px solid ${changed ? 'var(--accent)' : 'var(--border)'}`,
                        background: changed ? 'rgba(99,102,241,0.1)' : 'var(--surface)',
                        color: 'var(--text)', fontWeight: changed ? 700 : 400, textAlign: 'right',
                      }}
                    />
                  </td>
                  {/* Delta */}
                  <td style={{ padding: '5px 8px', borderBottom: '1px solid var(--border)', textAlign: 'right', fontWeight: 700, color: delta > 0 ? '#22c55e' : delta < 0 ? '#ef4444' : 'var(--muted)', whiteSpace: 'nowrap' }}>
                    {delta !== 0 ? (delta > 0 ? '+' : '') + fmt(delta) : '—'}
                  </td>
                  {/* Comment */}
                  <td style={{ padding: '4px 6px', borderBottom: '1px solid var(--border)' }}>
                    <input
                      type="text"
                      value={row.comment}
                      onChange={e => updateComment(i, e.target.value)}
                      placeholder={changed ? 'Required…' : ''}
                      disabled={!changed}
                      style={{
                        width: '100%', minWidth: 140, padding: '3px 6px', borderRadius: 4,
                        fontSize: 11, fontFamily: 'inherit',
                        border: `1px solid ${missing ? '#ef4444' : changed ? 'var(--accent)' : 'var(--border)'}`,
                        background: !changed ? 'transparent' : missing ? '#ef444411' : 'var(--surface)',
                        color: 'var(--text)', opacity: changed ? 1 : 0.3,
                      }}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Overall comment */}
      <div>
        <label style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
          Overall Comment <span style={{ color: '#ef4444' }}>*</span>
        </label>
        <textarea
          value={overallComment}
          onChange={e => setOverallComment(e.target.value)}
          placeholder="Reason for this forecast version…"
          rows={2}
          style={{
            width: '100%', padding: '6px 8px', borderRadius: 6, fontSize: 11,
            fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box',
            border: `1px solid ${touched && !overallComment.trim() ? '#ef4444' : 'var(--border)'}`,
            background: 'var(--surface)', color: 'var(--text)',
          }}
        />
      </div>

      {/* Action buttons + save message */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button onClick={handleSave} style={btnStyle('primary')}>💾 Save Version</button>
        {anyChanged && (
          <button onClick={handleReset} style={btnStyle('ghost')}>↺ Reset</button>
        )}
        {saveMsg && (
          <span style={{ fontSize: 11, color: saveMsg.type === 'ok' ? '#22c55e' : '#ef4444', fontWeight: 600 }}>
            {saveMsg.type === 'ok' ? '✓' : '✕'} {saveMsg.text}
          </span>
        )}
      </div>

      {/* Version history */}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
        <button
          onClick={() => setShowHistory(h => !h)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontSize: 11, fontWeight: 700, color: 'var(--muted)', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6 }}>
          {showHistory ? '▼' : '▶'} Version History
          <span style={{ padding: '1px 6px', borderRadius: 9, background: 'var(--surface2)', fontSize: 10, fontWeight: 400 }}>
            {versions.length}
          </span>
          {versions.length > 0 && (
            <span style={{ marginLeft: 4, fontWeight: 400, fontSize: 10, color: 'var(--muted)' }}>
              · last {fmtTs(versions[0].savedAt)}
            </span>
          )}
        </button>

        {showHistory && (
          <div style={{ marginTop: 8 }}>
            {versions.length === 0 ? (
              <div style={{ fontSize: 11, color: 'var(--muted)', fontStyle: 'italic' }}>No saved versions yet.</div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
                  <button
                    onClick={() => downloadText(`${skuId}_forecast_history.csv`, exportVersionsCSV(skuId))}
                    style={btnStyle('ghost')}>
                    ⬇ Export all versions CSV
                  </button>
                </div>
                {versions.map(v => (
                  <VersionCard key={v.id} version={v} onDelete={() => handleDelete(v.id)} />
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
