/**
 * Resource state labels.
 * @stability unstable
 * @since 0.0.1
 */
import { Status as StatusLabel, type StatusKind } from "@envoyos/ui/status"
import { type Entry, state } from "../lib/records.ts"

export function statusKind(name: string): StatusKind {
  if (/^(completed|succeeded|done)$/i.test(name)) return "completed"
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
    /running|processing|in progress|deploying|starting|syncing|building|retrying|dispatching|reconciling/i.test(name)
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
export function Status({ row }: { row: Entry }) {
  return <StatusValue name={state(row)} />
}

export function StatusValue({ name, pill = false }: { name: string; pill?: boolean }) {
  if (!name) return null
  const label = name.replaceAll("_", " ")
  const text = label.charAt(0).toUpperCase() + label.slice(1)
  if (/^(unread|read)$/i.test(label)) return <span className="text-xs">{text}</span>
  return <StatusLabel pill={pill} kind={statusKind(label)}>{text}</StatusLabel>
}
