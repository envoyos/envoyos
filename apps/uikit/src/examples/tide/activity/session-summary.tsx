import { useMemo } from "react"

import { differenceInMinutes, format } from "date-fns"
import * as DateTime from "effect/DateTime"
import type { BrowsingSession } from "../../domain/activity/Activity.ts"

import { Badge } from "@envoyos/ui/badge"
import { cn } from "@envoyos/ui/lib/cn"
import { Figure } from "../figure.tsx"
import { type Stat, StatStrip } from "../overview/stat-strip.tsx"

/** How a session went, as a badge: its label and tone. */
export const SESSION_STYLE = {
  scrolling: { label: "Mostly scrolling", tone: "neutral" },
  reading: { label: "Mostly reading", tone: "info" },
  engaging: { label: "Engaging", tone: "live" }
} as const

const PERCENT = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 0 })

/**
 * A browsing session at a glance: when and how long, how it went, and what was opened, read and engaged with.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function SessionSummary(
  { session, className }: { readonly session: BrowsingSession; readonly className?: string }
) {
  const start = DateTime.toDate(session.startedAt)
  const end = DateTime.toDate(session.endedAt)
  const minutes = Math.max(1, differenceInMinutes(end, start))
  const style = SESSION_STYLE[session.style]
  const stats = useMemo<ReadonlyArray<Stat>>(() => [
    { label: "Pages", value: <Figure value={session.pages} /> },
    { label: "Read", value: <Figure value={session.read} /> },
    {
      label: "Engaged",
      value: <Figure value={session.engaged} />,
      ...(session.engagedShare === null ? {} : { detail: `${PERCENT.format(session.engagedShare)} of reads` })
    }
  ], [session])

  return (
    <section
      data-slot="session-summary"
      aria-label={`Session from ${format(start, "HH:mm")} to ${format(end, "HH:mm")}`}
      className={cn("flex flex-col gap-4 rounded-[10px] bg-bg p-5 shadow-card dark:bg-bg-2", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[15px] leading-5 font-semibold text-fg tabular">
          {format(start, "HH:mm")} to {format(end, "HH:mm")}
          <span className="font-normal text-fg-muted">{`, ${minutes} min`}</span>
        </p>
        <Badge tone={style.tone} size="sm">{style.label}</Badge>
      </div>
      <StatStrip
        stats={stats}
      />
    </section>
  )
}
