import { spotOf, useAnalysis, useCatalog, usePhotoKey } from "@/state/analysis"

export function Legend() {
  const selectedId = useAnalysis((state) => state.selectedId)
  const select = useAnalysis((state) => state.select)
  const samples = useCatalog()
  const photo = usePhotoKey()
  const stored = useAnalysis((state) => state.spots[photo])

  return (
    <section className="panel section-block data-panel" aria-labelledby="legend-heading">
      <div className="section-head">
        <h2 id="legend-heading">Data</h2>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">
              <span className="sr-only">Color</span>
            </th>
            <th scope="col">Sample</th>
            <th className="num" scope="col">
              R
            </th>
            <th className="num" scope="col">
              G
            </th>
            <th className="num" scope="col">
              B
            </th>
            <th className="num" scope="col">
              Radius
            </th>
            <th className="hex" scope="col">
              HEX
            </th>
          </tr>
        </thead>
        <tbody>
          {samples.map((sample) => {
            const selected = selectedId === sample.id
            const radius = spotOf(stored, photo, sample.id).radius * 100
            return (
              <tr
                key={sample.id}
                className={selected ? "is-selected" : undefined}
                tabIndex={0}
                aria-selected={selected}
                onClick={() => select(sample.id)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return
                  event.preventDefault()
                  select(sample.id)
                }}
              >
                <th scope="row">{sample.id}</th>
                <td>
                  <span className="swatch" style={{ backgroundColor: sample.hex }} />
                </td>
                <td>{sample.name}</td>
                <td className="num">{sample.r}</td>
                <td className="num">{sample.g}</td>
                <td className="num">{sample.b}</td>
                <td className="num">{radius.toFixed(1)}%</td>
                <td className="hex">{sample.hex}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}