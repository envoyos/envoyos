/**
 * Recent readings for one measurement on the mounted screen.
 * @stability unstable
 * @since 0.0.1
 */
import { Sparkline } from "@envoyos/ui/sparkline"
import { useState } from "react"

import type { Entry } from "../lib/records.ts"

/**
 * Keep a bounded series of distinct samples. A single reading cannot establish a trend.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricTrend({ row }: { row: Entry }) {
  const value = row.value ?? Object.values(row.values ?? {})[0]
  const [history, setHistory] = useState<{ at: number; points: ReadonlyArray<number> }>({ at: -1, points: [] })

  if (row.freshness === "unavailable" || typeof value !== "number") return null

  if (typeof row.collectedAt === "number" && row.collectedAt > history.at) {
    setHistory({ at: row.collectedAt, points: [...history.points.slice(-31), value] })
  }

  const points = Array.isArray(row.readings)
    ? row.readings.filter((point): point is number => typeof point === "number")
    : history.points
  return (
    <Sparkline
      points={points}
      className={"mt-3 h-10 w-full " +
        (row.id === "errors" ? "text-ember" : row.id === "storage" ? "text-sky" : "text-accent")}
    />
  )
}
