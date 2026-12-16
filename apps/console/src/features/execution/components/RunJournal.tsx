/**
 * Show the execution checkpoints and let the owner reconcile an uncertain provider action.
 * @stability unstable
 * @since 0.0.1
 */
import { runJournal } from "@envoyos/protocol/Workflows"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Schema } from "effect"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { labels } from "../../../lib/actions.ts"
import { display, type Entry } from "../../../lib/records.ts"

/** @internal */
export function RunJournal({ generation, row }: { generation: number; row: Entry }) {
  const { act, operator, view } = useScreen()
  const { result, refresh } = useQuery(operator.detail({ ...view, journalGeneration: generation }))

  if (result._tag === "Initial") return <p role="status" className="mt-4 text-fg-muted">Loading steps…</p>

  const journal = result._tag === "Success" ? result.value[0] : undefined

  if (!Schema.is(runJournal)(journal) || journal.generation !== generation || journal.status !== row.status) {
    return <Button className="mt-4" variant="ghost" onClick={refresh}>Refresh workflow steps</Button>
  }

  const last = journal.steps.filter((step) => step.state === "completed")
    .sort((a, b) => b.updated - a.updated)[0]
  const uncertain = journal.steps.find((step) => step.state === "uncertain")
  const target = { id: row.id, job: row.job, generation, step: uncertain?.name }

  return (
    <section className="mt-4 rounded-lg border border-hairline p-4 text-sm" aria-label="Workflow steps">
      <h3 className="font-medium">Workflow steps</h3>
      <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs text-fg-muted">
        {last && <p>Last completed · {last.name}</p>}
        {journal.nextRetry !== null && <p>Next retry · {display("due", journal.nextRetry)}</p>}
        {!journal.steps.length && <p>No retained steps</p>}
      </div>
      <ol className="mt-3 divide-y divide-hairline empty:hidden">
        {journal.steps.map((step) => (
          <li key={step.name} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <p>{step.name}</p>
              <p className="text-xs tabular-nums text-fg-muted">
                {step.attempts === 1 ? "1 attempt" : step.attempts + " attempts"} · {display("updated", step.updated)}
                {step.due !== null && " · Due " + display("due", step.due)}
              </p>
            </div>
            <StatusValue name={step.state} />
          </li>
        ))}
      </ol>
      {uncertain && (
        <div className="mt-3 border-t border-hairline pt-3">
          <p className="font-medium text-warning-fg">Check whether the provider completed {uncertain.name}.</p>
          <p className="mt-1 text-xs text-fg-muted">
            {journal.canResume
              ? "If you can’t verify the outcome, leave the run paused. Recovery requires a recent sign-in."
              : "This run can no longer resume. Check the provider before starting any new work."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
            {journal.canResume && uncertain.mode === "external" && (
              <Button size="sm" onClick={() => act("confirmStep", target)}>{labels.confirmStep}</Button>
            )}
            {journal.canResume && (
              <Button size="sm" variant="secondary" onClick={() => act("retryStep", target)}>{labels.retryStep}</Button>
            )}
            {journal.canCancel && (
              <Button size="sm" variant="ghost" onClick={() => act("cancelWorkflow", target)}>
                {labels.cancelWorkflow}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
