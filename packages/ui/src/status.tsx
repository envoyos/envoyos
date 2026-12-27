/**
 * Status marks and labels, the status kinds they draw, and the one mapping from a state's text to a kind. Every
 * status colour comes from a `--status-<kind>` token, so marks, bars and badges agree in both themes.
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

import { Badge } from "./badge.tsx"
import { ProjectStatus } from "./project-status.tsx"
import { Spinner } from "./spinner.tsx"

// Per kind: the `data-tone` name, the badge tone, the token, the mark's colour class and the glyph drawn on the fill.
const states = {
  completed: ["blue", "accent", "completed", "", ""],
  canceled: ["grey", "neutral", "canceled", "", ""],
  progress: ["yellow", "paused", "progress", "", ""],
  planned: ["grey", "neutral", "planned", "", ""],
  backlog: ["orange", "paused", "backlog", "", ""],
  success: ["green", "live", "success", "text-(--status-success)", "M5.8 10.2l2.8 2.7 5.6-5.8"],
  failed: ["red", "danger", "danger", "text-(--status-danger)", "M7 7l6 6m0-6-6 6"],
  warning: ["yellow", "paused", "warning", "text-(--status-warning)", "M10 5.5v5m0 3.5v.1"],
  waiting: ["yellow", "paused", "waiting", "text-(--status-waiting)", "M10 5.5V10l3 2"],
  paused: ["yellow", "paused", "paused", "text-(--status-paused)", "M8 7v6m4-6v6"],
  info: ["blue", "accent", "info", "text-(--status-info)", "M10 6v.1m0 3V14"],
  running: ["blue", "accent", "running", "text-(--status-running) motion-reduce:animate-none", ""],
  neutral: ["grey", "neutral", "neutral", "text-(--status-neutral)", "M10 6v.1m0 3V14"],
  online: ["green", "live", "success", "text-(--status-success)", ""],
  away: ["yellow", "paused", "waiting", "text-(--status-waiting)", ""],
  offline: ["grey", "neutral", "neutral", "text-(--status-neutral)", ""]
} as const

/**
 * Every state a mark can draw. `online`, `away` and `offline` are presence, drawn as a dot.
 * @stability unstable
 * @category status
 * @since 0.0.1
 */
export type StatusKind = keyof typeof states

/**
 * Every status kind, in display order.
 * @stability unstable
 * @category status
 * @since 0.0.1
 */
export const statusKinds = Object.keys(states) as ReadonlyArray<StatusKind>

/**
 * The badge tone that matches a status kind.
 * @stability unstable
 * @category status
 * @since 0.0.1
 */
export type StatusTone = (typeof states)[StatusKind][1]

/**
 * The badge tone for a kind, so a `Badge` beside a status mark uses the same colour.
 * @stability unstable
 * @category status
 * @since 0.0.1
 */
export const toneOf = (kind: StatusKind): StatusTone => states[kind][1]

/**
 * The CSS colour of a kind, `var(--status-<token>)`, for bars and charts that cannot take a class.
 * @stability unstable
 * @category status
 * @since 0.0.1
 */
export const statusColor = (kind: StatusKind): string => `var(--status-${states[kind][2]})`

const known: Readonly<Record<string, StatusKind>> = Object.fromEntries(
  ([
    [
      "success",
      [
        "completed",
        "succeeded",
        "delivered",
        "approved",
        "verified",
        "resolved",
        "healthy",
        "ready",
        "active",
        "connected",
        "online"
      ]
    ],
    ["running", ["running", "dispatching", "retrying", "syncing", "deploying", "starting", "processing"]],
    ["waiting", ["queued", "pending", "waiting_capacity", "waiting_signal", "scheduled", "cancelling"]],
    [
      "warning",
      [
        "waiting_approval",
        "reconciling",
        "needs_review",
        "reauthorize",
        "stale",
        "degraded",
        "draining",
        "limit_reached",
        "near_limit"
      ]
    ],
    ["failed", ["failed", "timed_out", "denied", "rejected", "revoked", "expired", "disconnected"]],
    ["info", ["info"]],
    // The same grey dot as `<Status kind="offline">`: something that is off is not a failure.
    ["offline", ["offline"]],
    ["canceled", ["canceled", "cancelled"]],
    ["paused", ["paused", "suspended", "disabled", "stopped"]],
    ["progress", ["in_progress"]],
    ["planned", ["planned"]],
    ["backlog", ["backlog"]]
  ] as const).flatMap(([kind, values]) => values.map((value) => [value, kind]))
)

/**
 * The kind for a state's text. Only exact known values match, ignoring case, spaces and hyphens (`Timed out` is
 * `timed_out`); anything else is `neutral`, so a new state never borrows a misleading colour. Prefer an exhaustive
 * `Record` over your own literal type; use this for free text.
 * @stability unstable
 * @category status
 * @since 0.0.1
 */
export const statusKindOf = (value: string): StatusKind =>
  known[value.trim().toLowerCase().replaceAll(/[\s-]+/g, "_")] ?? "neutral"

/**
 * Use beside a status label or in a group of selected states.
 * @stability unstable
 * @category status
 * @since 0.0.1
 */
export function StatusMark({ kind }: { readonly kind: StatusKind }) {
  if (kind === "completed" || kind === "canceled" || kind === "progress" || kind === "planned" || kind === "backlog") {
    return <ProjectStatus kind={kind} />
  }

  const [, , , color, path] = states[kind]

  if (kind === "running") return <Spinner size={14} className={color} />

  if (!path) {
    return (
      <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true" className={color}>
        <circle cx="10" cy="10" r="4.5" fill="currentColor" />
      </svg>
    )
  }

  return (
    <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true" className={color}>
      <circle cx="10" cy="10" r="9.5" fill="currentColor" />
      <path
        d={path}
        fill="none"
        className="stroke-on-solid"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Pair each state with a visible label so color is never the only cue.
 * @stability unstable
 * @category status
 * @since 0.0.1
 */
export function Status(
  { kind, children, pill = false }: { readonly kind: StatusKind; readonly children: ReactNode; readonly pill?: boolean }
) {
  const [tone] = states[kind]
  const mark = <StatusMark kind={kind} />

  if (pill) {
    return <Badge tone={toneOf(kind)} data-status={kind} className="gap-1.5 ps-1 pe-2 text-xs">{mark}{children}</Badge>
  }

  return (
    <span
      data-tone={tone}
      data-status={kind}
      className="inline-flex items-center gap-1.5 align-top text-xs leading-5 whitespace-nowrap text-fg-muted"
    >
      {mark}
      {children}
    </span>
  )
}
