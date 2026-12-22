/**
 * Time picker example: a reminder time, read back beside a clock icon.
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

/**
 * A reminder time, read back beside a clock icon.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Reminder() {
  const [time, setTime] = useState<number | null>(21 * 60 + 30)

  return (
    <div className="flex w-56 flex-col items-center gap-4">
      <TimePicker value={time} onValueChange={setTime} aria-label="Reminder time" className="w-full" />
      <p className="flex items-center gap-2 text-sm text-fg-muted">
        <ClockIcon aria-hidden="true" className="size-4 text-icon" />
        <span className="tabular-nums">
          {time === null ? "No time yet" : `Reminder at ${CLOCK.format(time * 60_000)}`}
        </span>
      </p>
    </div>
  )
}
