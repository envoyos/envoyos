/**
 * Show the execution checkpoints and let the owner reconcile an uncertain provider action.
 * @stability unstable
 * @since 0.0.1
 */
import { runJournal } from "@envoyos/protocol/Workflows"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Schema } from "effect"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { labels } from "../../../lib/recordActions.ts"
import { display, type Entry, humanize } from "../../../lib/records.ts"

/** @internal */
export function RunJournal({ generation, row }: { generation: number; row: Entry }) {
  const { operator, view } = useScreen()
  const { result, refresh } = useQuery(operator.detail({ ...view, journalGeneration: generation }))

  if (result._tag === "Initial") {
    return (
      <Skeleton loading label="Loading workflow steps">
        <Steps
          row={row}
          pending
          journal={{
            generation,
            nextRetry: null,
            canResume: true,
            canCancel: true,
            steps: ["Prepare", "Process", "Deliver"].map((name, index) => ({
              name,
              state: index === 2 && row.status === "reconciling" ? "uncertain" : "completed",
              attempts: 1,
              mode: "external",
              updated: Date.now(),
              due: null
            } as const))
          }}
        />
      </Skeleton>
    )
  }

  const journal = result._tag === "Success" ? result.value[0] : undefined

  if (!Schema.is(runJournal)(journal) || journal.generation !== generation || journal.status !== row.status) {
    return (
      <div
        role="alert"
        className="mt-4 flex min-h-32 flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline p-4"
      >
        <p>Couldn’t load the latest workflow steps.</p>
        <Button variant="secondary" size="sm" onClick={refresh}>Try again</Button>
      </div>
    )
  }

  return <Steps row={row} journal={journal} />
}

function Steps({ row, journal, pending = false }: {
  pending?: boolean
  row: Entry
  journal: Pick<typeof runJournal.Type, "generation" | "nextRetry" | "steps" | "canResume" | "canCancel">
}) {
  const { act } = useScreen()
  const last = journal.steps.filter((step) => step.state === "completed")
    .sort((a, b) => b.updated - a.updated)[0]
  const uncertain = journal.steps.find((step) => step.state === "uncertain")
  const target = { id: row.id, job: row.job, generation: journal.generation, step: uncertain?.name }

  return (
    <section className="mt-4 rounded-lg border border-hairline p-4 text-sm" aria-label="Workflow steps">
      <h3 className="font-medium">Workflow steps</h3>
      <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs text-fg-muted">
        {last && (
          <p className="wrap-anywhere">
            Last completed <span title={last.name} className="text-fg">{humanize(last.name)}</span>
          </p>
        )}
        {journal.nextRetry !== null && <p>Next retry {display("due", journal.nextRetry)}</p>}
        {!journal.steps.length && <p>No saved steps</p>}
      </div>
      <ol className="mt-3 divide-y divide-hairline empty:hidden">
        {journal.steps.map((step) => (
          <li key={step.name} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <p className="wrap-anywhere" title={step.name}>{humanize(step.name)}</p>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-fg-muted">
                <span>{step.attempts === 1 ? "1 attempt" : step.attempts + " attempts"}</span>
                <span>Updated {display("updated", step.updated)}</span>
                {step.due !== null && <span>Due {display("due", step.due)}</span>}
              </div>
            </div>
            <StatusValue name={step.state} />
          </li>
        ))}
      </ol>
      {uncertain && (
        <div className="mt-3 border-t border-hairline pt-3">
          <p className="font-medium text-warning-fg">
            Check whether the provider finished the {humanize(uncertain.name)} step.
          </p>
          <p className="mt-1 text-xs text-fg-muted">
            {journal.canResume
              ? "If you can’t verify the outcome, leave the run paused. Recovery requires a recent sign-in."
              : "This run can no longer resume. Check the provider before starting any new work."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
            {journal.canResume && uncertain.mode === "external" && (
              <Button size="sm" disabled={pending} onClick={() => act("confirmStep", target)}>
                {labels.confirmStep}
              </Button>
            )}
            {journal.canResume && (
              <Button size="sm" variant="secondary" disabled={pending} onClick={() => act("retryStep", target)}>
                {labels.retryStep}
              </Button>
            )}
            {journal.canCancel && (
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => act("cancelWorkflow", target)}>
                {labels.cancelWorkflow}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
