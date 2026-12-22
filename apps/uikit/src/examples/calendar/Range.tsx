/**
 * Calendar example: pick the first and last day of a sprint and count its days.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Calendar } from "@envoyos/ui/calendar"
import { CalendarDaysIcon } from "@envoyos/ui/icons"
import { TextMorph } from "@envoyos/ui/text-morph"

const SHORT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })

const MS_PER_DAY = 86_400_000

// ISO dates are calendar days; reading them at local midnight keeps the weekday right in every time zone.
const dateOf = (iso: string) => new Date(`${iso}T00:00:00`)

/**
 * Pick the first and last day of a sprint and count its days.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Range() {
  const [range, setRange] = useState<[string, string] | null>(["2026-12-08", "2026-12-14"])

  const days = range === null
    ? 0
    : Math.round((dateOf(range[1]).getTime() - dateOf(range[0]).getTime()) / MS_PER_DAY) + 1

  return (
    <div className="flex flex-col items-center gap-4">
      <Calendar
        mode="range"
        value={range}
        onValueChange={(next) => {
          setRange(Array.isArray(next) && next.length === 2 ? [next[0] ?? "", next[1] ?? ""] : null)
        }}
        weekStartsOn={1}
      />
      <p className="flex items-center gap-2 text-sm text-fg-muted">
        <CalendarDaysIcon aria-hidden="true" className="size-4 text-icon" />
        <TextMorph className="tabular-nums">
          {range === null ?
            "Pick the first and last day" :
            `${SHORT.format(dateOf(range[0]))} to ${SHORT.format(dateOf(range[1]))}, ${days} days`}
        </TextMorph>
      </p>
    </div>
  )
}
