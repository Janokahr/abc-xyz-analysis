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

/** Detect whether a weekly qty series has a seasonal pattern.
 *  Splits into 4 equal quarters and checks if peak/trough ratio > 1.8. */
function detectSeasonality(weeklyQty: number[]): { isSeasonal: boolean; seasonalityIndex: number } {
  if (weeklyQty.length < 26) return { isSeasonal: false, seasonalityIndex: 1 }
  const n = Math.min(weeklyQty.length, 52)
  const weeks = weeklyQty.slice(0, n)
  const q = Math.floor(n / 4)
  const means = [0, 1, 2, 3].map(i => {
    const chunk = weeks.slice(i * q, i === 3 ? n : (i + 1) * q)
    return chunk.length > 0 ? chunk.reduce((s, v) => s + v, 0) / chunk.length : 0
  })
  const maxMean = Math.max(...means)
  const minMean = Math.min(...means)
  if (minMean <= 0) return { isSeasonal: false, seasonalityIndex: 1 }
  const seasonalityIndex = Math.round((maxMean / minMean) * 10) / 10
  return { isSeasonal: seasonalityIndex > 1.8, seasonalityIndex }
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

      const { isSeasonal, seasonalityIndex } = detectSeasonality(weeklyQty)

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
        isSeasonal,
        seasonalityIndex,
      })
    }
  }
  return result
}
