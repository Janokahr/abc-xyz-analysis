import { useState, useMemo } from 'react'
import {
  type ForecastVersion,
  loadAllVersions, deleteVersion, exportAllVersionsCSV,
} from '../lib/forecastVersions'

// ── helpers ────────────────────────────────────────────────────────────────
function fmt(n: number) { return Math.round(n).toLocaleString() }
function fmtTs(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}
function fmtMape(n: number) { return n >= 999 ? 'N/A' : `${n.toFixed(1)}%` }
function downloadText(filename: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  a.download = filename
  a.click()
}

// ── Expanded version detail ────────────────────────────────────────────────
function VersionDetail({ version }: { version: ForecastVersion }) {
  const changed = version.weeks.filter(w => w.adjusted !== w.proposed)
  const unchanged = version.weeks.filter(w => w.adjusted === w.proposed)

  return (
    <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border)', background: 'var(--surface2)' }}>
      {/* Metadata row */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 10, flexWrap: 'wrap' }}>
        {[
          { label: 'Model', value: version.modelName },
          { label: 'MAPE', value: fmtMape(version.mape) },
          { label: 'Horizon', value: `${version.horizon} wk` },
          { label: 'Adjusted', value: `${changed.length} / ${version.weeks.length} weeks` },
          { label: 'Total proposed', value: fmt(version.weeks.reduce((s, w) => s + w.proposed, 0)) },
          { label: 'Total adjusted', value: fmt(version.weeks.reduce((s, w) => s + w.adjusted, 0)) },
        ].map(k => (
          <div key={k.label}>
            <div style={{ fontSize: 9, color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 700 }}>{k.label}</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Overall comment */}
      {version.overallComment && (
        <div style={{ fontSize: 12, color: 'var(--text)', fontStyle: 'italic', marginBottom: 10,
          padding: '6px 10px', background: 'rgba(99,102,241,0.07)', borderRadius: 5,
          borderLeft: '3px solid var(--accent)' }}>
          "{version.overallComment}"
        </div>
      )}

      {/* Changed weeks table */}
      {changed.length > 0 && (
        <div style={{ marginBottom: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 4 }}>
            Adjusted weeks ({changed.length})
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', fontSize: 11, width: '100%' }}>
              <thead>
                <tr style={{ background: 'var(--surface)' }}>
                  {['Week', 'Proposed', 'Adjusted', 'Δ', 'Comment'].map(h => (
                    <th key={h} style={{ padding: '5px 10px', textAlign: 'left', color: 'var(--muted)', fontWeight: 700, fontSize: 10, borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {changed.map(w => {
                  const delta = w.adjusted - w.proposed
                  return (
                    <tr key={w.weekLabel}>
                      <td style={{ padding: '5px 10px', borderBottom: '1px solid var(--border)', fontWeight: 600, color: 'var(--text)' }}>{w.weekLabel}</td>
                      <td style={{ padding: '5px 10px', borderBottom: '1px solid var(--border)', color: 'var(--muted)', textAlign: 'right' }}>{fmt(w.proposed)}</td>
                      <td style={{ padding: '5px 10px', borderBottom: '1px solid var(--border)', fontWeight: 700, color: 'var(--text)', textAlign: 'right' }}>{fmt(w.adjusted)}</td>
                      <td style={{ padding: '5px 10px', borderBottom: '1px solid var(--border)', fontWeight: 700, textAlign: 'right', color: delta > 0 ? '#22c55e' : '#ef4444' }}>
                        {delta > 0 ? '+' : ''}{fmt(delta)}
                      </td>
                      <td style={{ padding: '5px 10px', borderBottom: '1px solid var(--border)', color: 'var(--muted)', fontStyle: 'italic' }}>{w.comment}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Unchanged weeks (collapsed summary) */}
      {unchanged.length > 0 && (
        <div style={{ fontSize: 11, color: 'var(--muted)' }}>
          {unchanged.length} week{unchanged.length > 1 ? 's' : ''} accepted as model-proposed:
          {' '}{unchanged.map(w => w.weekLabel).join(', ')}
        </div>
      )}
    </div>
  )
}

// ── Main ApprovedVersions view ────────────────────────────────────────────
export function ApprovedVersions() {
  const [versions, setVersions] = useState<ForecastVersion[]>(() => loadAllVersions())
  const [search, setSearch] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [sortCol, setSortCol] = useState<'savedAt' | 'skuId' | 'user' | 'mape'>('savedAt')
  const [sortAsc, setSortAsc] = useState(false)
  const [filterUser, setFilterUser] = useState('')

  function refresh() { setVersions(loadAllVersions()) }

  function handleDelete(v: ForecastVersion) {
    if (!confirm(`Delete version for ${v.skuId} saved at ${fmtTs(v.savedAt)}?`)) return
    deleteVersion(v.skuId, v.id)
    refresh()
    if (expandedId === v.id) setExpandedId(null)
  }

  function toggleSort(col: typeof sortCol) {
    if (sortCol === col) setSortAsc(a => !a)
    else { setSortCol(col); setSortAsc(false) }
  }

  // Unique users for quick filter
  const users = useMemo(() => [...new Set(versions.map(v => v.user).filter(Boolean))].sort(), [versions])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return versions
      .filter(v =>
        (!q || v.skuId.toLowerCase().includes(q) || v.overallComment.toLowerCase().includes(q)) &&
        (!filterUser || v.user === filterUser)
      )
      .sort((a, b) => {
        let cmp = 0
        if (sortCol === 'savedAt') cmp = a.savedAt.localeCompare(b.savedAt)
        if (sortCol === 'skuId')   cmp = a.skuId.localeCompare(b.skuId)
        if (sortCol === 'user')    cmp = a.user.localeCompare(b.user)
        if (sortCol === 'mape')    cmp = a.mape - b.mape
        return sortAsc ? cmp : -cmp
      })
  }, [versions, search, filterUser, sortCol, sortAsc])

  // Summary stats
  const totalChanged = filtered.reduce(
    (s, v) => s + v.weeks.filter(w => w.adjusted !== w.proposed).length, 0
  )

  const thStyle = (col: typeof sortCol): React.CSSProperties => ({
    padding: '9px 12px', textAlign: 'left', fontSize: 10, fontWeight: 700,
    textTransform: 'uppercase', letterSpacing: 0.5, cursor: 'pointer',
    color: sortCol === col ? 'var(--accent)' : 'var(--muted)',
    borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap', userSelect: 'none',
  })

  if (versions.length === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 300, gap: 10, color: 'var(--muted)' }}>
        <div style={{ fontSize: 32 }}>✓</div>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>No approved forecast versions yet</div>
        <div style={{ fontSize: 12 }}>Save a version from the Forecast tab to see it here.</div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>

      {/* Toolbar */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        {/* Search */}
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search SKU or comment…"
          style={{ padding: '6px 11px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 12, fontFamily: 'inherit', width: 200 }} />

        {/* User filter */}
        {users.length > 1 && (
          <select value={filterUser} onChange={e => setFilterUser(e.target.value)}
            style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 12, fontFamily: 'inherit' }}>
            <option value="">All users</option>
            {users.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        )}

        {/* Stats */}
        <span style={{ fontSize: 11, color: 'var(--muted)' }}>
          {filtered.length} version{filtered.length !== 1 ? 's' : ''}
          {' · '}{[...new Set(filtered.map(v => v.skuId))].length} SKUs
          {totalChanged > 0 && ` · ${totalChanged} week adj`}
        </span>

        {/* Actions */}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button onClick={refresh}
            style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>
            ↺ Refresh
          </button>
          <button onClick={() => downloadText(`approved_forecasts_${new Date().toISOString().slice(0, 10)}.csv`, exportAllVersionsCSV())}
            style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>
            ⬇ Export all CSV
          </button>
        </div>
      </div>

      {/* Table */}
      <div style={{ flex: 1, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead style={{ position: 'sticky', top: 0, background: 'var(--surface)', zIndex: 1 }}>
            <tr>
              <th style={thStyle('savedAt')} onClick={() => toggleSort('savedAt')}>
                Date {sortCol === 'savedAt' ? (sortAsc ? '↑' : '↓') : ''}
              </th>
              <th style={thStyle('skuId')} onClick={() => toggleSort('skuId')}>
                SKU {sortCol === 'skuId' ? (sortAsc ? '↑' : '↓') : ''}
              </th>
              <th style={thStyle('user')} onClick={() => toggleSort('user')}>
                User {sortCol === 'user' ? (sortAsc ? '↑' : '↓') : ''}
              </th>
              <th style={{ ...thStyle('mape'), cursor: 'default' }}>Model</th>
              <th style={thStyle('mape')} onClick={() => toggleSort('mape')}>
                MAPE {sortCol === 'mape' ? (sortAsc ? '↑' : '↓') : ''}
              </th>
              <th style={{ ...thStyle('mape'), cursor: 'default' }}>Adj / Total</th>
              <th style={{ ...thStyle('mape'), cursor: 'default', width: '100%' }}>Overall Comment</th>
              <th style={{ ...thStyle('mape'), cursor: 'default' }}></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((v, i) => {
              const isExpanded = expandedId === v.id
              const changed = v.weeks.filter(w => w.adjusted !== w.proposed).length
              const rowBg = isExpanded
                ? 'rgba(99,102,241,0.08)'
                : i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)'

              return (
                <>
                  <tr key={v.id}
                    onClick={() => setExpandedId(isExpanded ? null : v.id)}
                    style={{ background: rowBg, cursor: 'pointer', transition: 'background 0.1s' }}
                    onMouseEnter={e => { if (!isExpanded) e.currentTarget.style.background = 'rgba(99,102,241,0.05)' }}
                    onMouseLeave={e => { if (!isExpanded) e.currentTarget.style.background = i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>

                    {/* Date */}
                    <td style={{ padding: '8px 12px', borderBottom: isExpanded ? 'none' : '1px solid var(--border)', color: 'var(--muted)', whiteSpace: 'nowrap', fontSize: 11 }}>
                      {fmtTs(v.savedAt)}
                    </td>
                    {/* SKU */}
                    <td style={{ padding: '8px 12px', borderBottom: isExpanded ? 'none' : '1px solid var(--border)', fontWeight: 700, color: 'var(--text)', whiteSpace: 'nowrap' }}>
                      {v.skuId}
                    </td>
                    {/* User */}
                    <td style={{ padding: '8px 12px', borderBottom: isExpanded ? 'none' : '1px solid var(--border)', color: 'var(--text)', whiteSpace: 'nowrap' }}>
                      {v.user || <span style={{ color: 'var(--muted)', fontStyle: 'italic' }}>—</span>}
                    </td>
                    {/* Model */}
                    <td style={{ padding: '8px 12px', borderBottom: isExpanded ? 'none' : '1px solid var(--border)', color: 'var(--accent)', fontSize: 11, whiteSpace: 'nowrap' }}>
                      {v.modelName}
                    </td>
                    {/* MAPE */}
                    <td style={{ padding: '8px 12px', borderBottom: isExpanded ? 'none' : '1px solid var(--border)', color: v.mape < 20 ? '#22c55e' : v.mape < 50 ? '#f59e0b' : '#ef4444', whiteSpace: 'nowrap' }}>
                      {fmtMape(v.mape)}
                    </td>
                    {/* Adj / Total */}
                    <td style={{ padding: '8px 12px', borderBottom: isExpanded ? 'none' : '1px solid var(--border)', whiteSpace: 'nowrap' }}>
                      {changed > 0
                        ? <span style={{ padding: '2px 7px', borderRadius: 9, background: '#f59e0b22', color: '#f59e0b', fontWeight: 700, fontSize: 11 }}>{changed} adj</span>
                        : <span style={{ color: '#22c55e', fontSize: 11 }}>✓ as-model</span>}
                      <span style={{ color: 'var(--muted)', fontSize: 11, marginLeft: 4 }}>/ {v.horizon}wk</span>
                    </td>
                    {/* Comment */}
                    <td style={{ padding: '8px 12px', borderBottom: isExpanded ? 'none' : '1px solid var(--border)', color: 'var(--muted)', fontSize: 11, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {v.overallComment}
                    </td>
                    {/* Actions */}
                    <td style={{ padding: '8px 8px', borderBottom: isExpanded ? 'none' : '1px solid var(--border)', whiteSpace: 'nowrap' }}
                      onClick={e => e.stopPropagation()}>
                      <button
                        onClick={() => handleDelete(v)}
                        style={{ padding: '3px 8px', borderRadius: 4, border: '1px solid #ef444444', background: 'transparent', color: '#ef4444', fontSize: 10, cursor: 'pointer', fontFamily: 'inherit' }}>
                        ✕
                      </button>
                    </td>
                  </tr>

                  {/* Expanded detail row */}
                  {isExpanded && (
                    <tr key={`${v.id}_detail`}>
                      <td colSpan={8} style={{ borderBottom: '1px solid var(--border)', padding: 0 }}>
                        <VersionDetail version={v} />
                      </td>
                    </tr>
                  )}
                </>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
