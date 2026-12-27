/**
 * Show the execution checkpoints and let the owner reconcile an uncertain provider action.
 * @stability unstable
 * @since 0.0.1
 */
import type { JournalResolution, RunJournal as JournalRecord } from "@envoyos/protocol/Workflows"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { journalAtom, resolveJournal } from "../atoms/runs.ts"
import type { Run } from "../model/run.ts"
import { journalActions } from "../model/runActions.ts"
import { stepStateKinds } from "../model/statusKinds.ts"
import { ActionConfirm } from "./ActionConfirm.tsx"

type Journal = typeof JournalRecord.Type

type Decision = typeof JournalResolution.Type["decision"]

const sample = (run: Run): Journal => ({
  generation: run.generation,
  status: run.status,
  journaled: true,
  nextRetry: null,
  canResume: true,
  canCancel: true,
  steps: ["Prepare", "Process", "Deliver"].map((name, index) => ({
    name,
    state: index === 2 && run.status === "reconciling" ? "uncertain" : "completed",
    attempts: 1,
    mode: "external",
    updated: Date.now(),
    due: null
  }))
})

/**
 * The journal of a journaled run. When the run moved to a new generation or status, the last steps stay on screen
 * marked as updating, while the run's reads load the new journal.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunJournal({ run }: { run: Run }) {
  const atom = journalAtom(run.id)
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  const journal = AsyncResult.value(result)

  if (Option.isNone(journal)) {
    if (!AsyncResult.isFailure(result)) {
      return (
        <Skeleton loading label="Loading workflow steps">
          <Steps run={run} journal={sample(run)} pending />
        </Skeleton>
      )
    }

    return (
      <div
        role="alert"
        className="flex min-h-20 flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline p-4"
      >
        <p>Couldn’t load the steps.</p>
        <Button variant="secondary" size="sm" onClick={refresh}>Try again</Button>
      </div>
    )
  }

  const current = journal.value.generation === run.generation && journal.value.status === run.status

  return <Steps run={run} journal={journal.value} pending={!current || result.waiting} updating={!current} />
}

function Steps({ run, journal, pending, updating = false }: {
  run: Run
  journal: Journal
  pending: boolean
  updating?: boolean
}) {
  const format = useFormat()
  const done = journal.steps.filter((step) => step.state === "completed").length
  const uncertain = journal.steps.find((step) => step.state === "uncertain")
  const decisions = (["confirm", "retry", "cancel"] as const).filter((name) => journalActions[name].available(journal))

  return (
    <section
      className="min-w-0 overflow-hidden rounded-xl border border-hairline text-[13px]"
      aria-label="Workflow steps"
    >
      <h3 className="flex min-h-11 flex-wrap items-center gap-x-2 border-b border-hairline bg-panel/50 px-4 font-medium">
        Steps
        {updating && <span role="status" className="text-xs font-normal text-fg-muted">Updating</span>}
        <span className="ml-auto text-xs font-normal tabular-nums text-fg-muted">
          {journal.nextRetry !== null
            ? "Tries again " + display("due", journal.nextRetry, format)
            : journal.steps.length
            ? done + " of " + journal.steps.length + " done"
            : "No saved steps"}
        </span>
      </h3>
      <ol className="divide-y divide-hairline empty:hidden">
        {journal.steps.map((step) => (
          <li
            key={step.name}
            className="grid min-h-10 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-2 @min-[480px]:grid-cols-[minmax(0,1fr)_9rem_9rem]"
          >
            <span className="wrap-anywhere" title={step.name}>
              {humanize(step.name)}
              {step.attempts > 1 && <span className="ml-2 text-xs text-fg-muted">{step.attempts} tries</span>}
            </span>
            <StatusValue
              name={step.state === "uncertain" ? "Needs your check" : step.state}
              kind={stepStateKinds[step.state]}
            />
            <time className="col-start-2 text-xs tabular-nums text-fg-muted @min-[480px]:col-start-auto @min-[480px]:text-right">
              {display("updated", step.due ?? step.updated, format)}
            </time>
          </li>
        ))}
      </ol>
      {uncertain && (
        <div className="border-t border-hairline bg-warning/5 px-4 py-3">
          <p className="font-medium text-warning-fg">
            Check whether the provider finished the {humanize(uncertain.name)} step.
          </p>
          <p className="mt-1 text-xs text-fg-muted">
            {journal.canResume
              ? "If you can’t tell, leave the run as it is."
              : "This run can’t continue. Check the provider before you start it again."}
          </p>
          <JournalDecisions
            run={run}
            generation={journal.generation}
            step={uncertain.name}
            decisions={decisions}
            pending={pending}
          />
        </div>
      )}
    </section>
  )
}

const warnings = {
  confirm: (step: string) => (
    <p>
      Confirm only if the provider shows <strong>{step}</strong>{" "}
      was delivered. The workflow will continue without sending it again.
    </p>
  ),
  retry: (step: string) => (
    <p>
      Retry <strong>{step}</strong>{" "}
      only if you verified the provider did not complete it. Retrying a completed step can duplicate the action.
    </p>
  ),
  cancel: () => <p>Stop the remaining work. This cannot undo an action the provider already completed.</p>
} satisfies Record<Decision, (step: string) => React.ReactNode>

function JournalDecisions({ run, generation, step, decisions, pending }: {
  run: Run
  generation: number
  step: string
  decisions: ReadonlyArray<Decision>
  pending: boolean
}) {
  const { notify } = useScreen()
  const resolve = useWrite(resolveJournal(run.id))
  const [confirming, confirm] = useState<Decision>()
  const close = () => confirm(undefined)

  return (
    <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
      {decisions.map((decision) => (
        <Button
          key={decision}
          size="sm"
          variant={decision === "confirm" ? "primary" : decision === "retry" ? "secondary" : "ghost"}
          disabled={pending || resolve.pending}
          onClick={() => {
            resolve.reset()
            confirm(decision)
          }}
        >
          {journalActions[decision].label}
        </Button>
      ))}
      {confirming && (
        <ActionConfirm
          action={journalActions[confirming]}
          write={resolve}
          input={{ generation, decision: confirming }}
          cancel={close}
          done={() => {
            close()
            notify(journalActions[confirming].receipt)
          }}
        >
          {warnings[confirming](step)}
        </ActionConfirm>
      )}
    </div>
  )
}
