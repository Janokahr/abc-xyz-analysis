export interface ThresholdPreset {
  id: string
  name: string
  savedAt: string
  abcThresholds: { a: number; b: number }
  xyzThresholds: { x: number; y: number }
  maxStockWeeks: number
}

const LS_KEY = 'sku_threshold_presets'

export function loadPresets(): ThresholdPreset[] {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) ?? '[]')
  } catch {
    return []
  }
}

export function savePreset(preset: ThresholdPreset): void {
  const existing = loadPresets().filter(p => p.id !== preset.id)
  localStorage.setItem(LS_KEY, JSON.stringify([preset, ...existing]))
}

export function deletePreset(id: string): void {
  localStorage.setItem(LS_KEY, JSON.stringify(loadPresets().filter(p => p.id !== id)))
}
