import { useState } from "react"
import { CartesianGrid, LabelList, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts"
import { type AxisKey, domainFor } from "@/data/samples"
import { useAnalysis, useCatalog } from "@/state/analysis"

const PAIRS: { id: string; x: AxisKey; y: AxisKey; label: string }[] = [
  { id: "rg", x: "r", y: "g", label: "Red \u00d7 green" },
  { id: "rb", x: "r", y: "b", label: "Red \u00d7 blue" },
  { id: "gb", x: "g", y: "b", label: "Green \u00d7 blue" },
]

const AXIS_NAME: Record<AxisKey, string> = { r: "R", g: "G", b: "B" }

function Dot(props: { cx?: number; cy?: number; payload?: { hex?: string } }) {
  const { cx, cy, payload } = props
  if (cx == null || cy == null) return null
  return <circle cx={cx} cy={cy} r={4.5} fill={payload?.hex ?? "#1c1915"} stroke="#1c1915" strokeWidth={1} />
}

export function RgbFallback({ reason }: { reason: string }) {
  const mode = useAnalysis((state) => state.mode)
  const hidden = useAnalysis((state) => state.hidden)
  const select = useAnalysis((state) => state.select)
  const [pairId, setPairId] = useState(PAIRS[0]?.id ?? "rg")
  const pair = PAIRS.find((item) => item.id === pairId) ?? PAIRS[0]
  const catalog = useCatalog()
  const domain = domainFor(mode, catalog)
  if (!pair) return null

  const data = catalog.filter((sample) => !hidden[sample.id]).map((sample) => ({
    ...sample,
    x: sample[pair.x],
    y: sample[pair.y],
  }))

  return (
    <div className="fallback">
      <p className="hint">{reason} A flat projection is shown instead.</p>
      <div className="segment" role="radiogroup" aria-label="Projection plane">
        {PAIRS.map((item) => (
          <label key={item.id} className="seg">
            <input
              type="radio"
              name="plane"
              checked={pairId === item.id}
              onChange={() => setPairId(item.id)}
            />
            {item.label}
          </label>
        ))}
      </div>
      <div className="chart-slot">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 16, right: 12, bottom: 8, left: 0 }}>
            <CartesianGrid stroke="#e0d8cc" />
            <XAxis
              type="number"
              dataKey="x"
              name={AXIS_NAME[pair.x]}
              domain={domain[pair.x]}
              tick={{ fill: "#6e675e", fontSize: 12 }}
              label={{ value: AXIS_NAME[pair.x], position: "insideBottom", offset: -2, fill: "#1c1915" }}
            />
            <YAxis
              type="number"
              dataKey="y"
              name={AXIS_NAME[pair.y]}
              domain={domain[pair.y]}
              width={44}
              tick={{ fill: "#6e675e", fontSize: 12 }}
              label={{ value: AXIS_NAME[pair.y], angle: -90, position: "insideLeft", fill: "#1c1915" }}
            />
            <ZAxis range={[80, 80]} />
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              content={({ payload }) => {
                const row = payload?.[0]?.payload as (typeof data)[number] | undefined
                if (!row) return null
                return (
                  <div className="chart-tip">
                    <strong>{row.name}</strong>
                    <span>
                      {row.r}, {row.g}, {row.b} \u00b7 {row.hex}
                    </span>
                  </div>
                )
              }}
            />
            <Scatter data={data} shape={<Dot />} onClick={(row) => select((row as { id: number }).id)}>
              <LabelList dataKey="id" position="top" offset={6} fill="#1c1915" fontSize={12} />
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
