import ReactECharts from 'echarts-for-react'
import { useStore } from '../../store/useStore'

const ABC_COLORS: Record<string, string> = { A: '#f59e0b', B: '#6366f1', C: '#64748b' }

export function ParetoChart() {
  const filteredSKUs = useStore(s => s.filteredSKUs)
  const abcT = useStore(s => s.abcThresholds)

  const sorted = [...filteredSKUs].sort((a, b) => b.revenue - a.revenue)
  const names = sorted.map(s => s.name)
  const revenues = sorted.map(s => s.revenue)
  const cumPcts = sorted.map(s => +(s.cumRevenuePct * 100).toFixed(1))
  const barColors = sorted.map(s => ABC_COLORS[s.abc] ?? '#64748b')

  const aIdx = sorted.findIndex(s => s.cumRevenuePct >= abcT.a / 100)
  const bIdx = sorted.findIndex(s => s.cumRevenuePct >= abcT.b / 100)

  const markLines = []
  if (aIdx >= 0) markLines.push({ xAxis: aIdx, label: { formatter: `A (${abcT.a}%)`, color: '#f59e0b', fontSize: 10 }, lineStyle: { color: '#f59e0b', type: 'dashed' } })
  if (bIdx >= 0) markLines.push({ xAxis: bIdx, label: { formatter: `B (${abcT.b}%)`, color: '#6366f1', fontSize: 10 }, lineStyle: { color: '#6366f1', type: 'dashed' } })

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      formatter: (params: { name: string; value: number; seriesName: string }[]) => {
        const name = params[0]?.name ?? ''
        const rev = params[0]?.value ?? 0
        const cum = params[1]?.value ?? 0
        return `<b>${name}</b><br/>Revenue: ${Number(rev).toLocaleString()}<br/>Cumulative: ${cum}%`
      },
    },
    legend: { top: 0, textStyle: { color: '#64748b', fontSize: 11 } },
    xAxis: { data: names, axisLabel: { show: false }, axisLine: { lineStyle: { color: '#1e293b' } } },
    yAxis: [
      { name: 'Revenue', axisLabel: { color: '#64748b', fontSize: 10, formatter: (v: number) => v >= 1000 ? `${(v/1000).toFixed(0)}k` : String(v) }, splitLine: { lineStyle: { color: '#1e293b' } }, axisLine: { lineStyle: { color: '#1e293b' } } },
      { name: 'Cum %', max: 100, axisLabel: { color: '#64748b', fontSize: 10, formatter: '{value}%' }, splitLine: { show: false }, axisLine: { lineStyle: { color: '#1e293b' } } },
    ],
    series: [
      {
        name: 'Revenue', type: 'bar', data: revenues,
        itemStyle: { color: (p: { dataIndex: number }) => barColors[p.dataIndex] },
        markLine: { silent: true, data: markLines },
      },
      { name: 'Cumulative %', type: 'line', yAxisIndex: 1, data: cumPcts, smooth: true, lineStyle: { color: '#e2e8f0', width: 2 }, symbol: 'none' },
    ],
    grid: { top: 40, right: 60, bottom: 30, left: 70 },
  }

  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginBottom: 12 }}>Revenue Pareto (ABC)</div>
      <ReactECharts option={option} style={{ height: 420 }} theme="dark" opts={{ renderer: 'canvas' }} />
    </div>
  )
}
