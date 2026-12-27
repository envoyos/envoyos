/**
 * The overview's chart cards and how each one reads.
 * @stability unstable
 * @since 0.0.1
 */
import type { TrendName, Trends } from "@envoyos/protocol/Telemetry"
import type { Format } from "@envoyos/ui/format"

import type { TrendTone } from "../../../components/Trend.tsx"

/**
 * One chart card. `page` is where it leads and `unit` follows the headline value.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Card {
  readonly name: typeof TrendName.Type
  readonly label: string
  readonly page: "metrics" | "infrastructure" | "database" | "storage" | "errors"
  readonly unit: string
  readonly tone: TrendTone
  readonly describe: (value: number, format: Format) => string
  /** A quiet value at the right of the headline, such as a total. */
  readonly note?: (trends: typeof Trends.Type, format: Format) => string | undefined
}

const milliseconds = (value: number, format: Format) => format.duration(value)
const percent = (value: number, format: Format) => format.number(Math.round(value)) + "%"
const bytes = (value: number, format: Format) => format.bytes(value)
const whole = (value: number, format: Format) => format.number(Math.round(value))

/**
 * The chart cards in reading order.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const cards: ReadonlyArray<Card> = [
  {
    name: "latency_ms",
    label: "Response time",
    page: "metrics",
    unit: "for 95% of requests",
    tone: "accent",
    describe: milliseconds,
    note: ({ latest }, format) =>
      latest.requests === undefined ? undefined : whole(latest.requests, format) + " requests"
  },
  { name: "cpu_percent", label: "CPU", page: "infrastructure", unit: "used", tone: "accent", describe: percent },
  {
    name: "memory_bytes",
    label: "Memory",
    page: "infrastructure",
    unit: "used",
    tone: "accent",
    describe: bytes,
    note: ({ memoryTotal }, format) => "of " + bytes(memoryTotal, format)
  },
  { name: "storage_bytes", label: "Files", page: "storage", unit: "stored", tone: "sky", describe: bytes },
  { name: "database_bytes", label: "Database", page: "database", unit: "stored", tone: "leaf", describe: bytes },
  { name: "errors", label: "Errors", page: "errors", unit: "in this period", tone: "ember", describe: whole }
]

/**
 * The points a card draws. A step the server was not running for is left out, so the line starts at the first reading.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const pointsOf = ({ from, to, series }: typeof Trends.Type, name: typeof TrendName.Type) => {
  const steps = series[name] ?? []
  const step = (to - from) / Math.max(1, steps.length)

  return steps.flatMap((value, index) => value === null ? [] : [{ at: from + (index + 1) * step, value }])
}
