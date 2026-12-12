import { useState } from "react"

import * as DateTime from "effect/DateTime"
import { HourglassIcon } from "lucide-react"
import { TextMorph } from "torph/react"
import { useInterval } from "usehooks-ts"

import { cn } from "@envoyos/ui/lib/cn"
import { timeLeft } from "../time-words.ts"

const HOUR = 60 * 60 * 1000

// A 16px ring: radius 6.25 on a 1.5px stroke keeps it inside its box.
const RADIUS = 6.25
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** What is left of the window, as a ring that empties clockwise. Decorative: the text beside it says the same. */
function Ring({ left }: { readonly left: number }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 shrink-0 -rotate-90">
      <circle cx="8" cy="8" r={RADIUS} fill="none" strokeWidth="1.5" className="stroke-current opacity-25" />
      <circle
        cx="8"
        cy="8"
        r={RADIUS}
        fill="none"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray={CIRCUMFERENCE}
        strokeDashoffset={CIRCUMFERENCE * (1 - left)}
        className="stroke-current transition-[stroke-dashoffset] duration-500 ease-snappy motion-reduce:transition-none"
      />
    </svg>
  )
}

/**
 * How long a suggestion stays worth posting, counting down: every second in its last hour, every half minute before.
 * Given when its window opened (`from`), a ring beside it empties as the time runs out. Its last hour turns it amber;
 * past its end it reads "Expired".
 */
export function Expiry({
  expiresAt,
  from,
  className
}: {
  readonly expiresAt: DateTime.DateTime
  /** When the window opened, usually when the suggestion was made; without it there is no ring. */
  readonly from?: DateTime.DateTime
  readonly className?: string
}) {
  const end = DateTime.toDate(expiresAt)
  const [now, setNow] = useState(() => new Date())
  const remaining = end.getTime() - now.getTime()
  useInterval(() => setNow(new Date()), remaining <= 0 ? null : remaining < HOUR ? 1000 : 30_000)

  const left = timeLeft(now, end)
  const urgent = left !== null && remaining < HOUR
  const length = from === undefined ? 0 : end.getTime() - DateTime.toEpochMillis(from)
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[13px] leading-[18px] font-medium tabular whitespace-nowrap",
        urgent ? "text-warning-fg" : "text-fg-muted",
        className
      )}
    >
      {length > 0 ?
        <Ring left={Math.min(1, Math.max(0, remaining / length))} /> :
        <HourglassIcon aria-hidden="true" className="size-3.5 shrink-0" />}
      <span className="sr-only">{left === null ? "Expired" : `Expires in ${left}`}</span>
      <TextMorph aria-hidden="true">{left === null ? "Expired" : `${left} left`}</TextMorph>
    </span>
  )
}
