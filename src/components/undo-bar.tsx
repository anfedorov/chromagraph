import { useEffect, useRef, useState } from "react"
import { useAnalysis } from "@/state/analysis"

function shortcutLabel(): string {
  if (typeof navigator === "undefined") return "Ctrl+Z"
  const platform = navigator.platform || ""
  const agent = navigator.userAgent || ""
  return /Mac|iPhone|iPad|iPod/.test(platform) || /Mac OS|iPhone|iPad/.test(agent) ? "⌘Z" : "Ctrl+Z"
}

export function UndoBar() {
  const undo = useAnalysis((state) => state.undo)
  const undoRemove = useAnalysis((state) => state.undoRemove)
  const [shortcut, setShortcut] = useState("Ctrl+Z")
  const [phase, setPhase] = useState<"hidden" | "in" | "out">("hidden")
  const seen = useRef(0)
  const timers = useRef<number[]>([])
  const [ticket, setTicket] = useState(0)

  useEffect(() => {
    setShortcut(shortcutLabel())
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "z" && event.key !== "Z") return
      if (!event.metaKey && !event.ctrlKey) return
      const target = event.target
      if (target instanceof HTMLElement && target.closest("input, textarea, select")) return
      event.preventDefault()
      if (event.shiftKey) useAnalysis.getState().redoRemove()
      else useAnalysis.getState().undoRemove()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  useEffect(() => {
    return () => {
      for (const id of timers.current) window.clearTimeout(id)
    }
  }, [])

  useEffect(() => {
    const clearTimers = () => {
      for (const id of timers.current) window.clearTimeout(id)
      timers.current = []
    }
    if (undo.length > seen.current) {
      clearTimers()
      setTicket((value) => value + 1)
      setPhase("in")
      timers.current = [
        window.setTimeout(() => setPhase("out"), 10000),
        window.setTimeout(() => setPhase("hidden"), 10400),
      ]
    } else if (undo.length === 0) {
      clearTimers()
      setPhase("hidden")
    }
    seen.current = undo.length
  }, [undo.length])

  if (phase === "hidden") return null

  return (
    <div key={ticket} className={phase === "out" ? "undo-pop is-leaving" : "undo-pop"} role="status">
      <button type="button" className="btn btn-small" onClick={undoRemove}>
        Undo
      </button>
      <p>Sample removed. Press {shortcut} to put it back.</p>
    </div>
  )
}
