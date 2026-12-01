export interface ViewPose {
  position: [number, number, number]
  target: [number, number, number]
}

export interface DotParam {
  id: number
  x: number
  y: number
  radius: number
}

export interface UrlState {
  view: ViewPose | null
  dots: DotParam[] | null
}

function parseView(value: string | null): ViewPose | null {
  if (!value) return null
  const parts = value.split(",").map(Number)
  if (parts.length !== 6 || parts.some((part) => !Number.isFinite(part))) return null
  const position = [parts[0]!, parts[1]!, parts[2]!] as [number, number, number]
  const target = [parts[3]!, parts[4]!, parts[5]!] as [number, number, number]
  const distance = Math.hypot(position[0] - target[0], position[1] - target[1], position[2] - target[2])
  if (distance < 0.5 || distance > 80) return null
  return { position, target }
}

function parseDots(value: string | null): DotParam[] | null {
  if (!value) return null
  const seen = new Set<number>()
  const dots: DotParam[] = []
  for (const item of value.split(";")) {
    if (!item) continue
    const [id, x, y, radius] = item.split(":").map(Number)
    if (id == null || x == null || y == null || radius == null) return null
    if (![id, x, y, radius].every(Number.isFinite)) return null
    if (id < 1 || id > 99 || seen.has(id)) return null
    seen.add(id)
    dots.push({
      id,
      x: Math.min(100, Math.max(0, x)),
      y: Math.min(100, Math.max(0, y)),
      radius: Math.min(0.12, Math.max(0.006, radius)),
    })
  }
  return dots.length ? dots : null
}

export function readUrlState(): UrlState {
  if (typeof window === "undefined") return { view: null, dots: null }
  const body = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash
  if (!body) return { view: null, dots: null }
  if (body.startsWith("view=") && !body.includes("&")) return { view: parseView(body.slice(5)), dots: null }
  const params = new URLSearchParams(body)
  return { view: parseView(params.get("view")), dots: parseDots(params.get("dots")) }
}

export function readViewHash(): ViewPose | null {
  return readUrlState().view
}

let view: ViewPose | null | undefined
let dots: DotParam[] | null | undefined

function ensureMemory() {
  if (view !== undefined) return
  const parsed = readUrlState()
  view = parsed.view
  dots = parsed.dots
}

function formatHash(): string {
  const parts: string[] = []
  if (view) {
    parts.push(`view=${[...view.position, ...view.target].map((value) => value.toFixed(2)).join(",")}`)
  }
  if (dots?.length) {
    parts.push(
      `dots=${dots.map((dot) => `${dot.id}:${dot.x.toFixed(2)}:${dot.y.toFixed(2)}:${dot.radius.toFixed(4)}`).join(";")}`,
    )
  }
  return parts.length ? `#${parts.join("&")}` : ""
}

function flush() {
  if (typeof window === "undefined") return
  const hash = formatHash()
  if ((window.location.hash || "") === hash) return
  const next = `${window.location.pathname}${window.location.search}${hash}`
  window.history.replaceState(window.history.state, "", next)
}

export function setViewParam(next: ViewPose | null) {
  ensureMemory()
  view = next
  flush()
}

export function setDotsParam(next: DotParam[] | null) {
  ensureMemory()
  dots = next
  flush()
}
