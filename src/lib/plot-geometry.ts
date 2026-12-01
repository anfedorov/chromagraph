import {
  type AxisKey,
  type Domain,
  type Sample,
} from "@/data/samples"
import { PLOT } from "@/lib/plot-theme"

export const CUBE = 8

export const CENTER: [number, number, number] = [CUBE / 2, CUBE / 2, CUBE / 2]

export function mapAxis(value: number, range: readonly [number, number], size = CUBE): number {
  const [min, max] = range
  const span = max - min || 1
  return ((value - min) / span) * size
}

export function samplePosition(sample: Sample, domain: Domain): [number, number, number] {
  return [
    mapAxis(sample.r, domain.r),
    mapAxis(sample.g, domain.g),
    mapAxis(sample.b, domain.b),
  ]
}

export function ticksFor(min: number, max: number): number[] {
  const span = max - min
  const quarter = span / 4
  const onGrid =
    quarter >= 10 &&
    Math.abs(quarter - Math.round(quarter)) < 1e-6 &&
    Math.abs(min / quarter - Math.round(min / quarter)) < 1e-6
  const step = onGrid ? Math.round(quarter) : span > 200 ? 50 : span > 100 ? 20 : 10
  const ticks = [min]
  const first = Math.ceil((min + step * 0.45) / step) * step
  for (let value = first; value < max - step * 0.45; value += step) ticks.push(Math.round(value))
  ticks.push(max)
  return ticks
}

export interface WorldLabel {
  key: string
  text: string
  position: [number, number, number]
  kind: "tick" | "axis" | "sample"
  channel?: AxisKey
  hex?: string
  sampleId?: number
  /** Extra CSS-pixel shift so names stay apart when the points are close. */
  screen?: [number, number]
}

const AXES: { key: AxisKey; title: string }[] = [
  { key: "r", title: "R" },
  { key: "g", title: "G" },
  { key: "b", title: "B" },
]

export function worldLabels(domain: Domain, samples: readonly Sample[]): WorldLabel[] {
  const labels: WorldLabel[] = []

  for (const axis of AXES) {
    const range = domain[axis.key]
    for (const tick of ticksFor(range[0], range[1])) {
      const t = mapAxis(tick, range)
      const position: [number, number, number] =
        axis.key === "r" ? [t, -0.02, -0.42] : axis.key === "g" ? [-0.48, t, 0] : [-0.42, -0.02, t]
      labels.push({
        key: `${axis.key}-${tick}`,
        text: String(tick),
        position,
        kind: "tick",
        channel: axis.key,
      })
    }
    const titlePos: [number, number, number] =
      axis.key === "r" ? [CUBE + 0.78, 0, 0] : axis.key === "g" ? [0, CUBE + 0.8, 0] : [0, 0, CUBE + 0.84]
    labels.push({
      key: `title-${axis.key}`,
      text: axis.title,
      position: titlePos,
      kind: "axis",
      channel: axis.key,
    })
  }

  for (const sample of samples) {
    const [x, y, z] = samplePosition(sample, domain)
    labels.push({
      key: `sample-${sample.id}`,
      text: String(sample.id),
      position: [x, y, z],
      kind: "sample",
      hex: sample.hex,
      sampleId: sample.id,
    })
  }

  return labels
}

export function visibleSamples(samples: readonly Sample[], hidden: Readonly<Record<number, boolean>>): Sample[] {
  return samples.filter((sample) => !hidden[sample.id])
}

export function segmentList(pairs: readonly [number, number, number, number, number, number][]): Float32Array {
  const data = new Float32Array(pairs.length * 6)
  pairs.forEach((pair, index) => {
    data.set(pair, index * 6)
  })
  return data
}

export function floorGridSegments(domain: Domain): Float32Array {
  const pairs: [number, number, number, number, number, number][] = []
  const edge = 0.04
  for (const tick of ticksFor(domain.r[0], domain.r[1])) {
    const t = mapAxis(tick, domain.r)
    if (t <= edge || t >= CUBE - edge) continue
    pairs.push([t, 0, 0, t, 0, CUBE])
  }
  for (const tick of ticksFor(domain.b[0], domain.b[1])) {
    const t = mapAxis(tick, domain.b)
    if (t <= edge || t >= CUBE - edge) continue
    pairs.push([0, 0, t, CUBE, 0, t])
  }
  for (const tick of ticksFor(domain.g[0], domain.g[1])) {
    const t = mapAxis(tick, domain.g)
    if (t <= edge || t >= CUBE - edge) continue
    pairs.push([0, t, 0, CUBE, t, 0])
  }
  return segmentList(pairs)
}

export function boxEdgeSegments(): Float32Array {
  const s = CUBE
  return segmentList([
    [s, 0, 0, s, s, 0],
    [s, 0, 0, s, 0, s],
    [0, s, 0, s, s, 0],
    [0, s, 0, 0, s, s],
    [0, 0, s, s, 0, s],
    [0, 0, s, 0, s, s],
    [s, s, 0, s, s, s],
    [s, 0, s, s, s, s],
    [0, s, s, s, s, s],
  ])
}

export function tickMarkSegments(domain: Domain): Float32Array {
  const pairs: [number, number, number, number, number, number][] = []
  const mark = 0.12
  for (const tick of ticksFor(domain.r[0], domain.r[1])) {
    const t = mapAxis(tick, domain.r)
    pairs.push([t, 0, 0, t, -mark, 0])
  }
  for (const tick of ticksFor(domain.g[0], domain.g[1])) {
    const t = mapAxis(tick, domain.g)
    pairs.push([0, t, 0, -mark, t, 0])
  }
  for (const tick of ticksFor(domain.b[0], domain.b[1])) {
    const t = mapAxis(tick, domain.b)
    pairs.push([0, 0, t, -mark, 0, t])
  }
  return segmentList(pairs)
}

export const AXIS_COLOR: Record<AxisKey, string> = {
  r: PLOT.axisR,
  g: PLOT.axisG,
  b: PLOT.axisB,
}
