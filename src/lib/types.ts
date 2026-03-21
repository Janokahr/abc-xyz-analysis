export interface RawSKU {
  name: string
  revenue: number
  avgDemand: number
  cov: number
  // optional metadata from Wolf Group CSV
  brand?: string
  byFirst?: string
  companies?: string[]
  custTypes?: string[]
  // per "company|custType" revenue breakdown (from Sales rows, within selected period)
  revenueDetail?: Record<string, number>
  // seasonality (only present when Wolf data with ≥26 weeks is loaded)
  isSeasonal?: boolean
  seasonalityIndex?: number  // max_quarter_mean / min_quarter_mean; 1.0 = flat
}

export type ABCClass = 'A' | 'B' | 'C'
export type XYZClass = 'X' | 'Y' | 'Z'
export type Strategy = 'MTS' | 'MTO' | 'Hybrid' | 'Discontinue'

export interface StockPolicy {
  maxStockWeeks: number
}

export interface ClassifiedSKU extends RawSKU {
  abc: ABCClass
  xyz: XYZClass
  abcxyz: string
  cumRevenuePct: number
  baseStrategy: Strategy
  strategy: Strategy
  strategyLabel: string
  strategyReason: string
  recommendedStockWeeks: number
  safetyStockUnits: number
  stockCapBreached: boolean
}

export interface MatrixCell {
  key: string
  strategy: Strategy
  label: string
  color: string
  reason: string
  skus: ClassifiedSKU[]
}
