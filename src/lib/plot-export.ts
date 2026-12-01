import type { Domain, Mode } from "@/data/samples"
import { PLOT } from "@/lib/plot-theme"

export interface ShotLabel {
  text: string
  x: number
  y: number
  kind: "tick" | "axis" | "sample"
  color: string
  hex?: string
}

export interface ShotLegendItem {
  text: string
  hex: string
}

export interface Shot {
  dataUrl: string
  cssWidth: number
  cssHeight: number
  labels: ShotLabel[]
  legend: ShotLegendItem[]
  mode: Mode
  domain: Domain
  hiddenCount: number
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("Could not read the plot image."))
    image.src = src
  })
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

export async function composePlotPng(shot: Shot): Promise<Blob> {
  const image = await loadImage(shot.dataUrl)
  const dpr = image.width / Math.max(shot.cssWidth, 1)
  const footerCss = 168
  const canvas = document.createElement("canvas")
  canvas.width = image.width
  canvas.height = image.height + Math.round(footerCss * dpr)
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("Could not open a 2D canvas.")

  ctx.fillStyle = PLOT.clear
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0)
  drawFooter(ctx, image.height, canvas.width, dpr, shot)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
  if (!blob) throw new Error("Could not encode the PNG.")
  return blob
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  top: number,
  width: number,
  dpr: number,
  shot: Shot,
) {
  const pad = 18 * dpr
  ctx.fillStyle = PLOT.surface
  ctx.fillRect(0, top, width, ctx.canvas.height - top)
  ctx.strokeStyle = PLOT.border
  ctx.lineWidth = Math.max(1, dpr)
  ctx.beginPath()
  ctx.moveTo(0, top + 0.5)
  ctx.lineTo(width, top + 0.5)
  ctx.stroke()

  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.fillStyle = PLOT.ink
  ctx.font = `600 ${15 * dpr}px "Source Sans 3", sans-serif`
  ctx.fillText("Chromagraph  \u00b7  device RGB", pad, top + 26 * dpr)

  const { r, g, b } = shot.domain
  const range =
    shot.mode === "full"
      ? "Full space  \u00b7  R 0\u2013255  \u00b7  G 0\u2013255  \u00b7  B 0\u2013255"
      : `Close-up  \u00b7  R ${r[0]}\u2013${r[1]}  \u00b7  G ${g[0]}\u2013${g[1]}  \u00b7  B ${b[0]}\u2013${b[1]}`
  ctx.fillStyle = PLOT.muted
  ctx.font = `500 ${12 * dpr}px "Source Sans 3", sans-serif`
  ctx.fillText(range, pad, top + 48 * dpr)

  const samples = shot.legend
  samples.forEach((label, index) => {
    const y = top + (74 + index * 22) * dpr
    ctx.fillStyle = label.hex
    roundRect(ctx, pad, y - 6 * dpr, 12 * dpr, 12 * dpr, 2 * dpr)
    ctx.fill()
    ctx.fillStyle = PLOT.ink
    ctx.font = `600 ${12 * dpr}px "Source Sans 3", sans-serif`
    ctx.fillText(label.text, pad + 20 * dpr, y)
  })

  if (shot.hiddenCount > 0) {
    ctx.fillStyle = PLOT.muted
    ctx.font = `500 ${11 * dpr}px "Source Sans 3", sans-serif`
    ctx.fillText(`${shot.hiddenCount} hidden`, pad, top + 158 * dpr)
  }
}

export async function saveBlob(
  blob: Blob,
  filename: string,
): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], filename, { type: blob.type || "application/octet-stream" })
  const nav = typeof navigator === "undefined" ? undefined : navigator
  if (nav?.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename })
      return "shared"
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled"
    }
  }

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.rel = "noopener"
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2500)
  return "downloaded"
}
