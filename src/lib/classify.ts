import type { RawSKU, ClassifiedSKU, ABCClass, XYZClass, Strategy, StockPolicy } from './types'

export const STRATEGY_MAP: Record<string, { strategy: Strategy; label: string; color: string; reason: string }> = {
  AX: { strategy: 'MTS',         label: 'Make to Stock',   color: '#22c55e', reason: 'High value, stable demand → safety stock' },
  AY: { strategy: 'MTS',         label: 'Make to Stock',   color: '#22c55e', reason: 'High value, variable → buffer + forecast' },
  AZ: { strategy: 'MTO',         label: 'Make to Order',   color: '#f59e0b', reason: 'High value, erratic → produce on demand' },
  BX: { strategy: 'MTS',         label: 'Make to Stock',   color: '#22c55e', reason: 'Medium value, stable → standard replenishment' },
  BY: { strategy: 'Hybrid',      label: 'Hybrid',          color: '#a855f7', reason: 'Medium value, variable → light buffer + responsive' },
  BZ: { strategy: 'MTO',         label: 'Make to Order',   color: '#f59e0b', reason: 'Medium value, erratic → lean, avoid overstock' },
  CX: { strategy: 'MTS',         label: 'Make to Stock',   color: '#22c55e', reason: 'Low value, stable → bulk replenishment' },
  CY: { strategy: 'MTO',         label: 'Make to Order',   color: '#f59e0b', reason: 'Low value, variable → not worth stocking' },
  CZ: { strategy: 'Discontinue', label: 'Discontinue',     color: '#ef4444', reason: 'Low value, erratic → candidate for phase-out' },
}

export const STOCK_WEEKS_MAP: Record<string, number> = {
  AX: 3.0, AY: 2.5, AZ: 0,
  BX: 2.5, BY: 2.0, BZ: 0,
  CX: 2.0, CY: 0,   CZ: 0,
}

export function classifyABC(skus: RawSKU[]): (RawSKU & { abc: ABCClass; cumRevenuePct: number })[] {
  const totalRevenue = skus.reduce((s, r) => s + r.revenue, 0)
  const sorted = [...skus].sort((a, b) => b.revenue - a.revenue)
  let cum = 0
  return sorted.map(sku => {
    cum += sku.revenue
    const pct = totalRevenue > 0 ? cum / totalRevenue : 0
    const abc: ABCClass = pct <= 0.80 ? 'A' : pct <= 0.95 ? 'B' : 'C'
    return { ...sku, abc, cumRevenuePct: pct }
  })
}

export function classifyXYZ(skus: RawSKU[]): (RawSKU & { xyz: XYZClass })[] {
  return skus.map(sku => {
    const xyz: XYZClass = sku.cov <= 30 ? 'X' : sku.cov <= 60 ? 'Y' : 'Z'
    return { ...sku, xyz }
  })
}

export function applyStockCap(
  sku: RawSKU & { abc: ABCClass; xyz: XYZClass; cumRevenuePct: number },
  maxStockWeeks: number
): ClassifiedSKU {
  const abcxyz = sku.abc + sku.xyz
  const entry = STRATEGY_MAP[abcxyz] ?? STRATEGY_MAP['CZ']
  const rawWeeks = STOCK_WEEKS_MAP[abcxyz] ?? 0
  const recommendedStockWeeks = Math.min(rawWeeks, maxStockWeeks)
  const safetyStockUnits = Math.round(recommendedStockWeeks * sku.avgDemand)
  const stockCapBreached = rawWeeks > maxStockWeeks
  const baseStrategy = entry.strategy

  let strategy = baseStrategy
  let strategyReason = entry.reason
  if (stockCapBreached && baseStrategy === 'MTS' && recommendedStockWeeks < 1.0) {
    strategy = 'MTO'
    strategyReason += ' — Stock cap breached → switched to MTO'
  }
  if (sku.isSeasonal && sku.xyz === 'Z') {
    strategyReason += ` — Seasonal pattern detected (index ${sku.seasonalityIndex}×): high CoV may reflect seasonality, not true erraticism`
  }

  return {
    ...sku,
    abcxyz,
    baseStrategy,
    strategy,
    strategyLabel: STRATEGY_MAP[abcxyz]?.label ?? 'MTO',
    strategyReason,
    recommendedStockWeeks,
    safetyStockUnits,
    stockCapBreached,
  }
}

export function classifySKUs(skus: RawSKU[], policy: StockPolicy): ClassifiedSKU[] {
  const withABC = classifyABC(skus)
  const abcMap = new Map(withABC.map(s => [s.name, s]))
  const withXYZ = classifyXYZ(skus)
  return withXYZ.map(sku => {
    const abcData = abcMap.get(sku.name)!
    return applyStockCap({ ...sku, abc: abcData.abc, cumRevenuePct: abcData.cumRevenuePct }, policy.maxStockWeeks)
  })
}

export function generateDemoSKUs(count = 30): RawSKU[] {
  const names = Array.from({ length: count }, (_, i) => `SKU-${String(i + 1).padStart(3, '0')}`)
  const covPatterns = [5, 10, 15, 20, 25, 35, 45, 55, 70, 85, 100]
  return names.map((name, i) => ({
    name,
    revenue: Math.round(Math.random() * 180000 + 2000),
    avgDemand: Math.round(Math.random() * 500 + 10),
    cov: covPatterns[i % covPatterns.length] + Math.round(Math.random() * 10 - 5),
  }))
}
