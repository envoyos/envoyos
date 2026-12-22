/**
 * Date picker example: a due date from today on, read back with how many days are left.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  DatePicker,
  DatePickerClear,
  DatePickerContent,
  DatePickerInput,
  DatePickerTrigger
} from "@envoyos/ui/date-picker"
import { CalendarDaysIcon } from "@envoyos/ui/icons"
import { TextMorph } from "@envoyos/ui/text-morph"

const DAY = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" })

const MS_PER_DAY = 86_400_000

// ISO dates are calendar days; reading them at local midnight keeps the weekday right in every time zone.
const dateOf = (iso: string) => new Date(`${iso}T00:00:00`)

// Built from local parts: toISOString would give tomorrow's date to evenings west of UTC.
function isoOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")

  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * A due date from today on, read back with how many days are left.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Single() {
  const [due, setDue] = useState<string | null>(null)

  // Read during render, so a tab left open overnight moves on to the new day.
  const today = isoOf(new Date())
  const days = due === null ? 0 : Math.round((dateOf(due).getTime() - dateOf(today).getTime()) / MS_PER_DAY)

  return (
    <div className="flex w-full max-w-80 flex-col gap-3">
      <DatePicker value={due} onValueChange={(next) => setDue(typeof next === "string" ? next : null)} min={today}>
        <DatePickerInput aria-label="Due on" placeholder="Due date" />
        <DatePickerClear />
        <DatePickerTrigger />
        <DatePickerContent />
      </DatePicker>
      <p className="flex items-center gap-2 text-sm text-fg-muted">
        <CalendarDaysIcon aria-hidden="true" className="size-4 text-icon" />
        <TextMorph className="tabular-nums">
          {due === null ?
            "No due date" :
            days === 0 ?
            "Due today" :
            `Due ${DAY.format(dateOf(due))}, in ${days === 1 ? "1 day" : `${days} days`}`}
        </TextMorph>
      </p>
    </div>
  )
}
