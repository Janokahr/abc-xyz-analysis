import { useState, useMemo } from 'react'
import {
  useReactTable, getCoreRowModel, getSortedRowModel, getFilteredRowModel,
  getPaginationRowModel, createColumnHelper, flexRender,
  type SortingState,
} from '@tanstack/react-table'
import { useStore } from '../../store/useStore'
import type { ClassifiedSKU } from '../../lib/types'
import { useDebounce } from '../../hooks/useDebounce'
import Papa from 'papaparse'

const col = createColumnHelper<ClassifiedSKU>()

const STRATEGY_COLORS: Record<string, string> = {
  MTS: '#22c55e', MTO: '#f59e0b', Hybrid: '#a855f7', Discontinue: '#ef4444',
}

export function SKUTable() {
  const filteredSKUs = useStore(s => s.filteredSKUs)
  const setSelectedSKU = useStore(s => s.setSelectedSKU)
  const maxW = useStore(s => s.stockPolicy.maxStockWeeks)

  const [sorting, setSorting] = useState<SortingState>([{ id: 'revenue', desc: true }])
  const [globalFilter, setGlobalFilter] = useState('')
  const [capOnly, setCapOnly] = useState(false)
  const debouncedFilter = useDebounce(globalFilter, 200)

  const data = useMemo(() => capOnly ? filteredSKUs.filter(s => s.stockCapBreached) : filteredSKUs, [filteredSKUs, capOnly])

  const columns = useMemo(() => [
    col.accessor('name', { header: 'SKU', size: 130, cell: i => <span style={{ fontWeight: 600, color: 'var(--text)' }}>{i.getValue()}</span> }),
    col.accessor('abc', { header: 'ABC', size: 55, cell: i => {
      const c = { A: '#f59e0b', B: '#6366f1', C: '#64748b' }[i.getValue()] ?? '#64748b'
      return <span style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 700, background: c + '22', color: c }}>{i.getValue()}</span>
    }}),
    col.accessor('xyz', { header: 'XYZ', size: 55, cell: i => {
      const c = { X: '#22c55e', Y: '#f59e0b', Z: '#ef4444' }[i.getValue()] ?? '#64748b'
      return <span style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 700, background: c + '22', color: c }}>{i.getValue()}</span>
    }}),
    col.accessor('strategy', { header: 'Strategy', size: 110, cell: i => {
      const s = i.row.original
      const c = STRATEGY_COLORS[i.getValue()] ?? '#64748b'
      return (
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 700, background: c + '22', color: c }}>{i.getValue()}</span>
          {s.stockCapBreached && <span style={{ fontSize: 9, color: '#ef4444' }}>⚠cap</span>}
        </span>
      )
    }}),
    col.accessor('revenue', { header: 'Revenue', size: 100, cell: i => i.getValue().toLocaleString() }),
    col.accessor('avgDemand', { header: 'Avg Dem', size: 80, cell: i => `${i.getValue()}/wk` }),
    col.accessor('cov', { header: 'CoV %', size: 80, cell: i => {
      const v = i.getValue()
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span>{v}%</span>
          <div style={{ width: 36, height: 4, background: 'var(--border)', borderRadius: 2 }}>
            <div style={{ width: `${Math.min(100, v)}%`, height: '100%', background: v > 60 ? '#ef4444' : v > 30 ? '#f59e0b' : '#22c55e', borderRadius: 2 }} />
          </div>
        </div>
      )
    }}),
    col.accessor('recommendedStockWeeks', { header: 'Stock Wk', size: 80, cell: i => {
      const v = i.getValue()
      const s = i.row.original
      const color = s.stockCapBreached ? '#ef4444' : v >= maxW ? '#f59e0b' : 'var(--text)'
      return <span style={{ color }}>{v} wk</span>
    }}),
    col.accessor('safetyStockUnits', { header: 'Safety Units', size: 90, cell: i => i.getValue().toLocaleString() }),
    col.accessor('cumRevenuePct', { header: 'Cum Rev%', size: 80, cell: i => `${(i.getValue() * 100).toFixed(1)}%` }),
  ], [maxW])

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter: debouncedFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 25 } },
  })

  const exportCSV = () => {
    const csv = Papa.unparse(filteredSKUs.map(s => ({
      Name: s.name, ABC: s.abc, XYZ: s.xyz, Strategy: s.strategy,
      Revenue: s.revenue, AvgDemand: s.avgDemand, CoV: s.cov,
      RecommendedStockWk: s.recommendedStockWeeks, SafetyStockUnits: s.safetyStockUnits,
      CapBreached: s.stockCapBreached, Reason: s.strategyReason,
    })))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = 'sku-classification.csv'
    a.click()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Toolbar */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          value={globalFilter} onChange={e => setGlobalFilter(e.target.value)}
          placeholder="Search SKUs…"
          style={{ padding: '7px 12px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 12, fontFamily: 'inherit', width: 200 }}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--muted)', cursor: 'pointer' }}>
          <input type="checkbox" checked={capOnly} onChange={e => setCapOnly(e.target.checked)} />
          Cap breached only
        </label>
        <button onClick={exportCSV}
          style={{ marginLeft: 'auto', padding: '7px 14px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>
          ⬇ Export CSV
        </button>
      </div>

      {/* Table */}
      <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            {table.getHeaderGroups().map(hg => (
              <tr key={hg.id} style={{ background: 'var(--surface)' }}>
                {hg.headers.map(h => (
                  <th key={h.id}
                    onClick={h.column.getToggleSortingHandler()}
                    style={{ padding: '10px 12px', textAlign: 'left', fontSize: 10, color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, cursor: h.column.getCanSort() ? 'pointer' : 'default', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>
                    {flexRender(h.column.columnDef.header, h.getContext())}
                    {h.column.getIsSorted() === 'asc' ? ' ↑' : h.column.getIsSorted() === 'desc' ? ' ↓' : ''}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row, i) => (
              <tr key={row.id}
                onClick={() => setSelectedSKU(row.original)}
                style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)', cursor: 'pointer', transition: 'background 0.1s' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(99,102,241,0.08)')}
                onMouseLeave={e => (e.currentTarget.style.background = i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)')}>
                {row.getVisibleCells().map(cell => (
                  <td key={cell.id} style={{ padding: '9px 12px', borderBottom: '1px solid var(--border)', color: 'var(--text)' }}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11, color: 'var(--muted)' }}>
        <button onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}
          style={{ padding: '5px 10px', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--muted)', cursor: 'pointer', fontFamily: 'inherit' }}>←</button>
        <span>Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}</span>
        <button onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}
          style={{ padding: '5px 10px', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--muted)', cursor: 'pointer', fontFamily: 'inherit' }}>→</button>
        <select value={table.getState().pagination.pageSize} onChange={e => table.setPageSize(+e.target.value)}
          style={{ padding: '5px 8px', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--muted)', fontSize: 11, fontFamily: 'inherit' }}>
          {[10, 25, 50].map(s => <option key={s} value={s}>{s} / page</option>)}
        </select>
        <span style={{ marginLeft: 'auto' }}>{data.length} SKUs</span>
      </div>
    </div>
  )
}
