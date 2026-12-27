/**
 * Recent readings for one measurement on the mounted screen.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { useState } from "react"

import { measurementName, measurementValue } from "../features/observability/model/measurements.ts"
import type { DisplayRecord } from "../lib/displayRecord.ts"
import { Trend } from "./Trend.tsx"

/**
 * A sparkline of a record's first measurement since `since`. It draws once the page has two readings, and until then
 * says so in the same space.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricTrend({ row, since }: { row: DisplayRecord; since?: string }) {
  const [name, value] = Object.entries(row.values ?? {})[0] ?? [String(row.name), row.value]

  if (row.freshness === "unavailable" || typeof value !== "number") {
    return <span className="mt-3 block h-12" aria-hidden="true" />
  }

  const source = row.scope === "process" ? row.from : since

  return <History key={[row.scope, source, name].join("/")} row={row} name={name} value={value} />
}

function History({ row, name, value }: { row: DisplayRecord; name: string; value: number }) {
  const format = useFormat()
  const [history, setHistory] = useState<ReadonlyArray<{ at: number; value: number }>>([])
  const fixed = Array.isArray(row.readings)
    ? row.readings.filter((point): point is number => typeof point === "number")
    : undefined

  if (!fixed && typeof row.collectedAt === "number" && row.collectedAt > (history.at(-1)?.at ?? -1)) {
    setHistory([...history.slice(-31), { at: row.collectedAt, value }])
  }

  const points = fixed ?? history.map((point) => point.value)

  if (points.length < 2) {
    return <span className="mt-3 flex h-12 items-end text-xs text-fg-subtle">Draws after the next reading</span>
  }

  return (
    <span className="mt-3 block">
      <Trend
        label={measurementName(name)}
        values={points}
        tone={row.id === "errors" ? "ember" : row.id === "storage" ? "sky" : "accent"}
        describe={(point) => measurementValue(name, point, format)}
        when={(index) => {
          const at = history[index]?.at

          return at === undefined ? "reading " + (index + 1) : format.time(at, { seconds: true })
        }}
      />
    </span>
  )
}
