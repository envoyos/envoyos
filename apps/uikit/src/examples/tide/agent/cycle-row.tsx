import { useCallback, useLayoutEffect, useRef, useState } from "react"

import { format, isSameDay } from "date-fns"
import * as DateTime from "effect/DateTime"
import { CircleCheckIcon, CircleDashedIcon, LoaderCircleIcon } from "lucide-react"
import type { Cycle, CycleCounts, CycleTrigger } from "../../domain/cycles/Cycle.ts"

import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { toWallClock } from "../calendar/time-zone.ts"

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface CycleRowProps {
  readonly cycle: Cycle
  /** The owner's time zone, for the start and finish times. */
  readonly timeZone: string
  readonly className?: string
}

const TRIGGERS: Readonly<Record<CycleTrigger, string>> = {
  automation: "Scheduled",
  manual: "Asked for",
  chat: "In a conversation",
  fallback: "tide's fallback",
  weekly: "Weekly review"
}

const STATUSES = {
  finished: { label: "Finished", tone: "live", icon: <CircleCheckIcon aria-hidden="true" className="text-valid-fg" /> },
  running: {
    label: "Running",
    tone: "accent",
    icon: (
      <LoaderCircleIcon
        aria-hidden="true"
        className="animate-spin text-accent-700 motion-reduce:animate-none dark:text-accent"
      />
    )
  },
  abandoned: { label: "Left unfinished", tone: "paused", icon: <CircleDashedIcon aria-hidden="true" /> }
} as const

/** What a cycle wrote across accounts: "12 suggestions, 3 memory changes"; `null` while it has no counts. */
const countWords = (counts: CycleCounts | null): string | null => {
  if (counts === null) return null
  const suggestions = counts.accounts.reduce((sum, account) => sum + account.suggestions.created, 0)
  const memory = counts.accounts.reduce(
    (sum, account) => sum + account.memory.written + account.memory.promoted + account.memory.retired,
    0
  )
  if (suggestions === 0 && memory === 0) return "Nothing written"
  return [
    suggestions === 1 ? "1 suggestion" : `${suggestions} suggestions`,
    memory === 1 ? "1 memory change" : `${memory} memory changes`
  ].join(", ")
}

/** When it ran, in the owner's time zone: "Thu 11 Dec, 08:00 to 08:04", or "Thu 11 Dec, 08:00, still running". */
const timeWords = (cycle: Cycle, timeZone: string): string => {
  const started = toWallClock(DateTime.toDateUtc(cycle.startedAt), timeZone)
  const start = format(started, "EEE d MMM, HH:mm")
  if (cycle.finishedAt === null) return cycle.status === "running" ? `${start}, still running` : start
  const finished = toWallClock(DateTime.toDateUtc(cycle.finishedAt), timeZone)
  return `${start} to ${format(finished, isSameDay(started, finished) ? "HH:mm" : "EEE d MMM, HH:mm")}`
}

/**
 * One of the agent's cycles: how it ended, what started it and from which client, when it ran, what it wrote, and
 * its summary as plain text with its line breaks, folded past three lines with Show all.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function CycleRow({ cycle, timeZone, className }: CycleRowProps) {
  const status = STATUSES[cycle.status]
  const counts = countWords(cycle.counts)
  return (
    <article
      className={cn(
        "flex items-start gap-3 py-3.5 not-last:shadow-[inset_0_-1px_0_var(--color-hairline)]",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-bg-2 text-icon shadow-hairline dark:bg-bg-3 [&_svg]:size-[18px]"
      >
        {status.icon}
      </span>
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[14px] leading-5 font-medium text-fg">
          <span>{TRIGGERS[cycle.trigger]}</span>
          <Badge tone={status.tone} size="sm">{status.label}</Badge>
        </p>
        <p className="text-[13px] leading-[18px] text-fg-muted text-pretty">
          {timeWords(cycle, timeZone)}, from {cycle.client}
        </p>
        {counts === null ? null : <p className="text-[13px] leading-[18px] text-fg">{counts}</p>}
        {cycle.summary === null || cycle.summary.trim() === "" ? null : <Summary text={cycle.summary} />}
      </div>
    </article>
  )
}

function Summary({ text }: { readonly text: string }) {
  const body = useRef<HTMLParagraphElement>(null)
  const [long, setLong] = useState(false)
  const [open, setOpen] = useState(false)
  const toggle = useCallback(() => setOpen((value) => !value), [])

  // Measured before paint, and again as the width changes, so Show all appears only when three lines cut the text.
  useLayoutEffect(() => {
    const element = body.current
    if (element === null || open) return
    const measure = () => setLong(element.scrollHeight > element.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [open])

  return (
    <div className="flex flex-col items-start gap-1 pt-1">
      <p
        ref={body}
        className={cn(
          "text-[14px] leading-5 whitespace-pre-wrap text-fg text-pretty [overflow-wrap:anywhere]",
          !open && "line-clamp-3"
        )}
      >
        {text}
      </p>
      {long ?
        (
          <Button variant="link" size="xs" onClick={toggle} aria-expanded={open} className="text-[13px]">
            {open ? "Show less" : "Show all"}
          </Button>
        ) :
        null}
    </div>
  )
}
