import { useStore } from '../../store/useStore'

interface CardProps { label: string; value: number; sub?: string; color?: string }

function Card({ label, value, sub, color = 'var(--text)' }: CardProps) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 16px', minWidth: 120 }}>
      <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 700, color, lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 4 }}>{sub}</div>}
    </div>
  )
}

export function KPIStrip() {
  const classified = useStore(s => s.filteredSKUs)
  const breached = useStore(s => s.filteredSKUs.filter(s => s.stockCapBreached).length)
  const maxW = useStore(s => s.stockPolicy.maxStockWeeks)

  const mts = classified.filter(s => s.strategy === 'MTS').length
  const mto = classified.filter(s => s.strategy === 'MTO').length
  const hybrid = classified.filter(s => s.strategy === 'Hybrid').length
  const disc = classified.filter(s => s.strategy === 'Discontinue').length

  return (
    <div style={{ display: 'flex', gap: 10, padding: '12px 20px', overflowX: 'auto', borderBottom: '1px solid var(--border)' }}>
      <Card label="Total SKUs" value={classified.length} />
      <Card label="Make to Stock" value={mts} color="#22c55e" />
      <Card label="Make to Order" value={mto} color="#f59e0b" />
      <Card label="Hybrid" value={hybrid} color="#a855f7" sub="Review" />
      <Card label="Discontinue" value={disc} color="#ef4444" />
      <Card label="Cap Breached" value={breached} color={breached > 0 ? '#ef4444' : '#64748b'} sub={`≤ ${maxW} wk cap`} />
    </div>
  )
}
