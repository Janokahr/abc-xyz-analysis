import ReactECharts from 'echarts-for-react'
import { useStore } from '../../store/useStore'
import { STRATEGY_MAP } from '../../lib/classify'
import type { ClassifiedSKU } from '../../lib/types'

export function ScatterChart() {
  const filteredSKUs = useStore(s => s.filteredSKUs)
  const xyzT = useStore(s => s.xyzThresholds)

  const groups: Record<string, ClassifiedSKU[]> = {}
  filteredSKUs.forEach(s => {
    if (!groups[s.strategy]) groups[s.strategy] = []
    groups[s.strategy].push(s)
  })

  const maxRev = Math.max(...filteredSKUs.map(s => s.revenue), 1)

  const series = Object.entries(groups).map(([strategy, skus]) => ({
    name: strategy,
    type: 'scatter',
    data: skus.map(s => [s.revenue, s.cov, s.name, s.abc + s.xyz, s.revenue]),
    symbolSize: (data: number[]) => Math.max(6, Math.min(22, (data[4] / maxRev) * 22 + 6)),
    itemStyle: { color: STRATEGY_MAP[skus[0].abcxyz]?.color ?? '#64748b', opacity: 0.75 },
  }))

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      formatter: (p: { data: (string | number)[] }) => {
        const [rev, cov, name, cls] = p.data as [number, number, string, string]
        return `<b>${name}</b><br/>Class: ${cls}<br/>Revenue: ${rev.toLocaleString()}<br/>CoV: ${cov}%`
      },
    },
    legend: { top: 0, textStyle: { color: '#64748b', fontSize: 11 } },
    xAxis: {
      name: 'Revenue', nameLocation: 'middle', nameGap: 30,
      axisLine: { lineStyle: { color: '#1e293b' } },
      axisLabel: { color: '#64748b', fontSize: 10, formatter: (v: number) => v >= 1000 ? `${(v/1000).toFixed(0)}k` : String(v) },
      splitLine: { lineStyle: { color: '#1e293b' } },
    },
    yAxis: {
      name: 'CoV %', nameLocation: 'middle', nameGap: 40,
      axisLine: { lineStyle: { color: '#1e293b' } },
      axisLabel: { color: '#64748b', fontSize: 10 },
      splitLine: { lineStyle: { color: '#1e293b' } },
    },
    series: [
      ...series,
      { type: 'line', markLine: { silent: true, lineStyle: { color: '#64748b', type: 'dashed', width: 1 }, data: [{ yAxis: xyzT.x, label: { formatter: `X|Y (${xyzT.x})`, color: '#64748b', fontSize: 10 } }, { yAxis: xyzT.y, label: { formatter: `Y|Z (${xyzT.y})`, color: '#64748b', fontSize: 10 } }] }, data: [] },
    ],
    grid: { top: 40, right: 20, bottom: 60, left: 70 },
  }

  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginBottom: 12 }}>Revenue vs Demand Variability</div>
      <ReactECharts option={option} style={{ height: 420 }} theme="dark" opts={{ renderer: 'canvas' }} />
    </div>
  )
}
