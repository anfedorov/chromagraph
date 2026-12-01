import { useLayoutEffect } from "react"
import { spotOf, useAnalysis } from "@/state/analysis"
import { setDotsParam, readUrlState, type DotParam } from "@/lib/url-state"

function near(a: number, b: number, eps: number) {
  return Math.abs(a - b) <= eps
}

export function UrlSync() {
  useLayoutEffect(() => {
    const parsed = readUrlState().dots
    if (parsed?.length) useAnalysis.getState().replaceDots(parsed)

    const publish = () => {
      const state = useAnalysis.getState()
      const defaults = [1, 2, 3, 4]
      const dots: DotParam[] = state.order.map((id) => {
        const spot = spotOf(state.spots.main, "main", id)
        return { id, x: spot.x, y: spot.y, radius: spot.radius }
      })
      const stock =
        state.order.length === defaults.length &&
        state.order.every((id, index) => id === defaults[index]) &&
        dots.every((dot) => {
          const base = spotOf({}, "main", dot.id)
          return near(dot.x, base.x, 0.05) && near(dot.y, base.y, 0.05) && near(dot.radius, base.radius, 0.0005)
        })
      setDotsParam(stock ? null : dots)
    }

    let timer = 0
    const unsub = useAnalysis.subscribe((state, prev) => {
      if (state.order === prev.order && state.spots.main === prev.spots.main) return
      window.clearTimeout(timer)
      timer = window.setTimeout(publish, 180)
    })
    return () => {
      unsub()
      window.clearTimeout(timer)
    }
  }, [])
  return null
}
