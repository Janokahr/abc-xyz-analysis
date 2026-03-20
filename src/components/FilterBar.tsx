import { useMemo, useState, useRef, useEffect } from 'react'
import { useStore } from '../store/useStore'

// ── Multi-select dropdown ──────────────────────────────────────────────────
function MultiSelect({ label, options, value, onChange }: {
  label: string
  options: string[]
  value: string[]
  onChange: (v: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const allSelected = value.length === 0
  const displayLabel = allSelected ? 'All' : value.length === 1 ? value[0] : `${value.length} selected`
  const active = !allSelected

  function toggle(opt: string) {
    onChange(value.includes(opt) ? value.filter(v => v !== opt) : [...value, opt])
  }

  if (options.length === 0) return null

  return (
    <div ref={ref} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{label}</span>
      <button onClick={() => setOpen(o => !o)} style={{
        display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 6,
        border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
        background: active ? 'var(--accent-muted)' : 'var(--surface2)',
        color: active ? 'var(--accent)' : 'var(--muted)',
        fontSize: 11, cursor: 'pointer', fontFamily: 'inherit', fontWeight: active ? 700 : 400,
        minWidth: 90, justifyContent: 'space-between', whiteSpace: 'nowrap',
      }}>
        <span>{displayLabel}</span>
        <span style={{ fontSize: 8, opacity: 0.7 }}>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 300,
          background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8,
          padding: '6px 4px', minWidth: 180, maxHeight: 260, overflowY: 'auto',
          boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
        }}>
          {/* All option */}
          <div onClick={() => onChange([])} style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px',
            cursor: 'pointer', borderRadius: 5, fontSize: 11, color: 'var(--text)',
            background: allSelected ? 'var(--accent-muted)' : 'transparent',
            fontWeight: 600, borderBottom: '1px solid var(--border)', marginBottom: 3,
          }}>
            <Checkbox checked={allSelected} /> All
          </div>
          {options.map(opt => {
            const checked = value.includes(opt)
            return (
              <div key={opt} onClick={() => toggle(opt)} style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '5px 10px',
                cursor: 'pointer', borderRadius: 5, fontSize: 11, color: 'var(--text)',
                background: checked ? 'var(--accent-muted)' : 'transparent',
              }}>
                <Checkbox checked={checked} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{opt}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Checkbox({ checked }: { checked: boolean }) {
  return (
    <span style={{
      width: 13, height: 13, border: `2px solid ${checked ? 'var(--accent)' : 'var(--border)'}`,
      borderRadius: 3, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      background: checked ? 'var(--accent)' : 'transparent', flexShrink: 0,
    }}>
      {checked && <span style={{ color: '#fff', fontSize: 8, lineHeight: 1 }}>✓</span>}
    </span>
  )
}

// ── ABC / XYZ pill selectors ───────────────────────────────────────────────
function PillSelect<T extends string>({ label, options, value, onChange, colors }: {
  label: string
  options: T[]
  value: T
  onChange: (v: T) => void
  colors?: Record<string, string>
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</span>
      <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
        {options.map(opt => {
          const active = value === opt
          const color = colors?.[opt] ?? 'var(--accent)'
          return (
            <button key={opt} onClick={() => onChange(opt)} style={{
              padding: '5px 9px', border: 'none', fontFamily: 'inherit',
              background: active ? (colors ? color + '22' : 'var(--accent-muted)') : 'var(--surface2)',
              color: active ? (colors?.[opt] ?? 'var(--accent)') : 'var(--muted)',
              fontSize: 11, fontWeight: active ? 700 : 400, cursor: 'pointer',
              borderRight: '1px solid var(--border)',
            }}>
              {opt}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── FilterBar ──────────────────────────────────────────────────────────────
export function FilterBar() {
  const classified = useStore(s => s.classified)
  // Use rawSKUs for filter options so dropdowns always show all choices
  // even after company/custType filters narrow down `classified`.
  const rawSKUs = useStore(s => s.rawSKUs)
  const filterABC = useStore(s => s.filterABC)
  const filterXYZ = useStore(s => s.filterXYZ)
  const filterBrand = useStore(s => s.filterBrand)
  const filterByFirst = useStore(s => s.filterByFirst)
  const filterCompany = useStore(s => s.filterCompany)
  const filterCustType = useStore(s => s.filterCustType)
  const filteredSKUs = useStore(s => s.filteredSKUs)
  const setFilterABC = useStore(s => s.setFilterABC)
  const setFilterXYZ = useStore(s => s.setFilterXYZ)
  const setFilterBrand = useStore(s => s.setFilterBrand)
  const setFilterByFirst = useStore(s => s.setFilterByFirst)
  const setFilterCompany = useStore(s => s.setFilterCompany)
  const setFilterCustType = useStore(s => s.setFilterCustType)
  const resetFilters = useStore(s => s.resetFilters)

  const brandOpts = useMemo(() => [...new Set(rawSKUs.map(s => s.brand).filter(Boolean) as string[])].sort(), [rawSKUs])
  const byFirstOpts = useMemo(() => [...new Set(rawSKUs.map(s => s.byFirst).filter(Boolean) as string[])].sort(), [rawSKUs])
  const companyOpts = useMemo(() => {
    const s = new Set<string>()
    rawSKUs.forEach(sku => sku.companies?.forEach(c => s.add(c)))
    return [...s].sort()
  }, [rawSKUs])

  const custTypeOpts = useMemo(() => {
    const s = new Set<string>()
    rawSKUs.forEach(sku => sku.custTypes?.forEach(c => s.add(c)))
    return [...s].sort()
  }, [rawSKUs])

  const hasFilters = filterABC !== 'ALL' || filterXYZ !== 'ALL' ||
    filterBrand.length > 0 || filterByFirst.length > 0 || filterCompany.length > 0 || filterCustType.length > 0

  const ABC_COLORS = { ALL: 'var(--muted)', A: '#f59e0b', B: '#6366f1', C: '#64748b' }
  const XYZ_COLORS = { ALL: 'var(--muted)', X: '#22c55e', Y: '#f59e0b', Z: '#ef4444' }

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12, padding: '8px 20px',
      borderBottom: '1px solid var(--border)', background: 'var(--surface)',
      flexWrap: 'wrap',
    }}>
      <PillSelect label="ABC" options={['ALL', 'A', 'B', 'C'] as const} value={filterABC} onChange={setFilterABC} colors={ABC_COLORS} />
      <PillSelect label="XYZ" options={['ALL', 'X', 'Y', 'Z'] as const} value={filterXYZ} onChange={setFilterXYZ} colors={XYZ_COLORS} />

      {brandOpts.length > 0 && (
        <MultiSelect label="Brand" options={brandOpts} value={filterBrand} onChange={setFilterBrand} />
      )}
      {byFirstOpts.length > 0 && (
        <MultiSelect label="By First" options={byFirstOpts} value={filterByFirst} onChange={setFilterByFirst} />
      )}
      {companyOpts.length > 0 && (
        <MultiSelect label="Company" options={companyOpts} value={filterCompany} onChange={setFilterCompany} />
      )}
      {custTypeOpts.length > 0 && (
        <MultiSelect label="Cust Type" options={custTypeOpts} value={filterCustType} onChange={setFilterCustType} />
      )}

      <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
        {filteredSKUs.length} / {classified.length} SKUs
      </span>

      {hasFilters && (
        <button onClick={resetFilters} style={{
          padding: '4px 10px', borderRadius: 5, border: '1px solid var(--border)',
          background: 'transparent', color: 'var(--muted)', fontSize: 10,
          cursor: 'pointer', fontFamily: 'inherit',
        }}>
          ✕ Clear
        </button>
      )}
    </div>
  )
}
