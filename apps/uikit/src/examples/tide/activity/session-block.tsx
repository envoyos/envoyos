import { type ReactNode, useId, useMemo } from "react"

import { differenceInMinutes, format } from "date-fns"
import * as DateTime from "effect/DateTime"
import type { BrowsingSession } from "../../domain/activity/Activity.ts"

import { Badge } from "@envoyos/ui/badge"
import { cn } from "@envoyos/ui/lib/cn"
import { SESSION_STYLE } from "./session-summary.tsx"

const PERCENT = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 0 })

/**
 * How long a session lasted, in words a person says: "under a minute", "18 min", "1 h 12 min".
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const sessionLength = (session: Pick<BrowsingSession, "startedAt" | "endedAt">): string => {
  const minutes = differenceInMinutes(DateTime.toDate(session.endedAt), DateTime.toDate(session.startedAt))
  if (minutes < 1) return "under a minute"
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest} min`
}

/**
 * One browsing session with what was done in it: when and how long, how it went, a bar of the posts read against
 * those engaged with, then its rows (`ActivityRow`s) as a list.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function SessionBlock({
  session,
  children,
  className
}: {
  readonly session: BrowsingSession
  /** The session's rows: `<ActivityRow>` elements. */
  readonly children: ReactNode
  readonly className?: string
}) {
  const heading = useId()
  const start = DateTime.toDate(session.startedAt)
  const end = DateTime.toDate(session.endedAt)
  const style = SESSION_STYLE[session.style]
  const engaged = session.read === 0 ? 0 : Math.min(1, session.engaged / session.read)
  const fill = useMemo(() => ({ width: `${engaged * 100}%` }), [engaged])

  return (
    <section
      data-slot="session-block"
      aria-labelledby={heading}
      className={cn("rounded-[14px] bg-bg shadow-card dark:bg-bg-2", className)}
    >
      <header className="flex flex-col gap-3 px-4 pt-4 pb-3.5 shadow-[inset_0_-1px_0_var(--color-hairline)] sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <h3 id={heading} className="text-[15px] leading-5 font-semibold text-fg tabular">
            {format(start, "HH:mm")} to {format(end, "HH:mm")}
            <span className="font-normal text-fg-muted">{`, ${sessionLength(session)}`}</span>
          </h3>
          <Badge tone={style.tone} size="sm">{style.label}</Badge>
        </div>
        <div className="flex flex-col gap-1.5">
          {/* The line under it says the same in words. */}
          <div aria-hidden="true" className="flex h-1.5 w-full overflow-hidden rounded-full bg-bg-3">
            <span className="h-full rounded-full bg-accent transition-[width] duration-500 ease-snappy" style={fill} />
          </div>
          <p className="flex flex-wrap gap-x-3 text-[13px] leading-[18px] text-fg-muted tabular">
            <span>{session.pages} {session.pages === 1 ? "page" : "pages"}</span>
            <span>{session.read} read</span>
            <span className="text-accent-700 dark:text-accent">
              {session.engaged} engaged
              {session.engagedShare === null ? "" : ` (${PERCENT.format(session.engagedShare)})`}
            </span>
          </p>
        </div>
      </header>
      <ul className="px-4 sm:px-5 [&>li+li]:shadow-[inset_0_1px_0_var(--color-hairline)]">{children}</ul>
    </section>
  )
}
