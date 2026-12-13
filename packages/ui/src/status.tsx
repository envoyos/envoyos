import type { ReactNode } from "react"
import { Badge } from "./badge.tsx"
import { ProjectStatus } from "./project-status.tsx"
import { Spinner } from "./spinner.tsx"

const states = {
  completed: ["blue", "accent", "", ""],
  canceled: ["grey", "neutral", "", ""],
  progress: ["yellow", "paused", "", ""],
  planned: ["grey", "neutral", "", ""],
  backlog: ["orange", "paused", "", ""],
  success: ["green", "live", "text-valid-solid", "M5.8 10.2l2.8 2.7 5.6-5.8"],
  failed: ["red", "danger", "text-danger-solid", "M7 7l6 6m0-6-6 6"],
  warning: ["yellow", "paused", "text-warning-solid", "M10 5.5v5m0 3.5v.1"],
  waiting: ["yellow", "paused", "text-warning-solid", "M10 5.5V10l3 2"],
  paused: ["yellow", "paused", "text-warning-solid", "M8 7v6m4-6v6"],
  running: ["blue", "accent", "text-accent motion-reduce:animate-none", ""],
  neutral: ["grey", "neutral", "text-icon", "M10 6v.1m0 3V14"]
} as const

export type StatusKind = keyof typeof states
export const statusKinds = Object.keys(states) as ReadonlyArray<StatusKind>

/** Use beside a status label or in a group of selected states. */
export function StatusMark({ kind }: { kind: StatusKind }) {
  if (kind === "completed" || kind === "canceled" || kind === "progress" || kind === "planned" || kind === "backlog") {
    return <ProjectStatus kind={kind} />
  }
  const [, , color, path] = states[kind]
  return kind === "running" ?
    <Spinner size={14} className={color} /> :
    (
      <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true" className={color}>
        <circle cx="10" cy="10" r="9.5" fill="currentColor" />
        <path
          d={path}
          fill="none"
          stroke="white"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
}

/** Pair each state with a visible label so color is never the only cue. */
export function Status({ kind, children, pill = false }: { kind: StatusKind; children: ReactNode; pill?: boolean }) {
  const [tone, badge] = states[kind]
  const mark = <StatusMark kind={kind} />
  if (pill) return <Badge tone={badge} data-status={kind} className="gap-1.5 ps-1 pe-2 text-xs">{mark}{children}</Badge>
  return (
    <span
      data-tone={tone}
      data-status={kind}
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-fg-muted"
    >
      {mark}
      {children}
    </span>
  )
}
