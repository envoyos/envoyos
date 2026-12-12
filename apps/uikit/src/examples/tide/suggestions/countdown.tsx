import { useState } from "react"

import { TimerIcon } from "lucide-react"
import { useInterval } from "usehooks-ts"

import { cn } from "@envoyos/ui/lib/cn"
import { timeLeft } from "../time-words.ts"

const MINUTE = 60_000
/** The window's last stretch: the countdown turns quiet, the best moment is nearly gone. */
const CLOSING = 15 * MINUTE

/** Where a reply window stands at a moment. */
export type CountdownPhase = "open" | "closing" | "closed" | "expired"

/**
 * Where a reply window stands at `now`, and what it counts down to: to `closesAt` (two hours after the post) while it
 * is open, quietly in its last 15 minutes, then to `expiresAt`, then nothing.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export const countdownOf = (
  now: number,
  closesAt: number,
  expiresAt: number
): { readonly phase: CountdownPhase; readonly until: number | null } => {
  if (now < closesAt) return { phase: closesAt - now <= CLOSING ? "closing" : "open", until: closesAt }
  if (now < expiresAt) return { phase: "closed", until: expiresAt }
  return { phase: "expired", until: null }
}

const wordsOf = (phase: CountdownPhase, left: string | null): string => {
  switch (phase) {
    case "open":
    case "closing":
      return `Closes in ${left}`
    case "closed":
      return `Closed, ${left} left`
    case "expired":
      return "Expired"
  }
}

/**
 * How long a reply window has: "Closes in 1h 40m" until two hours after the post, quiet in its last 15 minutes, then
 * "Closed, 21h left" until the suggestion expires. Ticks every second in its last hour and every half minute before.
 * From a small screen up its width is held, so nothing around it moves as the words change.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function Countdown({ closesAt, expiresAt, className }: {
  readonly closesAt: Date
  readonly expiresAt: Date
  readonly className?: string
}) {
  const [now, setNow] = useState(() => Date.now())
  const { phase, until } = countdownOf(now, closesAt.getTime(), expiresAt.getTime())
  const remaining = until === null ? 0 : until - now
  useInterval(() => setNow(Date.now()), until === null ? null : remaining < 60 * MINUTE ? 1000 : 30_000)

  const left = until === null ? null : timeLeft(new Date(now), new Date(until))
  return (
    <span
      data-phase={phase}
      className={cn(
        "inline-flex shrink-0 items-center sm:min-w-[8.5rem] gap-1.5 text-[13px] leading-[18px] tabular whitespace-nowrap",
        phase === "open" ? "font-medium text-fg [&_svg]:text-accent-700 dark:[&_svg]:text-accent" : "text-fg-muted",
        className
      )}
    >
      <TimerIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span role="timer">{wordsOf(phase, left)}</span>
    </span>
  )
}
