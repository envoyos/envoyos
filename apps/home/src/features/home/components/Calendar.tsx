/**
 * The calendar behind the desktop bar's clock.
 * @stability unstable
 * @since 0.0.1
 */
import { useNow } from "@envoyos/react/Browser"
import { Button } from "@envoyos/ui/button"
import { Calendar as Month } from "@envoyos/ui/calendar"
import { useFormat } from "@envoyos/ui/format-provider"
import { useState } from "react"

import { noonOf, useDayFormat } from "../hooks/useDayFormat.ts"

/** @internal */
export function Calendar() {
  const now = useNow(15000)
  const format = useFormat()
  const days = useDayFormat()
  const today = format.dayKey(now)
  const [value, select] = useState(today)
  const [month, browse] = useState(today.slice(0, 7))

  return (
    <div className="mx-auto flex w-full flex-col items-center gap-3 p-4">
      <time dateTime={now.toISOString()} className="flex w-full flex-col gap-1 px-1 text-[13px] text-fg-muted">
        {format.date(now, { weekday: true, width: "long" })}
        <span className="text-2xl font-medium tracking-tight text-ink tabular-nums">{format.time(now)}</span>
      </time>
      <Month
        bare
        fixedWeeks
        aria-label="Calendar"
        month={month}
        onMonthChange={browse}
        today={today}
        value={value}
        onValueChange={(next) => {
          if (typeof next === "string") select(next)
        }}
        {...format.settings.locale ? { locale: format.settings.locale } : {}}
        {...format.settings.timeZone ? { timeZone: format.settings.timeZone } : {}}
      />
      <div className="flex w-full items-center justify-between gap-3 border-t border-hairline pt-3 text-xs text-fg-muted">
        <time dateTime={value}>{days.date(noonOf(value), { year: "always" })}</time>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            browse(today.slice(0, 7))
            select(today)
          }}
        >
          Today
        </Button>
      </div>
    </div>
  )
}
