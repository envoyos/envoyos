/**
 * Resource state labels.
 * @stability unstable
 * @since 0.0.1
 */
import { Status as StatusLabel, type StatusKind, statusKindOf } from "@envoyos/ui/status"
import { type DisplayRecord, state } from "../lib/displayRecord.ts"
import { humanize } from "../lib/humanize.ts"

// Console's own labels and the kinds they draw where the kit's table has no entry or draws another kind. Every other
// state goes through `statusKindOf`, which matches exact literals only, so an unknown state stays neutral.
const consoleKinds: Readonly<Record<string, StatusKind>> = Object.fromEntries(
  ([
    [
      "success",
      [
        "done",
        "finished",
        "configured",
        "linked",
        "allowed",
        "allow",
        "ok",
        "enabled",
        "available",
        "valid",
        "sent",
        "processed",
        "passed",
        "up",
        "success",
        "current",
        "acknowledged"
      ]
    ],
    [
      "warning",
      [
        "warn",
        "warning",
        "incomplete",
        "missing",
        "not_ready",
        "awaiting_approval",
        "limited",
        "needs_attention",
        "needs_your_check",
        "overdue",
        "retry",
        "reconnect"
      ]
    ],
    [
      "failed",
      [
        "deny",
        "fatal",
        "urgent",
        "failure",
        "error",
        "critical",
        "unknown",
        "unhealthy",
        "unusable",
        "unavailable",
        "down",
        "blocked",
        "deleted",
        "high"
      ]
    ],
    ["canceled", ["canceled", "cancelled"]],
    ["running", ["validating", "building"]],
    ["waiting", ["waiting"]],
    ["planned", ["scheduled"]],
    ["backlog", ["queued"]],
    ["paused", ["archived", "inactive"]]
  ] as const).flatMap(([kind, names]) => names.map((name) => [name, kind]))
)

/** @internal */
export function statusKind(name: string): StatusKind {
  return consoleKinds[name.trim().toLowerCase().replaceAll(/[\s-]+/g, "_")] ?? statusKindOf(name)
}

/**
 * Preserve the textual state when color is unavailable.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Status({ row }: { row: DisplayRecord }) {
  return <StatusValue name={state(row)} />
}

const aliases = new Map([
  ["allow", "Allowed"],
  ["approval", "Awaiting approval"],
  ["reconciling", "Needs your check"],
  ["deny", "Denied"],
  ["warn", "Warning"],
  ["info", "Info"],
  ["ok", "OK"],
  ["timed_out", "Timed out"]
])

/**
 * The readable label for a raw state, so lists, details and timelines use the same words.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function statusLabel(name: string): string {
  return humanize(aliases.get(name.toLowerCase()) ?? name)
}

export function StatusValue({ name, pill = false }: { name: string; pill?: boolean }) {
  if (!name) return null
  const label = aliases.get(name.toLowerCase()) ?? name
  const text = humanize(label)
  if (/^(unread|read)$/i.test(label)) return <span className="text-xs">{text}</span>
  return <StatusLabel pill={pill} kind={statusKind(label)}>{text}</StatusLabel>
}
