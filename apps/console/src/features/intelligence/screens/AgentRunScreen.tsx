/**
 * AgentRun details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */

import { Progress } from "@envoyos/ui/progress"
import { useScreen } from "../../../hooks/useScreen.ts"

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
        <a className="hover:underline" href={screen.href("agents", String(row.agent))}>View agent</a>
        <span className="text-fg-muted">{String(row.calls)} tool calls</span>
      </div>
      {used !== undefined && (
        <label className="mt-4 block text-xs text-fg-muted">
          Budget used {(used * 100).toFixed(1)}%
          <Progress className="mt-2 w-full" aria-label="Progress" max={1} value={Math.min(1, used)} />
        </label>
      )}
    </section>
  )
}
