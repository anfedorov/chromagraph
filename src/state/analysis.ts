import { useMemo } from "react"
import { create } from "zustand"
import {
  DEFAULT_RADIUS,
  applyColors,
  baseSample,
  clampRadius,
  type Mode,
  type Sample,
  type SampleColor,
} from "@/data/samples"
import type { Shot } from "@/lib/plot-export"
import { ALT_SPOTS, DEFAULT_SPOTS } from "@/data/samples"
import type { DotParam } from "@/lib/url-state"

export const plotCapture: { current: (() => Shot | null) | null } = { current: null }

export type PhotoKey = "main" | "alt"

export interface Spot {
  x: number
  y: number
  radius: number
}

export interface RemovedDot {
  id: number
  index: number
  spot: Spot
  color?: SampleColor
}

function percent(value: string): number {
  return Number.parseFloat(value)
}

function defaultSpot(photo: PhotoKey, id: number): Spot {
  const table = photo === "alt" ? ALT_SPOTS : DEFAULT_SPOTS
  const spot = table[id]
  return {
    x: spot ? percent(spot.x) : 50,
    y: spot ? percent(spot.y) : 50,
    radius: DEFAULT_RADIUS,
  }
}

interface AnalysisState {
  mode: Mode
  hidden: Record<number, boolean>
  selectedId: number | null
  resetToken: number
  alt: boolean
  pointCount: number
  order: number[]
  undo: RemovedDot[]
  redo: RemovedDot[]
  pending: number[]
  nextId: number
  spots: Record<PhotoKey, Record<number, Spot>>
  colors: Record<PhotoKey, Record<number, SampleColor>>
  setMode: (mode: Mode) => void
  toggleSample: (id: number) => void
  select: (id: number | null) => void
  highlight: (id: number) => void
  resetCamera: () => void
  loadAlt: () => void
  setPointCount: (count: number) => void
  commitReading: (photo: PhotoKey, id: number, spot: Spot, color: SampleColor) => void
  addDot: () => void
  removeDot: (id: number) => void
  undoRemove: () => void
  redoRemove: () => void
  replaceDots: (dots: DotParam[]) => void
}

export const useAnalysis = create<AnalysisState>((set) => ({
  mode: "closeup",
  hidden: {},
  selectedId: null,
  resetToken: 0,
  alt: false,
  pointCount: 4,
  order: [1, 2, 3, 4],
  undo: [],
  redo: [],
  pending: [],
  nextId: 5,
  spots: { main: {}, alt: {} },
  colors: { main: {}, alt: {} },
  setMode: (mode) => set({ mode }),
  toggleSample: (id) =>
    set((state) => ({
      hidden: { ...state.hidden, [id]: !state.hidden[id] },
    })),
  select: (id) =>
    set((state) => {
      const selectedId = id != null && state.selectedId === id ? null : id
      return {
        selectedId,
        hidden: selectedId == null ? state.hidden : { ...state.hidden, [selectedId]: false },
      }
    }),
  highlight: (id) =>
    set((state) => ({
      selectedId: id,
      hidden: { ...state.hidden, [id]: false },
    })),
  resetCamera: () => set((state) => ({ resetToken: state.resetToken + 1 })),
  loadAlt: () => set((state) => ({ alt: !state.alt, pointCount: state.alt ? state.pointCount : 4 })),
  setPointCount: (count) => set({ pointCount: Math.min(8, Math.max(1, count)) }),
  commitReading: (photo, id, spot, color) =>
    set((state) => ({
      spots: {
        ...state.spots,
        [photo]: {
          ...state.spots[photo],
          [id]: { x: spot.x, y: spot.y, radius: clampRadius(spot.radius) },
        },
      },
      colors: {
        ...state.colors,
        [photo]: { ...state.colors[photo], [id]: color },
      },
      pending: state.pending.filter((item) => item !== id),
      redo: [],
    })),
  addDot: () =>
    set((state) => {
      const id = state.nextId
      const n = state.order.length
      const spot: Spot = {
        x: Math.min(86, 16 + (n % 5) * 14),
        y: Math.min(82, 18 + (Math.floor(n / 5) % 4) * 16 + (n % 2) * 6),
        radius: DEFAULT_RADIUS,
      }
      return {
        nextId: id + 1,
        order: [...state.order, id],
        pending: [...state.pending, id],
        spots: { ...state.spots, main: { ...state.spots.main, [id]: spot } },
        redo: [],
      }
    }),
  removeDot: (id) =>
    set((state) => {
      const index = state.order.indexOf(id)
      if (index < 0) return state
      const spot = state.spots.main[id] ?? defaultSpot("main", id)
      return {
        order: state.order.filter((item) => item !== id),
        undo: [...state.undo, { id, index, spot, color: state.colors.main[id] }],
        redo: [],
        selectedId: state.selectedId === id ? null : state.selectedId,
      }
    }),
  undoRemove: () =>
    set((state) => {
      const last = state.undo[state.undo.length - 1]
      if (!last || state.order.includes(last.id)) return state
      const order = state.order.slice()
      order.splice(Math.min(last.index, order.length), 0, last.id)
      return {
        order,
        undo: state.undo.slice(0, -1),
        redo: [...state.redo, last],
        spots: { ...state.spots, main: { ...state.spots.main, [last.id]: last.spot } },
        colors: last.color
          ? { ...state.colors, main: { ...state.colors.main, [last.id]: last.color } }
          : state.colors,
      }
    }),
  redoRemove: () =>
    set((state) => {
      const last = state.redo[state.redo.length - 1]
      if (!last) return state
      const index = state.order.indexOf(last.id)
      if (index < 0) return { redo: state.redo.slice(0, -1) }
      const spot = state.spots.main[last.id] ?? last.spot
      return {
        order: state.order.filter((item) => item !== last.id),
        undo: [...state.undo, { id: last.id, index, spot, color: state.colors.main[last.id] ?? last.color }],
        redo: state.redo.slice(0, -1),
        selectedId: state.selectedId === last.id ? null : state.selectedId,
      }
    }),
  replaceDots: (dots) =>
    set((state) => {
      const main: Record<number, Spot> = {}
      for (const dot of dots) main[dot.id] = { x: dot.x, y: dot.y, radius: clampRadius(dot.radius) }
      const ids = dots.map((dot) => dot.id)
      return {
        order: ids,
        nextId: Math.max(state.nextId, ...ids) + 1,
        spots: { ...state.spots, main },
        colors: { ...state.colors, main: {} },
        pending: ids,
        undo: [],
        redo: [],
      }
    }),
}))

export function usePhotoKey(): PhotoKey {
  return useAnalysis((state) => (state.alt ? "alt" : "main"))
}

export function spotOf(spots: Readonly<Record<number, Spot>>, photo: PhotoKey, id: number): Spot {
  return spots[id] ?? defaultSpot(photo, id)
}

export function useCatalog(): Sample[] {
  const order = useAnalysis((state) => state.order)
  const colors = useAnalysis((state) => state.colors.main)
  return useMemo(
    () => applyColors(order.map((id) => baseSample(id)), colors),
    [colors, order],
  )
}
