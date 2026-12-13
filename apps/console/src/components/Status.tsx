/**
 * Resource state labels.
 * @stability unstable
 * @since 0.0.1
 */
import { type Entry, state } from "../lib/records.ts"

/**
 * Preserve the textual state when color is unavailable.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Status({ row }: { row: Entry }) {
  const name = state(row)
  if (!name) return null
  const tone = /error|failed|critical|expired|revoked|offline|high|unusable|unavailable/i.test(name)
    ? "red"
    : /stale|pending|waiting|paused|warning|queued|drain/i.test(name)
    ? "yellow"
    : /completed|connected|^active$|^ready$|^success$|^ok$|verified|resolved|current|approved|delivered/i.test(name)
    ? "green"
    : "grey"
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs capitalize text-fg-muted [&_i]:size-[9px] [&_i]:rounded-full [&_i]:border [&_i]:border-icon-muted data-[tone=red]:[&_i]:bg-danger data-[tone=yellow]:[&_i]:bg-warning data-[tone=green]:[&_i]:bg-[#48a782]"
      data-tone={tone}
    >
      <i />
      {name.replaceAll("_", " ")}
    </span>
  )
}
