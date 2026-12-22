/**
 * Recent readings for one measurement on the mounted screen.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Sparkline } from "@envoyos/ui/sparkline"
import { useState } from "react"

import { measurementName, measurementValue } from "../features/observability/model/measurements.ts"
import type { DisplayRecord } from "../lib/displayRecord.ts"

/**
 * A sparkline of a record's first measurement since `since`. It keeps the space empty while the value is not a number.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricTrend({ row, since }: { row: DisplayRecord; since?: string }) {
  const [name, value] = Object.entries(row.values ?? {})[0] ?? [String(row.name), row.value]
  if (row.freshness === "unavailable" || typeof value !== "number") {
    return <span className="block mt-3 h-10" aria-hidden="true" />
  }

  const source = row.scope === "process" ? row.from : since

  return (
    <Trend
      key={[row.scope, source, name].join("/")}
      row={row}
      name={name}
      value={value}
    />
  )
}

function Trend({ row, name, value }: { row: DisplayRecord; name: string; value: number }) {
  const format = useFormat()
  const [history, setHistory] = useState<ReadonlyArray<{ at: number; value: number }>>([])
  const [hover, setHover] = useState<number>()
  const preview = Array.isArray(row.readings)
    ? row.readings.filter((point): point is number => typeof point === "number")
    : undefined

  if (!preview && typeof row.collectedAt === "number" && row.collectedAt > (history.at(-1)?.at ?? -1)) {
    setHistory([...history.slice(-31), { at: row.collectedAt, value }])
  }

  const points = preview ?? history.map((point) => point.value)
  if (points.length < 2) {
    if (preview || typeof row.collectedAt !== "number") {
      return <span aria-hidden="true" className="block mt-3 h-10" />
    }

    return (
      <span role="status" aria-label="Waiting for the next reading" className="mt-3 grid">
        <SkeletonBox width="100%" height={40} />
      </span>
    )
  }

  const time = (index: number) =>
    history[index] ? format.time(history[index].at, { seconds: true }) : "Sample " + (index + 1)
  const range = preview ? points.length + " readings" : time(0) + " – " + time(points.length - 1)
  const label = measurementName(name)

  return (
    <span
      className="relative block mt-3 w-full"
      onPointerMove={(event) => {
        const { left, width } = event.currentTarget.getBoundingClientRect()
        setHover(Math.round(Math.max(0, Math.min(1, (event.clientX - left) / width)) * (points.length - 1)))
      }}
      onPointerLeave={() => setHover(undefined)}
    >
      <span className="sr-only">
        {label} over {range}, ranging from {measurementValue(name, Math.min(...points), format)} to{" "}
        {measurementValue(name, Math.max(...points), format)}
      </span>
      <span aria-hidden="true">
        <Sparkline
          values={points}
          className={"h-10 w-full " +
            (row.id === "errors" ? "text-ember" : row.id === "storage" ? "text-sky" : "text-accent")}
        />
      </span>
      {hover !== undefined && hover < points.length && (
        <span
          className="absolute top-0 h-10 border-l border-icon-muted pointer-events-none"
          style={{ left: hover / (points.length - 1) * 100 + "%" }}
        >
          <span
            className={"absolute bottom-full z-10 rounded-md border border-hairline bg-panel shadow-lg px-2 py-1 text-xs text-fg whitespace-nowrap " +
              (hover < points.length / 2 ? "left-0" : "right-0")}
          >
            {measurementValue(name, points[hover], format)} at {time(hover)}
          </span>
        </span>
      )}
    </span>
  )
}
