import type { ReactNode } from "react"

import { CircleAlertIcon, CircleCheckIcon, CircleDashedIcon, LoaderCircleIcon } from "lucide-react"

import { cn } from "@envoyos/ui/lib/cn"

/** The agent's last cycle in a line: how it went, and the words for it ("Last cycle 2 hours ago"). */
export interface CycleLine {
  readonly tone: "ok" | "running" | "missed" | "none"
  readonly words: string
}

export interface SessionHeaderProps {
  /** `null` draws no cycle line. */
  readonly lastCycle: CycleLine | null
  /** The day's progress rings, one per account: before the cycle line, which wraps under them when they don't fit. */
  readonly ring?: ReactNode
  /** The models' spend meter. */
  readonly spend?: ReactNode
  /** A button: run a cycle. */
  readonly action?: ReactNode
  readonly className?: string
}

const TONES = {
  ok: <CircleCheckIcon aria-hidden="true" className="text-valid-fg" />,
  running: (
    <LoaderCircleIcon
      aria-hidden="true"
      className="animate-spin text-accent-700 motion-reduce:animate-none dark:text-accent"
    />
  ),
  missed: <CircleAlertIcon aria-hidden="true" className="text-warning-fg" />,
  none: <CircleDashedIcon aria-hidden="true" className="text-icon" />
} as const

/**
 * The top of Home's session: the day's progress rings, the agent's last cycle in words with an icon for how it went
 * (never colour alone), then the spend meter and an action. A slot left out draws nothing and takes no room; with none
 * of them, nothing is drawn.
 */
export function SessionHeader({ lastCycle, ring, spend, action, className }: SessionHeaderProps) {
  const present = (slot: ReactNode) => slot !== undefined && slot !== null
  const slots = [spend, action].filter(present)
  if (lastCycle === null && !present(ring) && slots.length === 0) return null
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-2", className)}>
      {present(ring) ? <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{ring}</div> : null}
      {lastCycle === null ? null : (
        <p
          data-tone={lastCycle.tone}
          className="flex min-w-[min(100%,14rem)] flex-1 items-center gap-1.5 text-[13px] leading-[18px] text-fg-muted [&_svg]:size-4 [&_svg]:shrink-0"
        >
          {TONES[lastCycle.tone]}
          <span className="min-w-0 text-pretty">{lastCycle.words}</span>
        </p>
      )}
      {slots.length === 0 ? null : (
        <div className="ms-auto flex shrink-0 items-center gap-3">
          {spend}
          {action}
        </div>
      )}
    </div>
  )
}
