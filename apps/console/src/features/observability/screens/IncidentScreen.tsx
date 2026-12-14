/**
 * Incident details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { Status } from "@envoyos/ui/status"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/records.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function IncidentScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  const milestones = [
    ["Detected", row.detected ?? row.started],
    ["Acknowledged", row.acknowledged],
    ["Resolved", row.resolved]
  ] as const

  const app = typeof row.app === "string" ? "&app=" + encodeURIComponent(row.app) : ""
  return (
    <>
      <ol className="grid gap-4 rounded-lg border border-hairline p-4 @min-[680px]:grid-cols-3">
        {milestones.map(([label, time]) => (
          <li key={label}>
            <h3 className="flex items-center gap-2">
              <Status kind={typeof time === "number" ? "success" : "waiting"}>{label}</Status>
            </h3>
            <p className="ml-5 mt-1 text-xs tabular-nums text-fg-muted">{display("at", time)}</p>
          </li>
        ))}
      </ol>
      <nav className="flex flex-wrap gap-4 items-center text-xs mt-4" aria-label="Investigate incident">
        <span className="text-fg-muted">Last {screen.view.since}</span>
        <a className="text-accent hover:underline" href={screen.href("logs") + app}>Inspect logs →</a>
        <a className="text-accent hover:underline" href={screen.href("traces") + "&mode=failures" + app}>
          Failed traces →
        </a>
      </nav>
    </>
  )
}
