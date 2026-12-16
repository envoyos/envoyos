/**
 * Schedule details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { useScreen } from "../../../hooks/useScreen.ts"
import { raw } from "../../../lib/collection.ts"
import { display } from "../../../lib/records.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ScheduleScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  const missed = row.misfire === "skip" ?
    "Skip missed runs"
    : row.misfire === "catch_up_all" ?
    "Catch up to " + String(row.catchUpLimit) + " missed runs"
    : "Run the latest missed occurrence"

  return (
    <section className="space-y-2 rounded-lg border border-hairline p-4 text-sm">
      <h3 className="font-medium">
        {row.paused
          ? "Schedule paused"
          : typeof row.nextAt === "number"
          ? "Next run " + display("nextAt", row.nextAt)
          : "No future runs"}
      </h3>
      <p>{String(raw(row, "schedule"))} · {missed}</p>
      {typeof row.expiresAfterMs === "number" && (
        <p>Expires {display("durationMs", row.expiresAfterMs)} after the scheduled time.</p>
      )}
      {typeof row.skipReason === "string" && (
        <p className="text-warning-fg">
          {typeof row.lastSkippedAt === "number" ? "Skipped " + display("at", row.lastSkippedAt) + " · " : ""}
          {row.skipReason}
        </p>
      )}
      {row.retrySafe === false && <p className="text-fg-muted">Manual runs are disabled for this job.</p>}
    </section>
  )
}
