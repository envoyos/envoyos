/**
 * The labelled numbers at the top of the observability pages.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { Status } from "@envoyos/ui/status"
import type { ReactNode } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { display } from "../../../lib/displayValue.ts"
import { measurement, metricLabel, type Reading } from "../model/measurements.ts"

/**
 * A row of `MetricReading`s. Its columns have one width on every page, so the numbers line up from page to page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ReadingRow({ bare = false, children }: { bare?: boolean; children: ReactNode }) {
  return (
    <dl
      className={"grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-x-4 gap-y-3 px-4 py-3 empty:hidden" +
        (bare ? "" : " rounded-xl border border-hairline bg-panel/40")}
    >
      {children}
    </dl>
  )
}

const tones = { danger: "text-danger-fg", warning: "text-warning-fg", plain: "" } as const

/**
 * One labelled value. `null` shows as a dash. A `tone` colours a count that asks for attention, never a zero.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricReading({ name, value, tone = "plain", note, title }: {
  name: string
  value: ReactNode
  tone?: keyof typeof tones
  note?: string | undefined
  title?: string | undefined
}) {
  return (
    <div className="grid min-w-0 content-start gap-0.5 wrap-anywhere" title={title}>
      <dt className="text-xs text-fg-muted">{name}</dt>
      <dd className={"text-lg leading-7 font-medium tracking-tight tabular-nums " + tones[tone]}>
        {value ?? "—"}
        {note && (
          <small className="block text-[11px] leading-4 font-normal tracking-normal text-fg-muted">{note}</small>
        )}
      </dd>
    </div>
  )
}

/**
 * The mark of a reading the provider has no value for yet, as on a new install. It is not a failure.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NotReported() {
  return <Status kind="neutral">Not reported yet</Status>
}

/**
 * A row of counters. Workspace readings carry metric keys, so they get a label and unit; `sampled` readings already
 * carry their display name. Each name in `unavailable` shows as a counter whose source failed. Staleness shows once
 * on the page, not per counter.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricCounters({ readings, sampled = false, truncated = false, unavailable = [] }: {
  readings: ReadonlyArray<Reading>
  sampled?: boolean
  truncated?: boolean
  unavailable?: ReadonlyArray<string>
}) {
  const format = useFormat()
  if (!readings.length && !unavailable.length) return null

  const text = ({ name, unit, value }: Reading) => {
    if (value === null) return null
    if (unit === "ms") return display("durationMs", value, format)

    return sampled ? display("", value, format) : measurement(name, value, format)
  }

  return (
    <ReadingRow>
      {readings.map((row) => (
        <MetricReading
          key={row.name + (row.operation ?? "")}
          name={sampled ? row.name : metricLabel(row.name)}
          title={row.operation}
          tone={row.name === "server_errors" && row.value ? "danger" : "plain"}
          value={row.freshness === "unavailable" ? <NotReported /> : text(row)}
          note={sampled && truncated && row.unit !== "ms" && row.freshness !== "unavailable"
            ? "From the newest records"
            : undefined}
        />
      ))}
      {unavailable.map((name) => <MetricReading key={name} name={name} value={<StatusValue name="Unavailable" />} />)}
    </ReadingRow>
  )
}
