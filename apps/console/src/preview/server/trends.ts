/**
 * The overview's recent readings, drawn from the panel values the other pages read, so both agree on the newest one.
 * @stability unstable
 * @since 0.0.1
 */
import type { Panel, TimeWindow, TrendName, Trends } from "@envoyos/protocol/Telemetry"

import type { World } from "../world/World.ts"

const minute = 60_000

const windows: Record<typeof TimeWindow.Type, number> = {
  "5m": 5 * minute,
  "15m": 15 * minute,
  "1h": 60 * minute,
  "6h": 360 * minute,
  "24h": 1440 * minute
}

const steps = 60
const memoryTotal = 8 * 1024 ** 3

// Two slow waves and a fast one, fixed per step so a screenshot never changes. The result stays within -1 and 1.
const wave = (index: number, seed: number) =>
  (Math.sin(index / 9 + seed) + Math.sin(index / 4 + seed * 2) * 0.5 + Math.sin(index * 1.7 + seed) * 0.4) / 1.9

const level = (value: number, swing: number, seed: number) =>
  Array.from(
    { length: steps },
    (_, index) => index === steps - 1 ? value : Math.max(0, value * (1 + swing * wave(index, seed)))
  )

const growing = (value: number, share: number) =>
  Array.from({ length: steps }, (_, index) => Math.round(value * (1 - share * (1 - index / (steps - 1)) ** 1.4)))

/**
 * The readings of one time window. A new server has only been up for a few minutes, so most of its steps are empty.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const trendsOf = (world: World, since: typeof TimeWindow.Type = "1h"): typeof Trends.Type => {
  const reading = (panel: typeof Panel.Type, value: string) =>
    world.observability.summaries.find((summary) => summary.panel === panel)?.values[value] ?? 0
  const database = reading("database", "database_size_bytes")
  const quiet = world.observability.spans.length === 0
  const requests = quiet ? 24 : reading("overview", "requests")
  const errors = quiet ? 0 : reading("overview", "server_errors")
  const storage = quiet ? 0 : reading("storage", "storage_bytes")
  const series: Record<typeof TrendName.Type, ReadonlyArray<number | null>> = {
    requests: level(requests / steps, 0.6, 1),
    errors: Array.from({ length: steps }, (_, index) => errors && [17, 18, 41].includes(index) ? 1 : 0),
    latency_ms: level(84, 0.35, 2),
    cpu_percent: level(quiet ? 4 : 18, 0.5, 3),
    memory_bytes: level(quiet ? 1_402_844_748 : 3_972_844_748, 0.06, 4),
    database_bytes: growing(database, 0.04),
    jobs_waiting: Array.from({ length: steps }, () => 0),
    storage_bytes: growing(storage, 0.03)
  }

  return {
    from: world.now - windows[since],
    to: world.now,
    memoryTotal,
    series: Object.fromEntries(
      Object.entries(series).map(([name, points]) => [
        name,
        quiet ? points.map((value, index) => index < steps - 8 ? null : value) : points
      ])
    ),
    latest: {
      requests,
      errors,
      latency_ms: 84,
      cpu_percent: quiet ? 4 : 18,
      memory_bytes: quiet ? 1_402_844_748 : 3_972_844_748,
      database_bytes: database,
      jobs_waiting: 0,
      storage_bytes: storage
    }
  }
}
