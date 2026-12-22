/**
 * Calendar example: pick a due date and read it back as a sentence.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Calendar } from "@envoyos/ui/calendar"
import { CalendarDaysIcon } from "@envoyos/ui/icons"
import { TextMorph } from "@envoyos/ui/text-morph"

const DAY = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" })

// ISO dates are calendar days; reading them at local midnight keeps the weekday right in every time zone.
const dateOf = (iso: string) => new Date(`${iso}T00:00:00`)

/**
 * Pick a due date and read it back as a sentence.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Single() {
  const [day, setDay] = useState<string | null>("2026-12-18")

  return (
    <div className="flex flex-col items-center gap-4">
      <Calendar value={day} onValueChange={(next) => setDay(typeof next === "string" ? next : null)} weekStartsOn={1} />
      <p className="flex items-center gap-2 text-sm text-fg-muted">
        <CalendarDaysIcon aria-hidden="true" className="size-4 text-icon" />
        <TextMorph className="tabular-nums">
          {day === null ? "No due date" : `Due ${DAY.format(dateOf(day))}`}
        </TextMorph>
      </p>
    </div>
  )
}
