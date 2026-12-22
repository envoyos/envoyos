/**
 * Button group example: a week pager that steps through calendar weeks.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { ButtonGroup, ButtonGroupSeparator } from "@envoyos/ui/button-group"
import { ChevronLeftIcon, ChevronRightIcon } from "@envoyos/ui/icons"

const SHORT_DATE = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" })

/**
 * A week pager that steps through calendar weeks.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WeekPager() {
  const [weekOffset, setWeekOffset] = useState(0)

  // Step by calendar days, not by 24-hour blocks, so a daylight saving change never shifts the week.
  const start = new Date(2026, 11, 7)
  start.setDate(start.getDate() + weekOffset * 7)

  const end = new Date(start)
  end.setDate(end.getDate() + 6)

  return (
    <div className="flex flex-col items-center gap-2">
      <ButtonGroup aria-label="Week">
        <Button
          variant="secondary"
          size="icon"
          aria-label="Previous week"
          onClick={() => setWeekOffset((offset) => offset - 1)}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <ButtonGroupSeparator />
        <Button variant="secondary" onClick={() => setWeekOffset(0)} disabled={weekOffset === 0}>
          This week
        </Button>
        <ButtonGroupSeparator />
        <Button
          variant="secondary"
          size="icon"
          aria-label="Next week"
          onClick={() => setWeekOffset((offset) => offset + 1)}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </ButtonGroup>
      <span className="text-[13px] text-fg-muted tabular" aria-live="polite">
        {SHORT_DATE.format(start)} to {SHORT_DATE.format(end)}
      </span>
    </div>
  )
}
