/**
 * The shared confirmation for page actions that still run through the funnel. Removed in 12.15, once every feature
 * binds its own write to `Confirm`.
 * @stability unstable
 * @since 0.0.1
 */
import { authorize } from "@envoyos/protocol/Integrations"
import { useMutation } from "@envoyos/react/Requests"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useEffect, useState } from "react"

import { useScreen } from "../hooks/useScreen.ts"
import type { bind } from "../lib/atomRegistry.ts"
import { failureMessage, failureTag } from "../lib/failureMessage.ts"
import { type Change, labels } from "../lib/recordActions.ts"
import { recordName, title } from "../lib/records.ts"
import { Confirm } from "./Confirm.tsx"

const operations = Schema.String.check(
  Schema.makeFilter((value) =>
    Schema.is(authorize.fields.operations)(value.trim().split(/[,\s]+/)) || "Enter operation names."
  )
)
/**
 * Preserve the operation key when retrying an interrupted submission.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function LegacyConfirm(
  { operator, change, cancel, complete }: {
    operator: ReturnType<typeof bind>
    change: Change
    cancel: () => void
    complete: (receipt: unknown) => void
  }
) {
  const [started, setStarted] = useState(false)
  const { action, row } = change
  const { view } = useScreen()
  const { result, submit } = useMutation(operator.command(action))

  const form = useForm({
    defaultValues: { value: "" },
    onSubmit: ({ value: { value } }) => {
      if (result.waiting) return

      setStarted(true)
      submit({ row, key: change.key, value })
    }
  })

  const danger = [
    "removeBudget",
    "revokeClient",
    "disconnect",
    "unbind",
    "stop",
    "close"
  ].includes(action)

  useEffect(() => {
    if (!started || result.waiting || result._tag !== "Success") return

    complete(result.value)
  }, [started, result, complete])

  const reason = failureTag(result)
  return (
    <Confirm
      title={labels[action] + "?"}
      action={labels[action]}
      danger={danger}
      pending={result.waiting}
      failure={started && result._tag === "Failure" && !result.waiting
        ? reason === "Conflict"
          ? "This record changed. Refresh before trying again."
          : reason === "Unauthorized"
          ? "Sign in again to confirm access."
          : failureMessage(result) ?? "Couldn’t complete this action. Check the current state before retrying."
        : undefined}
      onCancel={cancel}
      onConfirm={() => void form.handleSubmit()}
    >
      <p>
        {recordName(view.page, row)}{" "}
        {row.id != null && String(row.id) !== title(row) && (
          <small className="ml-2 text-fg-muted">{String(row.id)}</small>
        )}
      </p>
      {action === "disconnect" && (
        <p>Apps using this account will lose access. Check the app list before continuing.</p>
      )}
      {action === "unbind" && (
        <p>
          Agents using this access will pause at their next automatic run. Review and save each affected agent to resume
          it.
        </p>
      )}
      {action === "removeBudget" && (
        <p>Removing this {String(row.period)} limit allows spending up to any other applicable limits.</p>
      )}
      {action === "reconnect" && <p>Enter operation names separated by commas. Review the permissions in Google.</p>}
      {action === "reconnect" && (
        <form.Field
          name="value"
          validators={{ onChange: Schema.toStandardSchemaV1(operations) }}
        >
          {(field) => (
            <label>
              Google operations
              <Input
                name={field.name}
                readOnly={result.waiting}
                value={field.state.value}
                aria-invalid={!field.state.meta.isValid}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                required
              />
              {!field.state.meta.isValid && <span role="alert">Enter valid operation names.</span>}
            </label>
          )}
        </form.Field>
      )}
    </Confirm>
  )
}
