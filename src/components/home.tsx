import { useEffect, useRef, useState } from "react"
import { Legend } from "@/components/legend"
import { PhotoPanel } from "@/components/photo-panel"
import { RgbPlot } from "@/components/rgb-plot/rgb-plot"
import { UndoBar } from "@/components/undo-bar"
import { UrlSync } from "@/components/url-sync"
import { SAMPLES, domainCaption, domainFor, rgbDistance } from "@/data/samples"
import { useAnalysis, useCatalog } from "@/state/analysis"

const halfAndHalf = SAMPLES.filter((sample) => sample.product === "Half & half")
const skim = SAMPLES.find((sample) => sample.product === "Skim milk")
const whole = SAMPLES.find((sample) => sample.product === "Whole milk")
const pairGap =
  halfAndHalf.length === 2 && halfAndHalf[0] && halfAndHalf[1] ? rgbDistance(halfAndHalf[0], halfAndHalf[1]) : 0
const splitGap = skim && whole ? rgbDistance(skim, whole) : 0

function PlotHost({ keyboardActive }: { keyboardActive: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const retries = useRef(0)
  const [ready, setReady] = useState(false)
  const [generation, setGeneration] = useState(0)

  useEffect(() => {
    const node = host.current
    if (!node) return
    // A tab opened in the background reports a 0-size box, and Safari will not
    // create a WebGL context until that tab is actually visible.
    const check = () => {
      if (document.visibilityState !== "visible") return
      const box = node.getBoundingClientRect()
      if (box.width > 1 && box.height > 1) setReady(true)
    }
    check()
    const observer = new ResizeObserver(check)
    observer.observe(node)
    document.addEventListener("visibilitychange", check)
    window.addEventListener("focus", check)
    window.addEventListener("pageshow", check)
    return () => {
      observer.disconnect()
      document.removeEventListener("visibilitychange", check)
      window.removeEventListener("focus", check)
      window.removeEventListener("pageshow", check)
    }
  }, [])

  return (
    <div ref={host} className="plot-host">
      {ready ? (
        <RgbPlot
          key={generation}
          keyboardActive={keyboardActive}
          onContextLost={() => {
            if (retries.current >= 2) return
            retries.current += 1
            setGeneration((value) => value + 1)
            setReady(document.visibilityState === "visible")
          }}
        />
      ) : (
        <div className="plot-pending">Preparing the 3D plot…</div>
      )}
    </div>
  )
}

export function Home() {
  const mode = useAnalysis((state) => state.mode)
  const setMode = useAnalysis((state) => state.setMode)
  const hidden = useAnalysis((state) => state.hidden)
  const selectedId = useAnalysis((state) => state.selectedId)
  const addDot = useAnalysis((state) => state.addDot)
  const highlight = useAnalysis((state) => state.highlight)
  const removeDot = useAnalysis((state) => state.removeDot)
  const samples = useCatalog()
  const domain = domainFor(mode, samples)
  const selected = samples.find((sample) => sample.id === selectedId) ?? null
  const allHidden = samples.every((sample) => hidden[sample.id])
  const [note, setNote] = useState<string | null>(null)
  const [plotFocused, setPlotFocused] = useState(false)

  async function copyHex() {
    if (!selected) return
    try {
      await navigator.clipboard.writeText(selected.hex)
      setNote(`${selected.hex} copied.`)
    } catch {
      setNote("Could not copy the HEX code.")
    }
  }

  return (
    <div className="site">
      <UrlSync />
      <UndoBar />
      <header className="masthead">
        <div className="title-row">
          <p className="kicker">Photographic colorimetry</p>
          <div className="title-tools">
            <div className="swatch-row">
              {samples.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  className="swatch swatch-btn"
                  style={{ backgroundColor: sample.hex }}
                  aria-label={`Remove sample ${sample.id}`}
                  onPointerEnter={() => highlight(sample.id)}
                  onFocus={() => highlight(sample.id)}
                  onClick={() => removeDot(sample.id)}
                >
                  <span className="swatch-minus" aria-hidden="true">
                    <svg viewBox="0 0 12 12" focusable="false">
                      <line x1="2.25" y1="6" x2="9.75" y2="6" />
                    </svg>
                  </span>
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-plus" aria-label="Add a sampling point" onClick={addDot}>
              +
            </button>
          </div>
        </div>
        <h1>Chromagraph</h1>
        <p className="lede">Four samples from one photograph, plotted in device red, green, and blue.</p>
      </header>

      <main className="board">
        <PhotoPanel />
        <Legend />
        <section className="panel plot-card" aria-labelledby="plot-heading">
          <h2 id="plot-heading" className="sr-only">
            RGB scatter plot
          </h2>
          <div className="plot-toolbar">
            <div className="segment" role="radiogroup" aria-label="Axis range">
              <label className="seg">
                <input type="radio" name="range" checked={mode === "full"} onChange={() => setMode("full")} />
                Full space
              </label>
              <label className="seg">
                <input type="radio" name="range" checked={mode === "closeup"} onChange={() => setMode("closeup")} />
                Close-up
              </label>
            </div>
          </div>
          <p className={mode === "closeup" ? "range-banner is-zoom" : "range-banner"}>{domainCaption(mode, domain)}</p>
          <div
            id="plot"
            className="plot-frame"
            tabIndex={0}
            role="application"
            aria-label="Interactive 3D scatter plot. Horizontal axis red, vertical axis green, depth axis blue."
            onFocus={() => setPlotFocused(true)}
            onBlur={() => setPlotFocused(false)}
            onPointerDown={(event) => {
              if (event.target instanceof Element && event.target.closest("button, a, input, label")) return
              event.currentTarget.focus({ preventScroll: true })
            }}
          >
            <div className="plot-stage">
              <PlotHost keyboardActive={plotFocused} />
            </div>
            {allHidden ? <p className="plot-empty">Every sample is hidden. Show one from the data list.</p> : null}
          </div>
          <p className="status" aria-live="polite">
            {note}
          </p>
          <div className={selected ? "inspector" : "inspector is-empty"} aria-live="polite">
            {selected ? (
              <>
                <span className="swatch xl" style={{ backgroundColor: selected.hex }} />
                <div>
                  <h3>
                    {selected.id}. {selected.name}
                  </h3>
                  <dl className="channels">
                    <div>
                      <dt className="chan-r">Red</dt>
                      <dd>{selected.r}</dd>
                    </div>
                    <div>
                      <dt className="chan-g">Green</dt>
                      <dd>{selected.g}</dd>
                    </div>
                    <div>
                      <dt className="chan-b">Blue</dt>
                      <dd>{selected.b}</dd>
                    </div>
                  </dl>
                  <p className="hex-line">
                    <button type="button" className="btn btn-small" onClick={() => void copyHex()}>
                      {selected.hex}
                    </button>
                    <span className="hint"> {selected.name}</span>
                    {hidden[selected.id] ? " Hidden in the plot." : null}
                  </p>
                </div>
              </>
            ) : (
              <p className="hint">Tap a point, or a row in Data, to read that sample.</p>
            )}
          </div>
          <p className="hint">Drag to rotate. Pinch or scroll to zoom. Arrow keys rotate when the plot is focused.</p>
        </section>
      </main>
      <section className="verdict" aria-labelledby="verdict-heading">
        <h2 id="verdict-heading">Conclusion</h2>
        <p>Three clusters.</p>
        <ul>
          <li>1 and 3 are both half & half. They are the close pair, {pairGap.toFixed(0)} RGB units apart.</li>
          <li>4 is whole milk, its own cluster, a step away from that pair.</li>
          <li>
            2 is skim milk, its own cluster. It sits {splitGap.toFixed(0)} units from whole milk — farther than the two
            half & halfs are from each other.
          </li>
          <li>
            Half & half makes the coffee lighter than either milk. More cream and less water means less of the dark
            brew shows through, so 1 and 3 sit at the light end.
          </li>
        </ul>
        <p className="disclaimer">
          RGB values are estimates sampled from the photograph. Lighting, white balance, and the camera can shift them.
          They are not spectrophotometer readings.
        </p>
      </section>
      <p className="colophon">Device RGB, 8-bit per channel. Distance is Euclidean in those codes, not CIE ΔE.</p>
    </div>
  )
}
