/**
 * Activity samples share one dataset across the chart and accessible table.
 * @stability unstable
 * @since 0.0.1
 */
import { barY, defineChart } from "@tanstack/charts"
import { Chart } from "@tanstack/charts/react"
import { scaleBand } from "@tanstack/charts/scales/band"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { tableFeatures, useTable } from "@tanstack/react-table"

type Sample = { label: string; value: number }

const features = tableFeatures({})
const columns = [{ accessorKey: "label" }, { accessorKey: "value" }]

/**
 * Display measured counts with an equivalent text alternative.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Activity({ samples, title }: { samples: Array<Sample>; title: string }) {
  const table = useTable({ features, columns, data: samples })
  const definition = defineChart({
    marks: [barY(samples, { x: "label", y: "value", fill: "#578b80", maxThickness: 32, radius: { end: 5 } })],
    scales: { x: { scale: () => scaleBand<string>().padding(.3) }, y: { scale: scaleLinear } }
  })

  return (
    <section>
      <Chart definition={definition} height={170} ariaLabel={title} />
      <table>
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">Count</th>
          </tr>
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id}>
              <th scope="row">{row.original.label}</th>
              <td>{row.original.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
