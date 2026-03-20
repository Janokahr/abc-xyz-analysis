// ── Demand Planning — Best-Fit Forecasting Engine ─────────────────────────
//
// Models tried:  SMA-4, SMA-8, SMA-13, WMA-8, SES (auto-α), Linear Trend, Holt (auto-α/β)
// Selection:     lowest MAPE on rolling holdout (last 25 % of series, min 4, max 8 weeks)
// All forecasts are non-negative.

export interface FitResult {
  name: string
  fitted: number[]     // in-sample one-step-ahead predictions
  forecast: number[]   // next `horizon` weeks
  mape: number         // % on holdout  (999 if no non-zero actuals)
  mae: number          // absolute on holdout
  rmse: number
}

export interface BestFitResult {
  best: FitResult
  allModels: FitResult[]
  series: number[]     // original historical series (ascending)
  horizon: number
  holdoutSize: number
}

// ── helpers ────────────────────────────────────────────────────────────────

function clamp0(v: number) { return Math.max(0, v) }

function errorMetrics(actual: number[], pred: number[]) {
  let mapeSum = 0, mapeN = 0, maeSum = 0, mseSum = 0
  for (let i = 0; i < actual.length; i++) {
    const e = actual[i] - pred[i]
    maeSum += Math.abs(e)
    mseSum += e * e
    if (actual[i] > 0) { mapeSum += Math.abs(e) / actual[i]; mapeN++ }
  }
  const n = actual.length || 1
  return {
    mape: mapeN > 0 ? (mapeSum / mapeN) * 100 : 999,
    mae: maeSum / n,
    rmse: Math.sqrt(mseSum / n),
  }
}

// Walk-forward holdout predictions for SMA
function smaHoldout(train: number[], holdout: number[], w: number): number[] {
  return holdout.map((_, i) => {
    const hist = [...train, ...holdout.slice(0, i)]
    const slice = hist.slice(-w)
    return slice.length ? slice.reduce((s, v) => s + v, 0) / slice.length : 0
  })
}

function wmaVal(slice: number[]) {
  const n = slice.length
  if (!n) return 0
  const wt = (n * (n + 1)) / 2
  return slice.reduce((s, v, i) => s + v * (i + 1), 0) / wt
}

// ── Individual models ──────────────────────────────────────────────────────

function modelSMA(train: number[], holdout: number[], horizon: number, w: number): FitResult {
  const full = [...train, ...holdout]
  const fitted = full.map((_, i) => {
    const sl = full.slice(Math.max(0, i - w), i)
    return sl.length ? sl.reduce((s, v) => s + v, 0) / sl.length : full[0] ?? 0
  })
  const holdoutPred = smaHoldout(train, holdout, w)
  const m = errorMetrics(holdout, holdoutPred)
  const last = full.slice(-w)
  const avg = last.reduce((s, v) => s + v, 0) / Math.max(last.length, 1)
  return { name: `SMA-${w}`, fitted, forecast: Array(horizon).fill(avg), ...m }
}

function modelWMA(train: number[], holdout: number[], horizon: number, w: number): FitResult {
  const full = [...train, ...holdout]
  const fitted = full.map((_, i) => wmaVal(full.slice(Math.max(0, i - w), i)) || (full[0] ?? 0))
  const holdoutPred = holdout.map((_, i) => wmaVal([...train, ...holdout.slice(0, i)].slice(-w)))
  const m = errorMetrics(holdout, holdoutPred)
  return { name: `WMA-${w}`, fitted, forecast: Array(horizon).fill(wmaVal(full.slice(-w))), ...m }
}

function modelSES(train: number[], holdout: number[], horizon: number): FitResult {
  // Auto-tune alpha on training set
  let bestA = 0.3, bestSSE = Infinity
  for (let a = 0.05; a <= 0.95; a += 0.05) {
    let lvl = train[0], sse = 0
    for (let i = 1; i < train.length; i++) {
      sse += (train[i] - lvl) ** 2
      lvl = a * train[i] + (1 - a) * lvl
    }
    if (sse < bestSSE) { bestSSE = sse; bestA = a }
  }
  const alpha = Math.round(bestA * 20) / 20   // snap to 0.05 grid

  const full = [...train, ...holdout]
  const fitted: number[] = [full[0]]
  let lvl = full[0]
  for (let i = 1; i < full.length; i++) {
    fitted.push(lvl)
    lvl = alpha * full[i] + (1 - alpha) * lvl
  }

  // Holdout walk-forward
  let hLvl = train[0]
  for (let i = 1; i < train.length; i++) hLvl = alpha * train[i] + (1 - alpha) * hLvl
  const holdoutPred: number[] = []
  let cur = hLvl
  for (const v of holdout) { holdoutPred.push(cur); cur = alpha * v + (1 - alpha) * cur }

  const m = errorMetrics(holdout, holdoutPred)
  return {
    name: `SES α=${alpha.toFixed(2)}`,
    fitted, forecast: Array(horizon).fill(cur), ...m,
  }
}

function modelLinear(train: number[], holdout: number[], horizon: number): FitResult {
  const n = train.length
  const xBar = (n - 1) / 2
  const yBar = train.reduce((s, v) => s + v, 0) / n
  let num = 0, den = 0
  for (let i = 0; i < n; i++) { num += (i - xBar) * (train[i] - yBar); den += (i - xBar) ** 2 }
  const slope = den ? num / den : 0
  const intercept = yBar - slope * xBar
  const pred = (t: number) => clamp0(intercept + slope * t)

  const full = [...train, ...holdout]
  const fitted = full.map((_, i) => pred(i))
  const holdoutPred = holdout.map((_, i) => pred(n + i))
  const m = errorMetrics(holdout, holdoutPred)
  const forecast = Array.from({ length: horizon }, (_, i) => pred(full.length + i))
  return { name: 'Linear Trend', fitted, forecast, ...m }
}

function modelHolt(train: number[], holdout: number[], horizon: number): FitResult {
  if (train.length < 4) return modelSES(train, holdout, horizon)

  // Grid search for best alpha & beta
  let bA = 0.3, bB = 0.1, bSSE = Infinity
  for (let a = 0.1; a <= 0.9; a += 0.1) {
    for (let b = 0.05; b <= 0.5; b += 0.05) {
      let lvl = train[0], trd = train[1] - train[0], sse = 0
      for (let i = 1; i < train.length; i++) {
        const p = lvl + trd
        sse += (train[i] - p) ** 2
        const nL = a * train[i] + (1 - a) * (lvl + trd)
        trd = b * (nL - lvl) + (1 - b) * trd
        lvl = nL
      }
      if (sse < bSSE) { bSSE = sse; bA = a; bB = b }
    }
  }

  const alpha = Math.round(bA * 10) / 10
  const beta = Math.round(bB * 20) / 20

  const full = [...train, ...holdout]
  let lvl = full[0], trd = (full[1] ?? full[0]) - full[0]
  const fitted: number[] = [full[0]]
  for (let i = 1; i < full.length; i++) {
    fitted.push(clamp0(lvl + trd))
    const nL = alpha * full[i] + (1 - alpha) * (lvl + trd)
    trd = beta * (nL - lvl) + (1 - beta) * trd
    lvl = nL
  }

  // Holdout walk-forward
  let hL = train[0], hT = (train[1] ?? train[0]) - train[0]
  for (let i = 1; i < train.length; i++) {
    const nL = alpha * train[i] + (1 - alpha) * (hL + hT)
    hT = beta * (nL - hL) + (1 - beta) * hT
    hL = nL
  }
  const holdoutPred = holdout.map((v, i) => {
    const p = clamp0(hL + (i + 1) * hT)
    const nL = alpha * v + (1 - alpha) * (hL + hT)
    hT = beta * (nL - hL) + (1 - beta) * hT
    hL = nL
    return p
  })

  const m = errorMetrics(holdout, holdoutPred)
  const forecast = Array.from({ length: horizon }, (_, i) => clamp0(hL + (holdout.length + i + 1) * hT))
  return { name: `Holt α=${alpha.toFixed(1)} β=${beta.toFixed(2)}`, fitted, forecast, ...m }
}

// ── Best-fit entry point ───────────────────────────────────────────────────

export function bestFit(series: number[], horizon = 13): BestFitResult {
  const n = series.length

  if (n < 5) {
    const avg = series.reduce((s, v) => s + v, 0) / Math.max(n, 1)
    const trivial: FitResult = {
      name: 'Average', fitted: series.map(() => avg),
      forecast: Array(horizon).fill(avg), mape: 999, mae: 0, rmse: 0,
    }
    return { best: trivial, allModels: [trivial], series, horizon, holdoutSize: 0 }
  }

  const holdoutSize = Math.min(8, Math.max(4, Math.floor(n * 0.25)))
  const train = series.slice(0, n - holdoutSize)
  const holdout = series.slice(n - holdoutSize)

  const models: FitResult[] = [
    modelSMA(train, holdout, horizon, 4),
    modelSMA(train, holdout, horizon, 8),
    ...(n >= 14 ? [modelSMA(train, holdout, horizon, 13)] : []),
    modelWMA(train, holdout, horizon, 8),
    modelSES(train, holdout, horizon),
    modelLinear(train, holdout, horizon),
    modelHolt(train, holdout, horizon),
  ]

  // Best = lowest MAPE; if MAPE tied or 999, fall back to MAE
  const best = models.reduce((a, b) => {
    if (a.mape !== b.mape) return a.mape < b.mape ? a : b
    return a.mae <= b.mae ? a : b
  })

  return { best, allModels: models, series, horizon, holdoutSize }
}

// ── Helpers for the UI ─────────────────────────────────────────────────────

/** Build ascending weekly demand array for one SKU from wolfAgg */
export function buildSeries(
  skuWeeks: Record<string, { ordQty: number; salQty: number }> | undefined,
  ascWeeks: string[],
): number[] {
  if (!skuWeeks) return ascWeeks.map(() => 0)
  return ascWeeks.map(w => {
    const d = skuWeeks[w]
    if (!d) return 0
    return d.salQty > 0 ? d.salQty : d.ordQty
  })
}

/** Trend direction based on last 4 vs previous 4 weeks */
export function trendDirection(series: number[]): '↑' | '↓' | '→' {
  if (series.length < 8) return '→'
  const recent = series.slice(-4).reduce((s, v) => s + v, 0) / 4
  const prior  = series.slice(-8, -4).reduce((s, v) => s + v, 0) / 4
  if (prior === 0) return '→'
  const pct = (recent - prior) / prior
  if (pct > 0.05) return '↑'
  if (pct < -0.05) return '↓'
  return '→'
}
