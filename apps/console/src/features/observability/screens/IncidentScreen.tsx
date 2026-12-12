/**
 * Incident details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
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

  return (
    <ol className="grid gap-4 rounded-lg border border-hairline p-4 @min-[680px]:grid-cols-3">
      {milestones.map(([label, time]) => (
        <li key={label}>
          <h3 className="flex items-center gap-2">
            <span
              className={typeof time === "number"
                ? "size-2 rounded-full bg-accent-solid"
                : "size-2 rounded-full border border-icon-muted"}
            />
            {label}
          </h3>
          <p className="ml-4 mt-1 text-xs tabular-nums text-fg-muted">{display("at", time)}</p>
        </li>
      ))}
    </ol>
  )
}
