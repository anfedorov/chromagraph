export interface Sample {
  id: number
  name: string
  product: string
  r: number
  g: number
  b: number
  hex: string
}

/** Device-RGB readings sampled from a photograph. */
export const SAMPLES: readonly Sample[] = [
  { id: 1, name: "Top left", product: "Half & half", r: 199, g: 184, b: 158, hex: "#C7B89E" },
  { id: 2, name: "Top right", product: "Skim milk", r: 151, g: 123, b: 87, hex: "#977B57" },
  { id: 3, name: "Bottom left", product: "Half & half", r: 193, g: 179, b: 153, hex: "#C1B399" },
  { id: 4, name: "Bottom right", product: "Whole milk", r: 180, g: 165, b: 139, hex: "#B4A58B" },
]

/** Extra reads from the alternate photograph, after the original four. */
export const ALT_SAMPLES: readonly Sample[] = [
  ...SAMPLES,
  { id: 5, name: "Top left \u00b7 2", product: "Half & half", r: 198, g: 184, b: 155, hex: "#C6B89B" },
  { id: 6, name: "Top right \u00b7 2", product: "Skim milk", r: 154, g: 126, b: 89, hex: "#9A7E59" },
  { id: 7, name: "Bottom left \u00b7 2", product: "Half & half", r: 196, g: 182, b: 155, hex: "#C4B69B" },
  { id: 8, name: "Bottom right \u00b7 2", product: "Whole milk", r: 182, g: 168, b: 139, hex: "#B6A88B" },
]

export const MAX_POINTS = ALT_SAMPLES.length

/** Radius of the sampling disk as a fraction of the photograph width. */
export const DEFAULT_RADIUS = 0.018
export const MIN_RADIUS = 0.006
export const MAX_RADIUS = 0.12
export const RADIUS_STEP = 0.003

export function clampRadius(radius: number): number {
  return Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, radius))
}

export interface SampleColor {
  r: number
  g: number
  b: number
  hex: string
}

export function baseSample(id: number): Sample {
  return (
    SAMPLES.find((sample) => sample.id === id) ??
    ALT_SAMPLES.find((sample) => sample.id === id) ?? {
      id,
      name: `Point ${id}`,
      product: "Added",
      r: 160,
      g: 150,
      b: 130,
      hex: "#A09682",
    }
  )
}

export function applyColors(
  samples: readonly Sample[],
  colors: Readonly<Record<number, SampleColor | undefined>>,
): Sample[] {
  return samples.map((sample) => {
    const color = colors[sample.id]
    return color ? { ...sample, ...color } : sample
  })
}

export const DEFAULT_SPOTS: Record<number, { x: string; y: string }> = {
  1: { x: "24.6%", y: "27.5%" },
  2: { x: "67.7%", y: "28.0%" },
  3: { x: "24.4%", y: "70.4%" },
  4: { x: "76.5%", y: "71.3%" },
}

export const ALT_SPOTS: Record<number, { x: string; y: string }> = {
  1: { x: "26%", y: "24%" },
  2: { x: "70%", y: "25%" },
  3: { x: "25%", y: "57%" },
  4: { x: "80%", y: "58%" },
  5: { x: "32%", y: "26%" },
  6: { x: "64%", y: "22%" },
  7: { x: "22%", y: "50%" },
  8: { x: "66%", y: "50%" },
}

export type AxisKey = "r" | "g" | "b"
export type Mode = "full" | "closeup"

export interface Domain {
  r: [number, number]
  g: [number, number]
  b: [number, number]
}

export const FULL_DOMAIN: Domain = {
  r: [0, 255],
  g: [0, 255],
  b: [0, 255],
}

/** Four equal cells, so close-up tick labels sit on the floor-grid lines. */
function alignedWindow(values: readonly number[]): [number, number] {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const step = 25
  const span = step * 4
  const slack = span - (max - min)
  let low = Math.round((min - slack / 2) / step) * step
  if (low > min) low -= step
  if (low + span < max) low += step
  if (low < 0) low = 0
  if (low + span > 255) low = Math.floor((255 - span) / step) * step
  return [low, low + span]
}

/** Padded window around the four samples. Stable \u2014 not recomputed from visibility. */
export const CLOSE_DOMAIN: Domain = {
  r: alignedWindow(SAMPLES.map((sample) => sample.r)),
  g: alignedWindow(SAMPLES.map((sample) => sample.g)),
  b: alignedWindow(SAMPLES.map((sample) => sample.b)),
}

const CLOSE_MARGIN = 6

/** Scale a close-up axis about its original center so every value stays inside. */
function zoomWindow(values: readonly number[], base: readonly [number, number]): [number, number] {
  if (values.length === 0) return [base[0], base[1]]
  const center = (base[0] + base[1]) / 2
  let half = (base[1] - base[0]) / 2
  for (const value of values) half = Math.max(half, Math.abs(value - center) + CLOSE_MARGIN)
  if (half * 2 >= 255) return [0, 255]
  let low = center - half
  let high = center + half
  if (low < 0) {
    high -= low
    low = 0
  }
  if (high > 255) {
    low -= high - 255
    high = 255
  }
  low = Math.max(0, Math.floor(low))
  high = Math.min(255, Math.ceil(high))
  const min = Math.min(...values)
  const max = Math.max(...values)
  if (low > min) low = Math.max(0, Math.floor(min - CLOSE_MARGIN))
  if (high < max) high = Math.min(255, Math.ceil(max + CLOSE_MARGIN))
  if (high <= low) high = Math.min(255, low + 1)
  return [low, high]
}

export function domainFor(mode: Mode, samples: readonly Sample[] = SAMPLES): Domain {
  if (mode === "full" || samples.length === 0) return FULL_DOMAIN
  if (samples.length === SAMPLES.length && samples.every((sample, index) => sample === SAMPLES[index])) return CLOSE_DOMAIN
  return {
    r: zoomWindow(samples.map((sample) => sample.r), CLOSE_DOMAIN.r),
    g: zoomWindow(samples.map((sample) => sample.g), CLOSE_DOMAIN.g),
    b: zoomWindow(samples.map((sample) => sample.b), CLOSE_DOMAIN.b),
  }
}

export function domainCaption(mode: Mode, domain: Domain): string {
  if (mode === "full") return "Full device range, 0\u2013255 on red, green, and blue."
  const { r, g, b } = domain
  return `Close-up window \u2014 R ${r[0]}\u2013${r[1]}, G ${g[0]}\u2013${g[1]}, B ${b[0]}\u2013${b[1]}. Axes are cropped, not 0\u2013255.`
}

export function rgbDistance(a: Sample, b: Sample): number {
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b)
}

export interface PairDistance {
  a: Sample
  b: Sample
  distance: number
}

export function pairwiseDistances(samples: readonly Sample[] = SAMPLES): PairDistance[] {
  const pairs: PairDistance[] = []
  for (let i = 0; i < samples.length; i += 1) {
    for (let j = i + 1; j < samples.length; j += 1) {
      const a = samples[i]
      const b = samples[j]
      if (!a || !b) continue
      pairs.push({ a, b, distance: rgbDistance(a, b) })
    }
  }
  pairs.sort((left, right) => left.distance - right.distance)
  return pairs
}

function csvCell(value: string | number): string {
  const text = String(value)
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`
  return text
}

export function samplesToCsv(hidden: Readonly<Record<number, boolean>>): string {
  const header = ["id", "sample", "product", "r", "g", "b", "hex", "visible_in_plot"]
  const lines = SAMPLES.map((sample) =>
    [
      sample.id,
      csvCell(sample.name),
      csvCell(sample.product),
      sample.r,
      sample.g,
      sample.b,
      sample.hex,
      hidden[sample.id] ? "no" : "yes",
    ].join(","),
  )
  return `${header.join(",")}\n${lines.join("\n")}\n`
}
