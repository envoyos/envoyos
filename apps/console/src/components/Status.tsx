/**
 * Resource state labels.
 * @stability unstable
 * @since 0.0.1
 */
import { Status as StatusLabel, type StatusKind, statusKindOf } from "@envoyos/ui/status"

import { backupOutcomeKinds } from "../features/data/model/backupReports.ts"
import { runStatusKinds, stepStateKinds, workerStateKinds } from "../features/execution/model/statusKinds.ts"
import { type DisplayRecord, state } from "../lib/displayRecord.ts"
import { humanize } from "../lib/humanize.ts"

// Console's own labels and the kinds they draw where the kit's table has no entry or draws another kind, then each
// feature's exhaustive table, so a list cell and a typed screen draw a state the same way. Every other state goes
// through `statusKindOf`, which matches exact literals only, so an unknown state stays neutral.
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
        "acknowledged",
        "accepted",
        "working",
        "on"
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
        "needs_approval",
        "limited",
        "needs_attention",
        "needs_your_check",
        "overdue",
        "retry",
        "reconnect",
        "needs_reconnecting",
        "having_trouble",
        "waiting_for_you",
        "finishing_up"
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
        "unhealthy",
        "unusable",
        "down",
        "blocked",
        "deleted"
      ]
    ],
    ["canceled", ["canceled", "cancelled"]],
    ["running", ["validating", "building"]],
    ["waiting", ["waiting", "waiting_for_a_worker", "waiting_for_an_event"]],
    ["planned", ["scheduled"]],
    ["backlog", ["queued"]],
    ["paused", ["archived", "inactive", "off"]]
  ] as const).flatMap(([kind, names]) => names.map((name): readonly [string, StatusKind] => [name, kind])).concat(
    [runStatusKinds, stepStateKinds, workerStateKinds, backupOutcomeKinds].flatMap((kinds) =>
      Object.entries(kinds).map(([name, kind]): readonly [string, StatusKind] => [
        name.toLowerCase().replaceAll(" ", "_"),
        kind
      ])
    )
  )
)

/**
 * The status mark for a state name. Console states come first, then the kit's defaults.
 * @internal
 */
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
  ["approval", "Needs approval"],
  ["waiting_approval", "Needs approval"],
  ["waiting_capacity", "Waiting for a worker"],
  ["waiting_signal", "Waiting for an event"],
  ["reconciling", "Needs your check"],
  ["deny", "Denied"],
  ["warn", "Warning"],
  ["info", "Info"],
  ["ok", "OK"],
  ["timed_out", "Timed out"],
  ["draining", "Finishing up"],
  ["reauthorize", "Needs reconnecting"],
  ["consent", "Needs reconnecting"]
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

/**
 * A state's label and mark. Pass `kind` from the feature's exhaustive table when the state has a literal type; free
 * text falls back to the shared table.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StatusValue({ name, kind, pill = false }: { name: string; kind?: StatusKind; pill?: boolean }) {
  if (!name) return null

  const label = aliases.get(name.toLowerCase()) ?? name
  const text = humanize(label)

  if (/^(unread|read)$/i.test(label)) return <span className="text-xs">{text}</span>

  return <StatusLabel pill={pill} kind={kind ?? statusKind(label)}>{text}</StatusLabel>
}
