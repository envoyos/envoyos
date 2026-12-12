/**
 * Count the returned run states without extrapolating beyond the server window.
 * @stability unstable
 * @since 0.0.1
 */
import { Chart } from "@envoyos/ui/chart"

import { type Entry, state } from "../../../lib/records.ts"

/**
 * Read the same totals in the description without using the chart.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function RunVolume({ rows }: { rows: ReadonlyArray<Entry> }) {
  const counts = new Map<string, number>()

  for (const row of rows) {
    const status = state(row)
    counts.set(status, (counts.get(status) ?? 0) + 1)
  }

  return (
    <section className="px-5 py-4 overflow-x-auto">
      <Chart
        type="bar"
        label="Recent runs by status"
        height={128}
        description={Array.from(counts, ([status, count]) => status + " " + count).join(", ")}
        labels={[...counts.keys()]}
        series={[{ key: "runs", label: "Runs", values: [...counts.values()] }]}
      />
    </section>
  )
}
