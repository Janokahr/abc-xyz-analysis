import ReactECharts from 'echarts-for-react'
import { useStore } from '../../store/useStore'

export function StockCoverageChart() {
  const filteredSKUs = useStore(s => s.filteredSKUs)
  const maxW = useStore(s => s.stockPolicy.maxStockWeeks)
  const setSelectedSKU = useStore(s => s.setSelectedSKU)
  const setActiveTab = useStore(s => s.setActiveTab)

  const sorted = [...filteredSKUs]
    .sort((a, b) => b.recommendedStockWeeks - a.recommendedStockWeeks)

  const names = sorted.map(s => s.name)
  const values = sorted.map(s => s.recommendedStockWeeks)
  const colors = sorted.map(s => {
    if (s.stockCapBreached) return '#ef4444'
    if (s.recommendedStockWeeks >= maxW) return '#f59e0b'
    return '#22c55e'
  })

  const height = Math.max(300, sorted.length * 24 + 80)

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      formatter: (p: { dataIndex: number; value: number }) => {
        const s = sorted[p.dataIndex]
        return `<b>${s.name}</b><br/>${s.abc}${s.xyz} · ${s.strategy}<br/>Stock: ${p.value} wk · ${s.safetyStockUnits} units${s.stockCapBreached ? '<br/><span style="color:#ef4444">⚠ Cap breached</span>' : ''}`
      },
    },
    xAxis: {
      name: 'Recommended Stock (weeks)', nameLocation: 'middle', nameGap: 28,
      max: Math.max(maxW + 0.5, ...values, 0.1),
      axisLabel: { color: '#64748b', fontSize: 10 },
      splitLine: { lineStyle: { color: '#1e293b' } },
      axisLine: { lineStyle: { color: '#1e293b' } },
    },
    yAxis: {
      type: 'category', data: names,
      axisLabel: { color: '#64748b', fontSize: 9 },
      axisLine: { lineStyle: { color: '#1e293b' } },
    },
    series: [{
      type: 'bar',
      data: values.map((v, i) => ({ value: v, itemStyle: { color: colors[i] } })),
      markLine: {
        silent: true,
        lineStyle: { color: '#818cf8', type: 'dashed', width: 1 },
        data: [{ xAxis: maxW, label: { formatter: `Cap (${maxW} wk)`, color: '#818cf8', fontSize: 10 } }],
      },
    }],
    grid: { top: 10, right: 30, bottom: 50, left: 90 },
  }

  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginBottom: 12 }}>Stock Coverage by SKU</div>
      <ReactECharts
        option={option}
        style={{ height }}
        theme="dark"
        opts={{ renderer: 'canvas' }}
        onEvents={{
          click: (p: { dataIndex: number }) => {
            setSelectedSKU(sorted[p.dataIndex])
            setActiveTab('table')
          },
        }}
      />
    </div>
  )
}
