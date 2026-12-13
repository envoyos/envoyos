import { useMemo } from "react"

import type { SpendAgainstCap } from "@envoyos/tide-domain/api/ModelsApi"
import { GaugeIcon } from "lucide-react"

import { cn } from "../../lib/cn.ts"

type Spend = typeof SpendAgainstCap.Type

/** Where the meter starts to show: 80% of the day's or the month's cap. */
const SHOWN_FROM = 0.8

/** The meter's reading: the fuller of the day and the month, and whether the models have stopped. */
export interface SpendReading {
  readonly share: number
  readonly cap: "day" | "month"
  readonly paused: boolean
  readonly words: string
}

const shareOf = (spend: Spend) =>
  spend.capMicros === null ? 0 : spend.capMicros === 0 ? 1 : spend.spentMicros / spend.capMicros

/**
 * The reading for the day's and month's spend, or `null` under 80% of both. The month wins a tie, since it resets
 * last.
 */
export const spendReading = ({ day, month }: { readonly day: Spend; readonly month: Spend }): SpendReading | null => {
  const cap = shareOf(month) >= shareOf(day) ? "month" : "day"
  const share = cap === "month" ? shareOf(month) : shareOf(day)
  if (share < SHOWN_FROM) return null
  const paused = share >= 1
  const words = paused
    ? `Models paused until ${cap === "day" ? "midnight UTC" : "next month"}.`
    : `Models used ${Math.floor(share * 100)}% of ${cap === "day" ? "today's" : "this month's"} budget.`
  return { share, cap, paused, words }
}

function Track({ reading }: { readonly reading: SpendReading }) {
  const style = useMemo(() => ({ width: `${Math.min(1, reading.share) * 100}%` }), [reading.share])
  return (
    <span aria-hidden="true" className="h-1.5 w-9 shrink-0 overflow-hidden rounded-full bg-field-2">
      <span
        style={style}
        className={cn("block h-full rounded-full", reading.paused ? "bg-danger" : "bg-warning")}
      />
    </span>
  )
}

/**
 * The models' spend in Home's header, from 80% of the day's or the month's budget: a short bar and the reading in
 * words ("Models used 82% of today's budget.", "Models paused until midnight UTC."). Below 80% it draws nothing.
 */
export function SpendMeter({ day, month, className }: {
  readonly day: Spend
  readonly month: Spend
  readonly className?: string
}) {
  const reading = spendReading({ day, month })
  if (reading === null) return null
  return (
    <p
      data-slot="spend-meter"
      data-paused={reading.paused || undefined}
      className={cn(
        "flex min-w-0 items-center gap-2 text-[13px] leading-[18px] text-pretty",
        reading.paused ? "text-fg" : "text-fg-muted",
        className
      )}
    >
      <GaugeIcon
        aria-hidden="true"
        className={cn("size-4 shrink-0", reading.paused ? "text-danger-fg" : "text-icon")}
      />
      <Track reading={reading} />
      <span className="min-w-0">{reading.words}</span>
    </p>
  )
}
