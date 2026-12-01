import { useEffect, useRef, useState, type ChangeEvent } from "react"
import { MAX_POINTS, RADIUS_STEP, clampRadius } from "@/data/samples"
import { averageDisk, readPhoto } from "@/lib/sample-photo"
import { spotOf, useAnalysis, useCatalog, usePhotoKey } from "@/state/analysis"

export function PhotoPanel() {
  const selectedId = useAnalysis((state) => state.selectedId)
  const select = useAnalysis((state) => state.select)
  const alt = useAnalysis((state) => state.alt)
  const pointCount = useAnalysis((state) => state.pointCount)
  const setPointCount = useAnalysis((state) => state.setPointCount)
  const commitReading = useAnalysis((state) => state.commitReading)
  const photo = usePhotoKey()
  const stored = useAnalysis((state) => state.spots[photo])
  const samples = useCatalog()
  const pending = useAnalysis((state) => state.pending)
  const frameRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const pixels = useRef<ImageData | null>(null)
  const dragging = useRef<number | null>(null)
  const moved = useRef(false)
  const hoverRef = useRef<number | null>(null)
  const lastTap = useRef<{ id: number; at: number } | null>(null)
  const [hoverId, setHoverId] = useState<number | null>(null)
  const [focusId, setFocusId] = useState<number | null>(null)
  const [dragId, setDragId] = useState<number | null>(null)
  const [frameWidth, setFrameWidth] = useState(0)
  const [modifier, setModifier] = useState(false)
  const [coarse, setCoarse] = useState(false)
  const [photoTick, setPhotoTick] = useState(0)
  const [upload, setUpload] = useState<{ url: string; name: string } | null>(null)
  const replacePhoto = useRef(false)
  hoverRef.current = hoverId

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const measure = () => setFrameWidth(frame.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [alt])

  useEffect(() => {
    const image = imageRef.current
    if (!image) return
    const capture = () => {
      pixels.current = readPhoto(image)
      setPhotoTick((tick) => tick + 1)
    }
    if (image.complete) capture()
    image.addEventListener("load", capture)
    return () => image.removeEventListener("load", capture)
  }, [alt, upload?.url])

  useEffect(() => {
    const down = (event: KeyboardEvent) => setModifier(event.metaKey || event.ctrlKey)
    const up = (event: KeyboardEvent) => setModifier(event.metaKey || event.ctrlKey)
    const blur = () => setModifier(false)
    window.addEventListener("keydown", down)
    window.addEventListener("keyup", up)
    window.addEventListener("blur", blur)
    return () => {
      window.removeEventListener("keydown", down)
      window.removeEventListener("keyup", up)
      window.removeEventListener("blur", blur)
    }
  }, [])

  useEffect(() => {
    const query = window.matchMedia("(pointer: coarse)")
    const apply = () => setCoarse(query.matches)
    apply()
    query.addEventListener("change", apply)
    return () => query.removeEventListener("change", apply)
  }, [])

  useEffect(() => {
    return () => {
      if (upload) URL.revokeObjectURL(upload.url)
    }
  }, [upload])

  useEffect(() => {
    if (!replacePhoto.current || !pixels.current) return
    replacePhoto.current = false
    const state = useAnalysis.getState()
    for (const id of state.order) {
      const spot = spotOf(state.spots[photo], photo, id)
      commit(id, spot.x, spot.y, spot.radius)
    }
  }, [photoTick, photo])

  function onPhotoFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file || !file.type.startsWith("image/")) return
    replacePhoto.current = true
    setUpload({ url: URL.createObjectURL(file), name: file.name })
  }

  function useBundledPhoto() {
    replacePhoto.current = true
    setUpload(null)
  }

  function sampleAt(x: number, y: number, radius: number) {
    if (!pixels.current && imageRef.current?.complete) pixels.current = readPhoto(imageRef.current)
    const photoData = pixels.current
    if (!photoData) return null
    return averageDisk(photoData, x, y, clampRadius(radius))
  }

  function commit(id: number, x: number, y: number, radius: number) {
    const color = sampleAt(x, y, radius)
    if (!color) return
    commitReading(photo, id, { x, y, radius }, color)
  }

  useEffect(() => {
    for (const id of pending) {
      const spot = spotOf(useAnalysis.getState().spots.main, "main", id)
      commit(id, spot.x, spot.y, spot.radius)
    }
  }, [pending, photoTick])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const onWheel = (event: WheelEvent) => {
      if (!event.metaKey && !event.ctrlKey) return
      const id = hoverRef.current
      if (id == null) return
      event.preventDefault()
      const spot = spotOf(useAnalysis.getState().spots[photo], photo, id)
      const pixelsDelta =
        event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * frame.clientHeight : event.deltaY
      commit(id, spot.x, spot.y, spot.radius * Math.exp(-pixelsDelta * 0.0025))
    }
    frame.addEventListener("wheel", onWheel, { passive: false })
    return () => frame.removeEventListener("wheel", onWheel)
  }, [commitReading, photo])

  const activeId = hoverId ?? focusId

  useEffect(() => {
    if (activeId == null) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
      const target = event.target
      if (target instanceof HTMLElement && target.closest("#plot, input, textarea, select")) return
      event.preventDefault()
      const spot = spotOf(useAnalysis.getState().spots[photo], photo, activeId)
      const next = spot.radius + (event.key === "ArrowUp" ? RADIUS_STEP : -RADIUS_STEP)
      commit(activeId, spot.x, spot.y, next)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [activeId, commitReading, photo])

  function pointFromEvent(event: { clientX: number; clientY: number }) {
    const frame = frameRef.current
    if (!frame) return null
    const rect = frame.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) return null
    const x = Math.min(100, Math.max(0, ((event.clientX - rect.left) / rect.width) * 100))
    const y = Math.min(100, Math.max(0, ((event.clientY - rect.top) / rect.height) * 100))
    return { x, y }
  }

  return (
    <section className="panel section-block" aria-labelledby="photo-heading">
      <div className="section-head">
        <h2 id="photo-heading">Photograph</h2>
        <label className="btn btn-small file-btn">
          Replace photograph
          <input type="file" accept="image/*" onChange={onPhotoFile} />
        </label>
      </div>
      <figure className="photo-figure">
        <div className="photo-frame" ref={frameRef}>
          <img
            ref={imageRef}
            src={upload?.url ?? `${import.meta.env.BASE_URL}${alt ? "alt.jpg" : "samples.jpg"}`}
            alt={
              upload
                ? `Uploaded photograph ${upload.name}, with movable sampling points.`
                : alt
                  ? "Alternate photograph of the four liquids, with movable sampling points."
                  : "Four plates of liquid on a gray cloth, numbered 1 top left, 2 top right, 3 bottom left, and 4 bottom right."
            }
            className="photo-preview"
            draggable={false}
            onLoad={(event) => {
              pixels.current = readPhoto(event.currentTarget)
              setPhotoTick((tick) => tick + 1)
            }}
          />
          <ol className="photo-labels">
            {samples.map((sample) => {
              const spot = spotOf(stored, photo, sample.id)
              const selected = selectedId === sample.id
              const showArea = activeId === sample.id || dragId === sample.id
              const diameter = 2 * spot.radius * frameWidth
              const armed = dragId === sample.id || (modifier && hoverId === sample.id)
              return (
                <li
                  key={sample.id}
                  style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                  onPointerEnter={() => setHoverId(sample.id)}
                  onPointerLeave={() => setHoverId((current) => (current === sample.id ? null : current))}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return
                    const command = event.metaKey || event.ctrlKey
                    let drag = command
                    if (event.pointerType === "touch") {
                      const now = performance.now()
                      const prev = lastTap.current
                      drag = Boolean(prev && prev.id === sample.id && now - prev.at < 400)
                      lastTap.current = { id: sample.id, at: now }
                    }
                    if (!drag) return
                    event.preventDefault()
                    event.stopPropagation()
                    dragging.current = sample.id
                    moved.current = false
                    setDragId(sample.id)
                    event.currentTarget.setPointerCapture(event.pointerId)
                  }}
                  onPointerMove={(event) => {
                    if (dragging.current !== sample.id) return
                    const next = pointFromEvent(event)
                    if (!next) return
                    moved.current = true
                    const radius = spotOf(useAnalysis.getState().spots[photo], photo, sample.id).radius
                    commit(sample.id, next.x, next.y, radius)
                  }}
                  onPointerUp={(event) => {
                    if (dragging.current !== sample.id) return
                    dragging.current = null
                    setDragId(null)
                    const next = pointFromEvent(event)
                    if (next && moved.current) {
                      const radius = spotOf(useAnalysis.getState().spots[photo], photo, sample.id).radius
                      commit(sample.id, next.x, next.y, radius)
                    }
                    if (moved.current) {
                      window.setTimeout(() => {
                        moved.current = false
                      }, 0)
                    }
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                      event.currentTarget.releasePointerCapture(event.pointerId)
                    }
                  }}
                >
                  {showArea ? (
                    <span
                      className={armed ? "sample-aperture is-solid" : "sample-aperture"}
                      style={{ width: diameter, height: diameter }}
                      aria-hidden="true"
                    />
                  ) : null}
                  <button
                    type="button"
                    className={
                      armed
                        ? "photo-label is-armed"
                        : selected
                          ? "photo-label is-selected"
                          : "photo-label"
                    }
                    aria-pressed={selected}
                    aria-label={
                      coarse
                        ? `Select sample ${sample.id}. Double-tap and drag to move it.`
                        : `Select sample ${sample.id}. Command-drag to move. Command-scroll, or the up and down arrows, changes the sampled area.`
                    }
                    style={{ cursor: modifier ? "grab" : undefined }}
                    onFocus={() => setFocusId(sample.id)}
                    onBlur={() => setFocusId((current) => (current === sample.id ? null : current))}
                    onClick={() => {
                      if (moved.current) {
                        moved.current = false
                        return
                      }
                      select(sample.id)
                    }}
                  >
                    {sample.id}
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
        {alt ? (
          <div className="point-count">
            <button
              type="button"
              className="btn btn-small"
              onClick={() => setPointCount(pointCount - 1)}
              disabled={pointCount <= 1}
              aria-label="Fewer sampling points"
            >
              −
            </button>
            <span>
              {pointCount} sampling {pointCount === 1 ? "point" : "points"}
            </span>
            <button
              type="button"
              className="btn btn-small"
              onClick={() => setPointCount(pointCount + 1)}
              disabled={pointCount >= MAX_POINTS}
              aria-label="More sampling points"
            >
              +
            </button>
          </div>
        ) : (
          <figcaption>1 top left, 2 top right, 3 bottom left, 4 bottom right.</figcaption>
        )}
        <p className="hint">
          {coarse
            ? "Double-tap and drag a point to move it."
            : "⌘-drag a point to move it. ⌘-scroll, or the up and down arrows, changes its area."}
          {upload ? ` Reading ${upload.name} on this device only.` : ""}
        </p>
        {upload ? (
          <button type="button" className="btn btn-small" onClick={useBundledPhoto}>
            Use the original photograph
          </button>
        ) : null}
      </figure>
    </section>
  )
}
