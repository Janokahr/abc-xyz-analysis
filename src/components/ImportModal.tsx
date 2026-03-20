import { useState, useRef } from 'react'
import Papa from 'papaparse'
import { useStore } from '../store/useStore'
import type { RawSKU } from '../lib/types'
import type { WolfAggregated, WeekMap, SKUMeta } from '../lib/wolfImport'
import { toRawSKUs } from '../lib/wolfImport'

function parseNum(v: string | undefined): number {
  if (!v) return 0
  return parseFloat(v.replace(/[\s\x00]/g, '').replace(',', '.')) || 0
}

function isWolfFormat(headers: string[]): boolean {
  const h = new Set(headers.map(s => s.toLowerCase().trim()))
  return h.has('itemid') && h.has('yearweek') && h.has('sourcetype')
}

// Generic simple CSV (name, revenue, avgDemand, cov)
function parseGenericRows(rows: Record<string, unknown>[]): RawSKU[] {
  return rows.map((r, i) => {
    const name = String(r.name ?? r.sku ?? r.SKU ?? r.Name ?? r.ItemId ?? `SKU-${i}`)
    const revenue = parseFloat(String(r.revenue ?? r.Revenue ?? r.sales ?? 0))
    const avgDemand = parseFloat(String(r.avgDemand ?? r.avg_demand ?? r.demand ?? 0))
    const cov = parseFloat(String(r.cov ?? r.CoV ?? r.variability ?? r.cv ?? 0))
    if (isNaN(revenue) || isNaN(cov)) throw new Error(`Row ${i + 1}: invalid revenue or cov`)
    return { name, revenue, avgDemand, cov }
  })
}

const TEMPLATE = 'name,revenue,avgDemand,cov\nSKU-001,50000,120,25\nSKU-002,30000,80,55\n'
const PERIOD_OPTS = [
  { label: 'All weeks', weeks: 0 },
  { label: '3 months', weeks: 13 },
  { label: '6 months', weeks: 26 },
  { label: '12 months', weeks: 52 },
]

interface Props { onClose: () => void }

export function ImportModal({ onClose }: Props) {
  const loadSKUs = useStore(s => s.loadSKUs)
  const loadWolfData = useStore(s => s.loadWolfData)
  const loadDemo = useStore(s => s.loadDemo)

  const [mode, setMode] = useState<'csv' | 'json'>('csv')
  const [preview, setPreview] = useState<RawSKU[] | null>(null)
  const [error, setError] = useState('')
  const [jsonText, setJsonText] = useState('')
  const [dragging, setDragging] = useState(false)
  const [periodWeeks, setPeriodWeeks] = useState(52)
  const [isWolf, setIsWolf] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [rowCount, setRowCount] = useState(0)

  // Store aggregated data — small, not raw rows
  const wolfAgg = useRef<WolfAggregated | null>(null)
  const rowCountRef = useRef(0)
  const fileRef = useRef<HTMLInputElement>(null)

  function handleFile(file: File) {
    setError('')
    setPreview(null)
    setIsWolf(false)
    setParsing(true)
    setRowCount(0)
    wolfAgg.current = null
    rowCountRef.current = 0

    // Streaming parse — never loads full file into memory
    let detectedWolf = false
    let headers: string[] = []
    const skuWeeks: Record<string, WeekMap> = {}
    const skuMeta: Record<string, SKUMeta> = {}
    const allWeeksSet = new Set<string>()
    const genericRows: Record<string, string>[] = []

    Papa.parse<Record<string, string>>(file, {
      header: true,
      delimiter: ';',
      encoding: 'windows-1252',
      skipEmptyLines: true,

      step: (result, parser) => {
        const row = result.data

        // Detect format on first row
        if (headers.length === 0) {
          headers = Object.keys(row)
          detectedWolf = isWolfFormat(headers)
        }

        rowCountRef.current++
        if (rowCountRef.current % 20000 === 0) {
          setRowCount(rowCountRef.current)
        }

        if (detectedWolf) {
          const id = (row.ItemId ?? '').trim().replace(/\x00/g, '')
          const week = (row.YearWeek ?? '').trim()
          const src = (row.SourceType ?? '').trim()
          if (!id || !week) return

          const co = (row.CompanyName ?? '').replace(/\x00/g, '').trim()
          const ct = (row.CustType ?? '').replace(/\x00/g, '').trim()

          allWeeksSet.add(week)
          if (!skuWeeks[id]) skuWeeks[id] = {}
          if (!skuWeeks[id][week]) skuWeeks[id][week] = { ordQty: 0, salQty: 0, revenue: 0, revDetail: {} }

          if (src === 'Orders') {
            skuWeeks[id][week].ordQty += parseNum(row.QtyOrdered)
          } else if (src === 'Sales') {
            const rev = parseNum(row.LineamontMstFinancial)
            skuWeeks[id][week].salQty += parseNum(row.QtyFinancial)
            skuWeeks[id][week].revenue += rev
            // Store per-(company|custType) revenue for filter-aware re-classification
            if (co && ct) {
              const key = `${co}|${ct}`
              skuWeeks[id][week].revDetail[key] = (skuWeeks[id][week].revDetail[key] ?? 0) + rev
            }
          }
          if (!skuMeta[id]) {
            skuMeta[id] = {
              name: (row.ItemName ?? id).replace(/\x00/g, ''),
              brand: (row.Brnd ?? '').replace(/\x00/g, '').trim(),
              byFirst: (row.ByFirst ?? '').replace(/\x00/g, '').trim(),
              companies: new Set(),
              custTypes: new Set(),
            }
          }
          if (co) skuMeta[id].companies.add(co)
          // Collect custTypes only from Sales rows so the filter reflects revenue-generating CustTypes
          if (src === 'Sales' && ct) skuMeta[id].custTypes.add(ct)
        } else {
          // Only keep first 50k rows for generic format
          if (genericRows.length < 50000) genericRows.push(row)
          else parser.abort()
        }
      },

      complete: () => {
        setParsing(false)
        setRowCount(rowCountRef.current)
        try {
          if (detectedWolf) {
            const allWeeks = Array.from(allWeeksSet).sort((a, b) => Number(b) - Number(a))
            const agg: WolfAggregated = { skuWeeks, skuMeta, allWeeks }
            wolfAgg.current = agg
            setIsWolf(true)
            setPreview(toRawSKUs(agg, periodWeeks))
          } else {
            setIsWolf(false)
            setPreview(parseGenericRows(genericRows as unknown as Record<string, unknown>[]))
          }
        } catch (ex) {
          setError(String(ex))
        }
      },

      error: (ex: Error) => {
        setParsing(false)
        setError(ex.message)
      },
    })
  }

  function handlePeriodChange(weeks: number) {
    setPeriodWeeks(weeks)
    if (wolfAgg.current) {
      setPreview(toRawSKUs(wolfAgg.current, weeks))
    }
  }

  function handleJSON() {
    try {
      const data = JSON.parse(jsonText)
      if (!Array.isArray(data)) throw new Error('Expected a JSON array')
      setPreview(parseGenericRows(data))
      setError('')
    } catch (e) {
      setError(String(e))
    }
  }

  function confirm() {
    if (!preview) return
    if (wolfAgg.current && isWolf) {
      loadWolfData(wolfAgg.current, periodWeeks)
    } else {
      loadSKUs(preview)
    }
    onClose()
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      onClick={onClose}>
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, width: 560, maxHeight: '85vh', overflow: 'auto', padding: 28 }}
        onClick={e => e.stopPropagation()}>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>Import SKU Data</div>
            <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>Wolf Group export or generic CSV/JSON</div>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 18 }}>✕</button>
        </div>

        {/* Mode tabs */}
        <div style={{ display: 'flex', marginBottom: 20, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
          {(['csv', 'json'] as const).map(m => (
            <button key={m} onClick={() => setMode(m)}
              style={{ flex: 1, padding: '8px', border: 'none', background: mode === m ? 'rgba(99,102,241,0.2)' : 'transparent', color: mode === m ? '#818cf8' : 'var(--muted)', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', fontWeight: mode === m ? 700 : 400 }}>
              {m.toUpperCase()}
            </button>
          ))}
        </div>

        {mode === 'csv' && !preview && !parsing && (
          <div
            onDragOver={e => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]) }}
            onClick={() => fileRef.current?.click()}
            style={{ border: `2px dashed ${dragging ? '#818cf8' : 'var(--border)'}`, borderRadius: 10, padding: 32, textAlign: 'center', cursor: 'pointer', color: 'var(--muted)', fontSize: 12, marginBottom: 12 }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>📂</div>
            <div>Drop CSV here or <span style={{ color: '#818cf8' }}>click to browse</span></div>
            <div style={{ fontSize: 10, marginTop: 6 }}>Wolf Group export (semicolon · windows-1252) or generic CSV</div>
            <input ref={fileRef} type="file" accept=".csv,.txt" style={{ display: 'none' }} onChange={e => { if (e.target.files?.[0]) handleFile(e.target.files[0]) }} />
          </div>
        )}

        {/* Parsing progress */}
        {parsing && (
          <div style={{ textAlign: 'center', padding: 32, color: 'var(--muted)' }}>
            <div style={{ fontSize: 24, marginBottom: 12 }}>⏳</div>
            <div style={{ fontSize: 13, color: 'var(--text)', marginBottom: 6 }}>Parsing CSV…</div>
            <div style={{ fontSize: 11 }}>{rowCount.toLocaleString()} rows processed</div>
            <div style={{ marginTop: 12, height: 3, background: 'var(--border)', borderRadius: 2, overflow: 'hidden' }}>
              <div style={{ height: '100%', background: '#818cf8', borderRadius: 2, width: '60%', animation: 'pulse 1.5s ease-in-out infinite' }} />
            </div>
          </div>
        )}

        {mode === 'json' && !preview && (
          <div style={{ marginBottom: 12 }}>
            <textarea value={jsonText} onChange={e => setJsonText(e.target.value)}
              placeholder='[{"name":"SKU-001","revenue":50000,"avgDemand":120,"cov":25}]'
              style={{ width: '100%', height: 150, padding: 10, borderRadius: 7, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 11, fontFamily: 'monospace', resize: 'vertical', boxSizing: 'border-box' }} />
            <button onClick={handleJSON}
              style={{ marginTop: 8, padding: '8px 16px', borderRadius: 7, border: '1px solid rgba(99,102,241,0.4)', background: 'rgba(99,102,241,0.15)', color: '#818cf8', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
              Parse JSON
            </button>
          </div>
        )}

        {error && <div style={{ padding: '8px 12px', background: '#ef444422', border: '1px solid #ef444466', borderRadius: 6, fontSize: 11, color: '#ef4444', marginBottom: 12 }}>{error}</div>}

        {/* Wolf Group period selector */}
        {isWolf && preview && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, padding: '10px 14px', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: '#818cf8', fontWeight: 700 }}>Wolf Group ✓</span>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>{rowCount.toLocaleString()} rows →</span>
            <span style={{ fontSize: 11, color: 'var(--muted)', flex: 1 }}>Period:</span>
            {PERIOD_OPTS.map(opt => (
              <button key={opt.weeks} onClick={() => handlePeriodChange(opt.weeks)}
                style={{ padding: '4px 9px', borderRadius: 5, border: '1px solid var(--border)', background: periodWeeks === opt.weeks ? 'rgba(99,102,241,0.25)' : 'transparent', color: periodWeeks === opt.weeks ? '#818cf8' : 'var(--muted)', fontSize: 10, cursor: 'pointer', fontFamily: 'inherit', fontWeight: periodWeeks === opt.weeks ? 700 : 400 }}>
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* Preview table */}
        {preview && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, color: '#22c55e' }}>✓ {preview.length} SKUs ready</span>
              <button onClick={() => { setPreview(null); wolfAgg.current = null; setIsWolf(false) }}
                style={{ fontSize: 10, color: 'var(--muted)', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
                ← Change file
              </button>
            </div>
            <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 6 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                <thead>
                  <tr style={{ background: 'var(--surface2)' }}>
                    {['SKU', 'Revenue', 'Avg Dem/wk', 'CoV %'].map(h => (
                      <th key={h} style={{ padding: '7px 10px', textAlign: 'left', color: 'var(--muted)', fontWeight: 700, fontSize: 10 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...preview].sort((a, b) => b.revenue - a.revenue).slice(0, 6).map((r, i) => (
                    <tr key={i}>
                      <td style={{ padding: '6px 10px', color: 'var(--text)', borderTop: '1px solid var(--border)', fontWeight: 600 }}>{r.name}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text)', borderTop: '1px solid var(--border)' }}>{r.revenue.toLocaleString()}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text)', borderTop: '1px solid var(--border)' }}>{r.avgDemand}</td>
                      <td style={{ padding: '6px 10px', borderTop: '1px solid var(--border)', color: r.cov > 60 ? '#ef4444' : r.cov > 30 ? '#f59e0b' : '#22c55e' }}>{r.cov}%</td>
                    </tr>
                  ))}
                  {preview.length > 6 && (
                    <tr><td colSpan={4} style={{ padding: '6px 10px', color: 'var(--muted)', borderTop: '1px solid var(--border)', textAlign: 'center' }}>…and {preview.length - 6} more SKUs</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
          <button onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' })); a.download = 'sku-template.csv'; a.click() }}
            style={{ padding: '8px 14px', borderRadius: 7, border: '1px solid var(--border)', background: 'transparent', color: 'var(--muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>
            ⬇ Template CSV
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => { loadDemo(); onClose() }}
              style={{ padding: '8px 14px', borderRadius: 7, border: '1px solid var(--border)', background: 'transparent', color: 'var(--muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>
              Demo data
            </button>
            {preview && (
              <button onClick={confirm}
                style={{ padding: '8px 18px', borderRadius: 7, border: 'none', background: '#4f46e5', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                Load {preview.length} SKUs →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
