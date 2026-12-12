import { useMemo, useState } from "react"

import * as DateTime from "effect/DateTime"
import type { XPoll } from "../../domain/x/XPost.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { compactCount } from "../figure.tsx"
import { timeLeft } from "../time-words.ts"

const share = (votes: number, total: number): number => total === 0 ? 0 : Math.round((votes / total) * 100)

/** "1.2K votes, 3h left", "12 votes, final results", or what is known of it. */
const statusOf = (poll: XPoll, total: number | null, now: Date): string => {
  const left = poll.endsAt === null ? null : timeLeft(now, DateTime.toDate(poll.endsAt))
  const ended = poll.final || (poll.endsAt !== null && left === null)
  const when = ended ? "final results" : left === null ? null : `${left} left`
  const votes = total === null ? null : `${compactCount(total)} ${total === 1 ? "vote" : "votes"}`
  const line = [votes, when].filter((part) => part !== null).join(", ")
  return line.charAt(0).toUpperCase() + line.slice(1)
}

/**
 * A post's poll as X shows it: once votes are known, each choice with its share as a bar (the leader's stronger) and
 * the total; while X hides them, the choices as X's outlined pills. Then how long is left, or that it ended. tide only
 * shows it: voting happens on X.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function PostPoll(
  { poll, now, className }: { readonly poll: XPoll; readonly now?: Date; readonly className?: string }
) {
  const [opened] = useState(() => new Date())
  const counted = poll.choices.every((choice) => choice.votes !== null)
  const total = poll.choices.reduce((sum, choice) => sum + (choice.votes ?? 0), 0)
  const most = Math.max(...poll.choices.map((choice) => choice.votes ?? 0))
  const status = statusOf(poll, counted ? total : null, now ?? opened)
  const bars = useMemo(
    () => poll.choices.map((choice) => ({ width: `${share(choice.votes ?? 0, total)}%` })),
    [poll.choices, total]
  )

  return (
    <div data-slot="post-poll" className={cn("flex flex-col gap-2", className)}>
      <ul className="flex flex-col gap-1.5">
        {poll.choices.map((choice, index) => {
          if (!counted) {
            return (
              <li
                key={choice.label}
                className="grid h-9 place-items-center truncate rounded-full px-4 text-[15px] leading-5 font-bold text-x-link shadow-[inset_0_0_0_1px_var(--color-border-strong)]"
              >
                {choice.label}
              </li>
            )
          }
          const percent = share(choice.votes ?? 0, total)
          const leads = total > 0 && choice.votes === most
          return (
            <li
              key={choice.label}
              className="relative flex h-8 items-center justify-between gap-3 px-3 text-[15px] leading-5"
            >
              <span
                aria-hidden="true"
                style={bars[index]}
                className={cn("absolute inset-y-0 left-0 rounded-[4px]", leads ? "bg-accent-300" : "bg-bg-3")}
              />
              <span className={cn("relative truncate text-fg", leads && "font-bold")}>{choice.label}</span>
              <span className={cn("relative shrink-0 text-fg tabular", leads && "font-bold")}>{percent}%</span>
            </li>
          )
        })}
      </ul>
      {status === "" ? null : <p className="text-[14px] leading-5 text-fg-muted">{status}</p>}
    </div>
  )
}
