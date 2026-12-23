/**
 * Tool call history, with the review of a pending call and the run of an approved one.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { decideOperation, executionsAtom, resumeTool, reviewOperation } from "../atoms/approvals.ts"
import { ConnectionsSkeleton } from "../components/ConnectionsSkeleton.tsx"
import { ToolFlows } from "../components/ToolFlows.tsx"
import { executionList } from "../model/listings.ts"
import type { Execution } from "../model/toolOperation.ts"

const settle = [["confirmed", "Already completed", "secondary"], ["absent", "Allow retry", "secondary"]] as const

const decide = [["approve", "Approve", "secondary"], ["reject", "Reject", "danger-soft"]] as const

// Ask for the exact pending input only when the owner opens its review.
function Review({ execution }: { execution: Execution }) {
  const { notify } = useScreen()
  const review = useWrite(reviewOperation(execution.id))
  const decision = useWrite(decideOperation(execution.id))
  const [chosen, choose] = useState("")

  const unknown = execution.state === "unknown"
  const inspection = AsyncResult.isSuccess(review.result) &&
      review.result.value.receipt.digest === execution.digest && review.result.value.receipt.id === execution.id
    ? review.result.value
    : undefined
  const digest = execution.digest ?? ""

  return (
    <section className="grid gap-3 rounded-lg border border-hairline p-4">
      <p>
        {unknown
          ? "Verify the provider result before allowing a retry."
          : "Check the input before approving. Approval lets the app retry this request."}
      </p>
      {!unknown && !inspection && (
        <Button
          className="justify-self-start"
          loading={review.pending}
          disabled={review.pending}
          onClick={() => void review.submit()}
        >
          Inspect request
        </Button>
      )}
      {inspection && (
        <pre className="max-h-64 overflow-auto rounded-md bg-field p-3 text-xs whitespace-pre-wrap wrap-anywhere">{JSON.stringify(inspection.request.input, null, 2)}</pre>
      )}
      {(unknown || inspection) && digest && (
        <div className="flex flex-wrap gap-2">
          {(unknown ? settle : decide).map(([action, label, variant]) => (
            <Button
              key={action}
              variant={variant}
              loading={decision.pending && chosen === action}
              disabled={decision.pending}
              onClick={() => {
                choose(action)
                void decision.submit({ digest, action }).then((exit) => {
                  if (Exit.isFailure(exit)) return

                  notify("Decision recorded")
                  review.reset()
                })
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      {[review.result, decision.result].map((result, index) =>
        result._tag === "Failure" && (
          <p key={index} role="alert" className="text-danger">
            {failureMessage(result) ??
              "Couldn’t update this request. Refresh to check whether it still needs a decision."}
          </p>
        )
      )}
    </section>
  )
}

function Resume({ execution }: { execution: Execution }) {
  const { notify } = useScreen()
  const resume = useWrite(resumeTool(execution.id))

  return (
    <>
      <Button
        loading={resume.pending}
        disabled={resume.pending}
        onClick={() =>
          void resume.submit({ app: execution.app, binding: execution.binding }).then((exit) => {
            if (Exit.isSuccess(exit)) notify("Request completed")
          })}
      >
        Run approved request
      </Button>
      {resume.result._tag === "Failure" && (
        <p role="alert" className="text-danger">
          {failureMessage(resume.result) ?? "Couldn’t run this request. Refresh the history and try again."}
        </p>
      )}
    </>
  )
}

function Inspector({ execution }: { execution: Execution }) {
  if (execution.source === "owner" && execution.state === "approved") return <Resume execution={execution} />
  if (execution.state === "pending" || execution.state === "unknown") return <Review execution={execution} />

  return null
}

function Executions({ executions }: { executions: ReadonlyArray<Execution> }) {
  const { view } = useScreen()

  const selected = view.id ? executions.find(({ id }) => id === view.id) : undefined

  return (
    <ResourceList
      listing={executionList}
      header={<ToolFlows />}
      rows={executions}
      selected={selected}
      inspector={selected && <Inspector key={selected.id} execution={selected} />}
    />
  )
}

/**
 * List tool calls, newest first. The open call's review sits beside the list, keyed by the call.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ExecutionsScreen() {
  return (
    <QueryState atom={executionsAtom} name="request history" pending={<ConnectionsSkeleton />}>
      {(executions) => <Executions executions={executions} />}
    </QueryState>
  )
}
