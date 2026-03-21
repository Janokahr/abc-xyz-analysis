import { create } from 'zustand'
import type { RawSKU, ClassifiedSKU, StockPolicy } from '../lib/types'
import type { WolfAggregated } from '../lib/wolfImport'
import { toRawSKUs } from '../lib/wolfImport'
import { classifySKUs, generateDemoSKUs } from '../lib/classify'

// Re-compute each SKU's revenue restricted to selected companies + custTypes,
// then drop SKUs with zero filtered revenue (they don't belong in ABC analysis).
function applyRevenueFilter(rawSKUs: RawSKU[], filterCompany: string[], filterCustType: string[]): RawSKU[] {
  if (filterCompany.length === 0 && filterCustType.length === 0) return rawSKUs
  return rawSKUs
    .map(sku => {
      if (!sku.revenueDetail) return sku
      const revenue = Object.entries(sku.revenueDetail).reduce((sum, [key, rev]) => {
        const pipeIdx = key.indexOf('|')
        const co = key.substring(0, pipeIdx)
        const ct = key.substring(pipeIdx + 1)
        if (filterCompany.length > 0 && !filterCompany.includes(co)) return sum
        if (filterCustType.length > 0 && !filterCustType.includes(ct)) return sum
        return sum + rev
      }, 0)
      return { ...sku, revenue: Math.round(revenue) }
    })
    .filter(sku => sku.revenue > 0)
}

type FilterABC = 'ALL' | 'A' | 'B' | 'C'
type FilterXYZ = 'ALL' | 'X' | 'Y' | 'Z'
type ActiveTab = 'matrix' | 'scatter' | 'pareto' | 'table' | 'coverage' | 'demand' | 'retro' | 'alerts' | 'whatif' | 'pnl'

interface Store {
  rawSKUs: RawSKU[]
  wolfAgg: WolfAggregated | null
  periodWeeks: number
  classified: ClassifiedSKU[]
  filterABC: FilterABC
  filterXYZ: FilterXYZ
  filterBrand: string[]
  filterByFirst: string[]
  filterCompany: string[]
  filterCustType: string[]
  activeTab: ActiveTab
  abcThresholds: { a: number; b: number }
  xyzThresholds: { x: number; y: number }
  stockPolicy: StockPolicy
  isDemoMode: boolean
  selectedSKU: ClassifiedSKU | null
  comparedSKUs: ClassifiedSKU[]
  theme: 'light' | 'dark'

  // Derived
  filteredSKUs: ClassifiedSKU[]
  stockCapBreachedCount: number

  // Actions
  loadSKUs: (skus: RawSKU[]) => void
  loadWolfData: (agg: WolfAggregated, periodWeeks: number) => void
  loadDemo: () => void
  setFilterABC: (f: FilterABC) => void
  setFilterXYZ: (f: FilterXYZ) => void
  setFilterBrand: (v: string[]) => void
  setFilterByFirst: (v: string[]) => void
  setFilterCompany: (v: string[]) => void
  setFilterCustType: (v: string[]) => void
  setActiveTab: (t: ActiveTab) => void
  setThresholds: (abc?: Partial<{ a: number; b: number }>, xyz?: Partial<{ x: number; y: number }>) => void
  setMaxStockWeeks: (weeks: number) => void
  resetFilters: () => void
  setSelectedSKU: (sku: ClassifiedSKU | null) => void
  addToComparison: (sku: ClassifiedSKU) => void
  removeFromComparison: (skuName: string) => void
  clearComparison: () => void
  toggleTheme: () => void
}

interface Filters {
  filterABC: FilterABC
  filterXYZ: FilterXYZ
  filterBrand: string[]
  filterByFirst: string[]
  filterCompany: string[]
  filterCustType: string[]
}

// Company and custType are applied at classification level (revenue recalculated).
// This function only handles ABC, XYZ, brand, and byFirst display filters.
function derived(classified: ClassifiedSKU[], f: Filters) {
  const filtered = classified.filter(s => {
    if (f.filterABC !== 'ALL' && s.abc !== f.filterABC) return false
    if (f.filterXYZ !== 'ALL' && s.xyz !== f.filterXYZ) return false
    if (f.filterBrand.length > 0 && !f.filterBrand.includes(s.brand ?? '')) return false
    if (f.filterByFirst.length > 0 && !f.filterByFirst.includes(s.byFirst ?? '')) return false
    return true
  })
  return {
    filteredSKUs: filtered,
    stockCapBreachedCount: classified.filter(s => s.stockCapBreached).length,
  }
}

const DEFAULT_FILTERS: Filters = {
  filterABC: 'ALL', filterXYZ: 'ALL',
  filterBrand: [], filterByFirst: [], filterCompany: [], filterCustType: [],
}

function applyTheme(theme: 'light' | 'dark') {
  document.documentElement.setAttribute('data-theme', theme)
}

export const useStore = create<Store>((set, get) => {
  const initial = classifySKUs(generateDemoSKUs(30), { maxStockWeeks: 3 })
  applyTheme('light')

  return {
    rawSKUs: [],
    wolfAgg: null,
    periodWeeks: 52,
    classified: initial,
    ...DEFAULT_FILTERS,
    activeTab: 'matrix',
    abcThresholds: { a: 80, b: 95 },
    xyzThresholds: { x: 30, y: 60 },
    stockPolicy: { maxStockWeeks: 3 },
    isDemoMode: true,
    selectedSKU: null,
    comparedSKUs: [],
    theme: 'light',
    ...derived(initial, DEFAULT_FILTERS),

    loadSKUs: (skus) => {
      const { stockPolicy } = get()
      const classified = classifySKUs(skus, stockPolicy)
      set({ rawSKUs: skus, wolfAgg: null, periodWeeks: 52, classified, isDemoMode: false, comparedSKUs: [], ...DEFAULT_FILTERS, ...derived(classified, DEFAULT_FILTERS) })
    },

    loadWolfData: (agg, periodWeeks) => {
      const { stockPolicy } = get()
      const rawSKUs = toRawSKUs(agg, periodWeeks)
      const classified = classifySKUs(rawSKUs, stockPolicy)
      set({ rawSKUs, wolfAgg: agg, periodWeeks, classified, isDemoMode: false, comparedSKUs: [], ...DEFAULT_FILTERS, ...derived(classified, DEFAULT_FILTERS) })
    },

    loadDemo: () => {
      const { stockPolicy } = get()
      const skus = generateDemoSKUs(30)
      const classified = classifySKUs(skus, stockPolicy)
      set({ rawSKUs: skus, wolfAgg: null, periodWeeks: 52, classified, isDemoMode: true, comparedSKUs: [], ...DEFAULT_FILTERS, ...derived(classified, DEFAULT_FILTERS) })
    },

    setFilterABC: (filterABC) => {
      const s = get(); const f = { ...s, filterABC }
      set({ filterABC, ...derived(s.classified, f) })
    },
    setFilterXYZ: (filterXYZ) => {
      const s = get(); const f = { ...s, filterXYZ }
      set({ filterXYZ, ...derived(s.classified, f) })
    },
    setFilterBrand: (filterBrand) => {
      const s = get(); const f = { ...s, filterBrand }
      set({ filterBrand, ...derived(s.classified, f) })
    },
    setFilterByFirst: (filterByFirst) => {
      const s = get(); const f = { ...s, filterByFirst }
      set({ filterByFirst, ...derived(s.classified, f) })
    },
    setFilterCompany: (filterCompany) => {
      const s = get()
      const filteredRaw = applyRevenueFilter(s.rawSKUs, filterCompany, s.filterCustType)
      const classified = classifySKUs(filteredRaw, s.stockPolicy)
      const f = { ...s, filterCompany }
      set({ filterCompany, classified, ...derived(classified, f) })
    },
    setFilterCustType: (filterCustType) => {
      const s = get()
      const filteredRaw = applyRevenueFilter(s.rawSKUs, s.filterCompany, filterCustType)
      const classified = classifySKUs(filteredRaw, s.stockPolicy)
      const f = { ...s, filterCustType }
      set({ filterCustType, classified, ...derived(classified, f) })
    },

    setActiveTab: (activeTab) => set({ activeTab }),

    setThresholds: (abc, xyz) => {
      const { abcThresholds, xyzThresholds, rawSKUs, stockPolicy } = get()
      const newAbc = { ...abcThresholds, ...abc }
      const newXyz = { ...xyzThresholds, ...xyz }
      const classified = classifySKUs(rawSKUs.length ? rawSKUs : generateDemoSKUs(30), stockPolicy)
      const f = get()
      set({ abcThresholds: newAbc, xyzThresholds: newXyz, classified, ...derived(classified, f) })
    },

    setMaxStockWeeks: (weeks) => {
      const { rawSKUs, isDemoMode } = get()
      const policy = { maxStockWeeks: weeks }
      const skus = rawSKUs.length ? rawSKUs : generateDemoSKUs(30)
      const classified = classifySKUs(skus, policy)
      const f = get()
      set({ stockPolicy: policy, classified, isDemoMode, ...derived(classified, f) })
    },

    resetFilters: () => {
      const { rawSKUs, stockPolicy } = get()
      // Re-classify from full rawSKUs (no company/custType restriction)
      const classified = classifySKUs(rawSKUs, stockPolicy)
      set({ ...DEFAULT_FILTERS, classified, ...derived(classified, DEFAULT_FILTERS) })
    },

    setSelectedSKU: (sku) => set({ selectedSKU: sku }),

    addToComparison: (sku) => {
      const { comparedSKUs } = get()
      if (comparedSKUs.length >= 3) return
      if (comparedSKUs.some(s => s.name === sku.name)) return
      set({ comparedSKUs: [...comparedSKUs, sku] })
    },

    removeFromComparison: (skuName) => {
      set(s => ({ comparedSKUs: s.comparedSKUs.filter(s => s.name !== skuName) }))
    },

    clearComparison: () => set({ comparedSKUs: [] }),

    toggleTheme: () => {
      const next = get().theme === 'light' ? 'dark' : 'light'
      applyTheme(next)
      set({ theme: next })
    },
  }
})
