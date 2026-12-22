/**
 * Resource state labels.
 * @stability unstable
 * @since 0.0.1
 */
import { Status as StatusLabel, type StatusKind } from "@envoyos/ui/status"
import { type DisplayRecord, state } from "../lib/displayRecord.ts"
import { humanize } from "../lib/humanize.ts"

/** @internal */
export function statusKind(name: string): StatusKind {
  if (/^(completed|succeeded|done|finished|configured|linked|allowed|allow|ok)$/i.test(name)) return "success"
  if (
    /^(warn|incomplete|missing|not ready|awaiting approval|limited|needs attention|needs your check|reconciling|overdue|retry)$/i
      .test(name)
  ) {
    return "warning"
  }
  if (/^(denied|deny|timed[ _-]out|fatal|urgent|failed|failure)$/i.test(name)) return "failed"
  if (/^(info|notice|informational|debug|trace|off|not configured)$/i.test(name)) return "neutral"
  if (/^cancell?ed$/i.test(name)) return "canceled"
  if (/^in[ _-]?progress$/i.test(name)) return "progress"
  if (/^(planned|scheduled)$/i.test(name)) return "planned"
  if (/^(backlog|queued)$/i.test(name)) return "backlog"
  if (/^(archived|inactive|disabled|stopped)$/i.test(name)) return "paused"
  if (/^(enabled|available|valid|healthy|sent|processed|passed|up)$/i.test(name)) return "success"
  if (/^(unknown|unhealthy|down|blocked|timed_out|limit reached)$/i.test(name)) return "failed"
  if (
    /error|fail|critical|expired|revoked|offline|high|unusable|unavailable|disconnected|rejected|denied|cancel|deleted/i
      .test(name)
  ) return "failed"
  if (/paused|suspended/i.test(name)) return "paused"
  if (/pending|waiting|queued|scheduled/i.test(name)) return "waiting"
  if (/stale|warning|drain|degraded|near limit|reconnect/i.test(name)) return "warning"
  if (
    /running|validating|processing|in progress|deploying|starting|syncing|building|retrying|dispatching/i
      .test(name)
  ) return "running"
  if (
    /^(connected|active|ready|success|ok|verified|resolved|current|approved|delivered|online|acknowledged)$/i
      .test(name)
  ) return "success"
  return "neutral"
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
