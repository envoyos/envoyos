/**
 * Show the exact target before dispatching any administrative action.
 * @stability unstable
 * @since 0.0.1
 */
import { reason as replayReason } from "@envoyos/protocol/Events"
import { authorize } from "@envoyos/protocol/Integrations"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useEffect, useState } from "react"

import { accessFailure, failureTag } from "../lib/accessFailure.ts"
import { type Change, labels } from "../lib/actions.ts"
import type { bind } from "../lib/atomRegistry.ts"
import { title } from "../lib/records.ts"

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
export function Confirm(
  { operator, change, cancel, complete }: {
    operator: ReturnType<typeof bind>
    change: Change
    cancel: () => void
    complete: (receipt: unknown) => void
  }
) {
  const [started, setStarted] = useState(false)
  const { action, row } = change
  const [deliveries, setDeliveries] = useState<ReadonlyArray<string>>()
  const review = action === "replay" && !deliveries
  const { result, submit } = useMutation(operator.command(review ? "previewReplay" : action))
  const validator = action === "reconnect" ? operations : replayReason

  const form = useForm({
    defaultValues: { value: "" },
    onSubmit: ({ value: { value } }) => {
      if (result.waiting || deliveries?.length === 0) return

      setStarted(true)
      submit({ row, key: change.key, value })
    }
  })

  const danger = [
    "clear",
    "removeBudget",
    "cancel",
    "retryStep",
    "cancelWorkflow",
    "remove",
    "unpublish",
    "reset",
    "revoke",
    "revokeClient",
    "disconnect",
    "unbind",
    "stop",
    "disable",
    "reject",
    "close"
  ].includes(action)

  useEffect(() => {
    if (!started || result.waiting || result._tag !== "Success") return
    if (review && Array.isArray(result.value)) {
      setStarted(false)
      setDeliveries(result.value.map(String))
      return
    }

    complete(result.value)
  }, [started, result, complete, review])

  const reason = failureTag(result)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) cancel()
      }}
    >
      <DialogContent showClose={false} morph={false} className="w-[min(480px,calc(100%-2rem))]">
        <form
          className="overflow-y-auto overscroll-contain p-5 text-left [&_p]:my-2 [&_p]:text-fg-muted [&_p]:wrap-anywhere [&_label]:grid [&_label]:gap-1.5 [&_label]:mt-3 [&_footer]:flex [&_footer]:justify-end [&_footer]:gap-2 [&_footer]:mt-5"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogTitle className="text-[15px] font-semibold">{labels[action]}?</DialogTitle>
          <p>{title(row)} {row.id != null && <small className="ml-2 text-fg-muted">{String(row.id)}</small>}</p>
          {action === "retryStep" && (
            <p>
              Retry <strong>{String(row.step)}</strong>{" "}
              only if you verified the provider did not complete it. Retrying a completed step can duplicate the action.
            </p>
          )}
          {action === "confirmStep" && (
            <p>
              Confirm only if the provider shows <strong>{String(row.step)}</strong>{" "}
              was delivered. The workflow will continue without sending it again.
            </p>
          )}
          {action === "cancelWorkflow" && (
            <p>Stop the remaining work. This cannot undo an action the provider already completed.</p>
          )}
          {action === "clear" && (
            <p>
              {row.app === "*" && row.category === "*"
                ? "This removes your default delivery schedule and limits."
                : "Notifications will follow the next matching rule."}
            </p>
          )}
          {action === "disconnect" && (
            <p>Apps using this account will lose access. Check the app list before continuing.</p>
          )}
          {action === "unbind" && (
            <p>
              Agents using this access will pause at their next automatic run. Review and save each affected agent to
              resume it.
            </p>
          )}
          {action === "removeBudget" && (
            <p>Removing this {String(row.period)} limit allows spending up to any other applicable limits.</p>
          )}
          {action === "reset" && <p>This deletes the guest’s demo records.</p>}
          {action === "reconnect" && (
            <p>Enter operation names separated by commas. Review the permissions in Google.</p>
          )}
          {deliveries && (
            <p role="status">
              {deliveries.length ? "Retry deliveries for " + deliveries.join(", ") : "No deliveries need a retry."}
            </p>
          )}
          {(action === "replay" || action === "reconnect") && (
            <form.Field
              name="value"
              validators={{ onChange: Schema.toStandardSchemaV1(validator) }}
            >
              {(field) => (
                <label>
                  {action === "reconnect"
                    ? "Google operations"
                    : "Reason for retry"}
                  <Input
                    name={field.name}
                    readOnly={!!deliveries || result.waiting}
                    value={field.state.value}
                    aria-invalid={!field.state.meta.isValid}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    required
                  />
                  {!field.state.meta.isValid && (
                    <span role="alert">
                      {action === "reconnect"
                        ? "Enter valid operation names."
                        : "Enter a reason of up to 256 characters."}
                    </span>
                  )}
                </label>
              )}
            </form.Field>
          )}
          {started && result._tag === "Failure" && !result.waiting && (
            <p role="alert">
              {reason === "Conflict"
                ? "This record changed. Refresh before trying again."
                : reason === "Unauthorized"
                ? "Sign in again to confirm access."
                : accessFailure(result) ?? "Couldn’t complete this action. Check the current state before retrying."}
            </p>
          )}
          <footer>
            <Button type="button" variant="secondary" disabled={result.waiting} onClick={cancel}>Cancel</Button>
            <Button
              type="submit"
              variant={danger ? "danger" : "primary"}
              disabled={result.waiting || deliveries?.length === 0}
            >
              {result.waiting ? "Working…" : review ? labels.previewReplay : labels[action]}
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  )
}
