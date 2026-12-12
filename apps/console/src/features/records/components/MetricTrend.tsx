/**
 * Recent readings for one measurement on the mounted screen.
 * @stability unstable
 * @since 0.0.1
 */
import { useId, useState } from "react"

import type { Entry } from "../model/records.ts"

/**
 * Keep a bounded series of distinct samples. A single reading cannot establish a trend.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricTrend({ row }: { row: Entry }) {
  const gradient = useId()
  const value = row.value ?? Object.values(row.values ?? {})[0]
  const [history, setHistory] = useState<{ at: number; points: ReadonlyArray<number> }>({ at: -1, points: [] })

  if (row.freshness === "unavailable" || typeof value !== "number") return null

  if (typeof row.collectedAt === "number" && row.collectedAt > history.at) {
    setHistory({ at: row.collectedAt, points: [...history.points.slice(-31), value] })
  }

  const points = Array.isArray(row.readings)
    ? row.readings.filter((point): point is number => typeof point === "number")
    : history.points
  if (points.length < 2) return null

  const min = Math.min(...points)
  const range = Math.max(...points) - min
  const path = points.map((point, i) =>
    (i ? "L" : "M") + i * 240 / (points.length - 1) + " " + (range ? 36 - 32 * (point - min) / range : 20)
  ).join(" ")

  return (
    <svg
      role="img"
      aria-label={"Last " + points.length + " samples, minimum " + min + ", maximum " + (min + range)}
      className={"mt-3 h-10 w-full " +
        (row.id === "errors" ? "text-ember" : row.id === "storage" ? "text-sky" : "text-accent")}
      viewBox="0 0 240 40"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".2" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + " L240 40 H0Z"} fill={"url(#" + gradient + ")"} />
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        vectorEffect="non-scaling-stroke"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}
