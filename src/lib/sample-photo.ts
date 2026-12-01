export interface Rgb {
  r: number
  g: number
  b: number
  hex: string
}

export function readPhoto(image: HTMLImageElement): ImageData | null {
  const width = image.naturalWidth
  const height = image.naturalHeight
  if (!width || !height) return null
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) return null
  context.drawImage(image, 0, 0)
  return context.getImageData(0, 0, width, height)
}

/** Mean device RGB inside a disk. `x` and `y` are 0–100, `radius` is a fraction of the image width. */
export function averageDisk(photo: ImageData, x: number, y: number, radius: number): Rgb {
  const { width, height, data } = photo
  const cx = (x / 100) * width
  const cy = (y / 100) * height
  const rad = Math.max(1, radius * width)
  const radSq = rad * rad
  const x0 = Math.max(0, Math.floor(cx - rad))
  const y0 = Math.max(0, Math.floor(cy - rad))
  const x1 = Math.min(width, Math.ceil(cx + rad))
  const y1 = Math.min(height, Math.ceil(cy + rad))
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) {
      const dx = px + 0.5 - cx
      const dy = py + 0.5 - cy
      if (dx * dx + dy * dy > radSq) continue
      const i = (py * width + px) * 4
      r += data[i] ?? 0
      g += data[i + 1] ?? 0
      b += data[i + 2] ?? 0
      n += 1
    }
  }
  if (n === 0) {
    const i = (Math.min(height - 1, Math.max(0, Math.round(cy))) * width + Math.min(width - 1, Math.max(0, Math.round(cx)))) * 4
    r = data[i] ?? 0
    g = data[i + 1] ?? 0
    b = data[i + 2] ?? 0
    n = 1
  }
  const rr = Math.round(r / n)
  const gg = Math.round(g / n)
  const bb = Math.round(b / n)
  const hex = `#${[rr, gg, bb].map((channel) => channel.toString(16).padStart(2, "0")).join("").toUpperCase()}`
  return { r: rr, g: gg, b: bb, hex }
}
