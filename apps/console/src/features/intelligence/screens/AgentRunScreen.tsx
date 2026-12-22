/**
 * AgentRun details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { Progress } from "@envoyos/ui/progress"
import { useParams } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { agentRunAtom } from "../atoms/agents.ts"
import { StopRun } from "../components/StopRun.tsx"

/**
 * Show one run's limits, spend and steps, and cancel it while it is active.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentRunScreen() {
  const screen = useScreen()
  const format = useFormat()
  const { runId } = useParams({ from: "/_app/agent-runs/$runId" })

  return (
    <QueryState atom={agentRunAtom(runId)} name="agent run" pending={null}>
      {(run) => {
        const used = run.budget > 0 ? run.cost / run.budget : undefined
        const now = Date.now()

        return (
          <section className="rounded-lg border border-hairline p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a className="hover:underline" href={screen.href("agents")}>Agents</a>
              <span className="flex items-center gap-3">
                <span className="text-fg-muted">
                  {format.number(run.calls)} {run.calls === 1 ? "tool call" : "tool calls"}
                </span>
                <StopRun run={run} />
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-fg-muted">
              <span>Revision {run.revision}</span>
              <span>Turn {run.turn}</span>
              <span>Deadline {format.when(run.deadline, now)}</span>
              {run.receipt && (
                <a className="text-accent-700 hover:underline" href={screen.href("executions", run.receipt)}>
                  Review request
                </a>
              )}
              {run.call && (
                <a className="text-accent-700 hover:underline" href={screen.href("runs", run.call)}>
                  Review app call
                </a>
              )}
            </div>
            {used !== undefined && (
              <div className="mt-3 text-xs text-fg-muted tabular-nums">
                <p className="flex flex-wrap justify-between gap-2">
                  <span>
                    {format.money(run.cost, { exact: true })} of {format.money(run.budget, { exact: true })} spent
                  </span>
                  <span>{format.percent(used)}</span>
                </p>
                <Progress className="mt-2 w-full" aria-label="Budget used" max={1} value={Math.min(1, used)} />
              </div>
            )}
            {run.steps.length > 0 && (
              <ol className="mt-4 grid gap-1 border-t border-hairline pt-3 text-xs">
                {run.steps.map((step) => (
                  <li key={step.generation + step.kind + step.created} className="flex justify-between gap-3">
                    <span className="flex flex-wrap gap-x-2">
                      {humanize(step.kind)}
                      {step.operation && <code className="text-fg-muted">{step.operation}</code>}
                    </span>
                    <time className="text-fg-muted" dateTime={new Date(step.created).toISOString()}>
                      {format.time(step.created, { seconds: true })}
                    </time>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )
      }}
    </QueryState>
  )
}
