/**
 * Calendar example: book a call on a weekday from a first available date.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Calendar } from "@envoyos/ui/calendar"
import { CalendarDaysIcon } from "@envoyos/ui/icons"
import { TextMorph } from "@envoyos/ui/text-morph"

const WEEKENDS = { weekday: [0, 6] } as const

const DAY = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" })

// ISO dates are calendar days; reading them at local midnight keeps the weekday right in every time zone.
const dateOf = (iso: string) => new Date(`${iso}T00:00:00`)

/**
 * Book a call on a weekday from a first available date.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Limits() {
  const [day, setDay] = useState<string | null>(null)

  return (
    <div className="flex flex-col items-center gap-4">
      <Calendar
        value={day}
        onValueChange={(next) => setDay(typeof next === "string" ? next : null)}
        min="2026-12-07"
        unavailable={WEEKENDS}
        weekStartsOn={1}
      />
      <p className="flex items-center gap-2 text-sm text-fg-muted">
        <CalendarDaysIcon aria-hidden="true" className="size-4 text-icon" />
        <TextMorph className="tabular-nums">
          {day === null ? "Weekdays from December 7" : `Call booked for ${DAY.format(dateOf(day))}`}
        </TextMorph>
      </p>
    </div>
  )
}
