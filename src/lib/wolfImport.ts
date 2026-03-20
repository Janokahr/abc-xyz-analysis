import type { RawSKU } from './types'

export type WeekMap = Record<string, {
  ordQty: number
  salQty: number
  revenue: number
  revDetail: Record<string, number>   // key: "company|custType" → revenue
}>

export interface SKUMeta {
  name: string
  brand: string
  byFirst: string
  companies: Set<string>
  custTypes: Set<string>   // from Sales rows only
}

export interface WolfAggregated {
  skuWeeks: Record<string, WeekMap>
  skuMeta: Record<string, SKUMeta>
  allWeeks: string[]   // sorted desc
}

export function toRawSKUs(agg: WolfAggregated, periodWeeks: number): RawSKU[] {
  const keepWeeks = new Set(
    periodWeeks > 0 ? agg.allWeeks.slice(0, periodWeeks) : agg.allWeeks
  )
  const weekCount = Math.max(keepWeeks.size, 1)

  const result: RawSKU[] = []
  for (const [id, weeks] of Object.entries(agg.skuWeeks)) {
    const allW = Array.from(keepWeeks)
    const weeklyQty = allW.map(w => {
      const d = weeks[w]
      if (!d) return 0
      return d.salQty > 0 ? d.salQty : d.ordQty
    })
    const totalRevenue = allW.reduce((s, w) => s + (weeks[w]?.revenue ?? 0), 0)
    const mean = weeklyQty.reduce((s, v) => s + v, 0) / weekCount
    const variance = weeklyQty.reduce((s, v) => s + (v - mean) ** 2, 0) / weekCount
    const stdDev = Math.sqrt(variance)
    const cov = mean > 0 ? Math.round((stdDev / mean) * 100) : 999

    if (totalRevenue > 0 || mean > 0) {
      const meta = agg.skuMeta[id]

      // Aggregate per-(company|custType) revenue across kept weeks
      const revenueDetail: Record<string, number> = {}
      for (const w of allW) {
        const d = weeks[w]
        if (!d) continue
        for (const [key, rev] of Object.entries(d.revDetail)) {
          revenueDetail[key] = (revenueDetail[key] ?? 0) + rev
        }
      }

      result.push({
        name: id,
        revenue: Math.round(totalRevenue),
        avgDemand: Math.round(mean),
        cov,
        brand: meta?.brand,
        byFirst: meta?.byFirst,
        companies: meta ? Array.from(meta.companies) : [],
        custTypes: meta ? Array.from(meta.custTypes) : [],
        revenueDetail,
      })
    }
  }
  return result
}
