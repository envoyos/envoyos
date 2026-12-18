/**
 * AgentRun details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */

import { Progress } from "@envoyos/ui/progress"
import { useScreen } from "../../../hooks/useScreen.ts"
import { usd } from "../model/spend.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentRunScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  const used = typeof row.cost === "number" && typeof row.budget === "number" && row.budget > 0
    ? row.cost / row.budget
    : undefined

  return (
    <section className="rounded-lg border border-hairline p-4">
      <div className="flex flex-wrap justify-between gap-2">
        <a className="hover:underline" href={screen.href("agents")}>Agents</a>
        <span className="text-fg-muted">{String(row.calls)} tool calls</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-fg-muted">
        {typeof row.revision === "number" && <span>Revision {row.revision}</span>}
        {typeof row.turn === "number" && <span>Turn {row.turn}</span>}
        {typeof row.deadline === "number" && <span>Deadline {new Date(row.deadline).toLocaleString()}</span>}
        {typeof row.receipt === "string" && (
          <a className="text-accent-700 hover:underline" href={screen.href("executions", row.receipt)}>
            Review request
          </a>
        )}
      </div>
      {used !== undefined && (
        <div className="mt-3 text-xs text-fg-muted tabular-nums">
          <p className="flex flex-wrap justify-between gap-2">
            <span>{usd(Number(row.cost))} of {usd(Number(row.budget))} spent</span>
            <span>{(used * 100).toFixed(1)}%</span>
          </p>
          <Progress className="mt-2 w-full" aria-label="Budget used" max={1} value={Math.min(1, used)} />
        </div>
      )}
    </section>
  )
}
