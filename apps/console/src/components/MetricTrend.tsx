/**
 * Recent readings for one measurement on the mounted screen.
 * @stability unstable
 * @since 0.0.1
 */
import { Sparkline } from "@envoyos/ui/sparkline"
import { useState } from "react"

import { measurementName, measurementValue } from "../lib/measurements.ts"
import type { Entry } from "../lib/records.ts"

/** @stability unstable */
export function MetricTrend({ row, since }: { row: Entry; since?: string }) {
  const [name, value] = Object.entries(row.values ?? {})[0] ?? [String(row.name), row.value]
  if (row.freshness === "unavailable" || typeof value !== "number") return null

  const source = row.scope === "process" ? row.from : since
  return (
    <Trend
      key={[row.scope, source, name].join("/")}
      row={row}
      name={name}
      value={value}
      detailed={since !== undefined}
    />
  )
}

function Trend({ row, name, value, detailed }: { row: Entry; name: string; value: number; detailed: boolean }) {
  const [history, setHistory] = useState<ReadonlyArray<{ at: number; value: number }>>([])
  const [hover, setHover] = useState<number>()
  const preview = Array.isArray(row.readings)
    ? row.readings.filter((point): point is number => typeof point === "number")
    : undefined

  if (!preview && typeof row.collectedAt === "number" && row.collectedAt > (history.at(-1)?.at ?? -1)) {
    setHistory([...history.slice(-31), { at: row.collectedAt, value }])
  }

  const points = preview ?? history.map((point) => point.value)
  if (points.length < 2) return null

  const time = (index: number) =>
    history[index] ? new Date(history[index].at).toLocaleTimeString() : "Sample " + (index + 1)
  const range = time(0) + " – " + time(points.length - 1)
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
        {label} · {range} · {measurementValue(name, Math.min(...points))} to{" "}
        {measurementValue(name, Math.max(...points))}
      </span>
      <span aria-hidden="true">
        <Sparkline
          points={points}
          className={"h-10 w-full " +
            (row.id === "errors" ? "text-ember" : row.id === "storage" ? "text-sky" : "text-accent")}
        />
      </span>
      {detailed && (
        <span className="flex justify-between gap-2 text-[10px] text-fg-muted tabular-nums">
          <span>{label}</span>
          <span>{range}</span>
        </span>
      )}
      {hover !== undefined && (
        <span
          className="absolute top-0 h-10 border-l border-icon-muted pointer-events-none"
          style={{ left: hover / (points.length - 1) * 100 + "%" }}
        >
          <span
            className={"absolute bottom-full z-10 rounded-md border border-hairline bg-panel shadow-lg px-2 py-1 text-xs text-fg whitespace-nowrap " +
              (hover < points.length / 2 ? "left-0" : "right-0")}
          >
            {time(hover)} · {measurementValue(name, points[hover])}
          </span>
        </span>
      )}
    </span>
  )
}
