/**
 * Ask for the exact pending operation only when the owner opens its review.
 * @stability unstable
 * @since 0.0.1
 */
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"

import { ToolFlows } from "../components/ToolFlows.tsx"

const reviewed = Schema.Struct({
  receipt: Schema.Struct({ id: Schema.String, digest: Schema.String }),
  request: Schema.Struct({ input: Schema.JsonObject })
})

function Review({ row }: { row: Entry }) {
  const { operator } = useScreen()
  const command = operator.command("reviewOperation")
  const { submit, result } = useMutation(command)
  const decision = useMutation(operator.command("decideOperation"))
  const unknown = row.state === "unknown"
  const inspection =
    result._tag === "Success" && Schema.is(reviewed)(result.value) && result.value.receipt.digest === row.digest &&
      result.value.receipt.id === row.id
      ? result.value
      : undefined

  useSavedChange(
    decision.result._tag === "Success" && !decision.result.waiting,
    "Decision recorded",
    () => command.registry.set(command.atom, Atom.Reset)
  )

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
          loading={result.waiting}
          disabled={result.waiting}
          onClick={() => submit({ row, key: crypto.randomUUID(), value: "" })}
        >
          Inspect request
        </Button>
      )}
      {inspection && (
        <pre className="max-h-64 overflow-auto rounded-md bg-field p-3 text-xs whitespace-pre-wrap wrap-anywhere">{JSON.stringify(inspection.request.input, null, 2)}</pre>
      )}
      {(unknown || inspection) && (
        <div className="flex flex-wrap gap-2">
          {(unknown
            ? [["confirmed", "Already completed"], ["absent", "Allow retry"]]
            : [["approve", "Approve"], ["reject", "Reject"]]).map(([action, label]) => (
              <Button
                key={action}
                variant="secondary"
                disabled={decision.result.waiting}
                onClick={() =>
                  decision.submit({
                    row: { id: row.id, digest: row.digest, action },
                    key: crypto.randomUUID(),
                    value: ""
                  })}
              >
                {label}
              </Button>
            ))}
        </div>
      )}
      {(result._tag === "Failure" || decision.result._tag === "Failure") && (
        <p role="alert" className="text-danger">
          Couldn’t update this request. Refresh to check whether it still needs a decision.
        </p>
      )}
    </section>
  )
}

function Resume({ row }: { row: Entry }) {
  const { operator } = useScreen()
  const { result, submit } = useMutation(operator.command("resumeTool"))
  useSavedChange(result._tag === "Success" && !result.waiting, "Request completed")
  return (
    <>
      <Button
        loading={result.waiting}
        disabled={result.waiting}
        onClick={() => submit({ row, key: crypto.randomUUID(), value: "" })}
      >
        Run approved request
      </Button>
      {result._tag === "Failure" && <p role="alert">Refresh history and check access before trying again.</p>}
    </>
  )
}

/** @internal */
export function ExecutionsScreen() {
  const { selected } = useScreen()
  return (
    <ResourceList
      header={<ToolFlows />}
      inspector={selected?.source === "owner" && selected.state === "approved" ?
        <Resume row={selected} /> :
        selected && (selected.state === "pending" || selected.state === "unknown")
        ? <Review key={String(selected.id)} row={selected} />
        : undefined}
    />
  )
}
