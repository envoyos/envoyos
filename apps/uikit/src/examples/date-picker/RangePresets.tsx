/**
 * Date picker example: a sprint's first and last day, with presets beside the calendar.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  DatePicker,
  DatePickerContent,
  DatePickerInput,
  DatePickerPreset,
  DatePickerSeparator,
  DatePickerTrigger
} from "@envoyos/ui/date-picker"
import { CalendarDaysIcon } from "@envoyos/ui/icons"
import { TextMorph } from "@envoyos/ui/text-morph"

const MS_PER_DAY = 86_400_000

// ISO dates are calendar days; reading them at local midnight keeps the weekday right in every time zone.
const dateOf = (iso: string) => new Date(`${iso}T00:00:00`)

// Built from local parts: toISOString would give tomorrow's date to evenings west of UTC.
function isoIn(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)

  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")

  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * A sprint's first and last day, with presets beside the calendar.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function RangePresets() {
  const [range, setRange] = useState<[string, string] | null>(null)

  // Read during render, so a tab left open overnight moves on to the new day.
  const today = isoIn(0)
  const days = range === null
    ? 0
    : Math.round((dateOf(range[1]).getTime() - dateOf(range[0]).getTime()) / MS_PER_DAY) + 1

  const presets = (
    <>
      <DatePickerPreset value={[today, isoIn(7)]}>Next 7 days</DatePickerPreset>
      <DatePickerPreset value={[today, isoIn(30)]}>Next 30 days</DatePickerPreset>
      <DatePickerPreset value={[today, isoIn(90)]}>Next 90 days</DatePickerPreset>
    </>
  )

  return (
    <div className="flex w-full max-w-96 flex-col gap-3">
      <DatePicker
        mode="range"
        value={range}
        onValueChange={(next) => setRange(Array.isArray(next) ? next : null)}
        min={today}
      >
        <DatePickerInput aria-label="Sprint starts" placeholder="Starts" />
        <DatePickerSeparator />
        <DatePickerInput end aria-label="Sprint ends" placeholder="Ends" />
        <DatePickerTrigger />
        <DatePickerContent presets={presets} />
      </DatePicker>
      <p className="flex items-center gap-2 text-sm text-fg-muted">
        <CalendarDaysIcon aria-hidden="true" className="size-4 text-icon" />
        <TextMorph className="tabular-nums">
          {range === null ? "Pick a range or a preset" : `A ${days} day sprint`}
        </TextMorph>
      </p>
    </div>
  )
}
