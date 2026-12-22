/**
 * Time picker example: office hours, with the times outside them disabled and a bar for availability.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { ClockIcon } from "@envoyos/ui/icons"
import { TimePicker } from "@envoyos/ui/time-picker"

// The value is minutes after midnight, so format it as a UTC time to name it without a time zone shift.
const CLOCK = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC"
})

const outsideHours = (minutes: number) => minutes < 9 * 60 || minutes >= 18 * 60

const availability = (minutes: number) => {
  if (outsideHours(minutes)) return 0
  if (minutes < 12 * 60) return 0.75
  if (minutes < 14 * 60) return 0.25

  return 1
}

/**
 * Office hours, with the times outside them disabled and a bar for availability.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function OfficeHours() {
  const [time, setTime] = useState<number | null>(null)

  return (
    <div className="flex w-56 flex-col items-center gap-4">
      <TimePicker
        value={time}
        onValueChange={setTime}
        isDisabled={outsideHours}
        shading={availability}
        placeholder="Pick a time"
        aria-label="Call time"
        className="w-full"
      />
      <p className="flex items-center gap-2 text-sm text-fg-muted">
        <ClockIcon aria-hidden="true" className="size-4 text-icon" />
        <span className="tabular-nums">
          {time === null ? "09:00 to 18:00" : `Call at ${CLOCK.format(time * 60_000)}`}
        </span>
      </p>
    </div>
  )
}
