/**
 * Show the exact target before dispatching any administrative action.
 * @stability unstable
 * @since 0.0.1
 */
import { budget } from "@envoyos/protocol/AI"
import { reason as replayReason } from "@envoyos/protocol/Events"
import { authorize } from "@envoyos/protocol/Integrations"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { useForm } from "@tanstack/react-form"
import { Cause, Option, Predicate, Schema } from "effect"
import { useEffect, useRef, useState } from "react"

import { type Change, labels } from "../lib/actions.ts"
import type { bind } from "../lib/atomRegistry.ts"
import { title } from "../lib/records.ts"

const limit = Schema.NumberFromString.pipe(Schema.decodeTo(budget.fields.limit))
const operations = Schema.String.check(
  Schema.makeFilter((value) =>
    Schema.is(authorize.fields.operations)(value.trim().split(/[,\s]+/)) || "Enter operation names."
  )
)
const clock = Schema.String.check(Schema.isPattern(/^([01]\d|2[0-3]):[0-5]\d$/))
const timeRange = Schema.Struct({ start: clock, end: clock, value: Schema.String }).check(
  Schema.makeFilter(({ start, end }) => start !== end || "Choose different start and end times.")
)

function minutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

/**
 * Preserve the operation key when retrying an interrupted submission.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Confirm(
  { operator, change, cancel, complete, preview }: {
    operator: ReturnType<typeof bind>
    change: Change
    cancel: () => void
    complete: (receipt: unknown) => void
    preview: boolean
  }
) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [started, setStarted] = useState(false)
  const { action, row } = change
  const [deliveries, setDeliveries] = useState<ReadonlyArray<string>>()
  const review = action === "replay" && !deliveries
  const { result, submit } = useMutation(operator.command(review ? "previewReplay" : action))
  const validator = action === "budget" ? limit : action === "reconnect" ? operations : replayReason

  const form = useForm({
    defaultValues: { value: "", start: "22:00", end: "08:00" },
    validators: { onChange: Schema.toStandardSchemaV1(timeRange) },
    onSubmit: ({ value: fields }) => {
      const value = action === "quiet" ? [minutes(fields.start), minutes(fields.end)].join("-") : fields.value

      setStarted(true)
      submit({ row, key: change.key, value })
    }
  })

  const danger = [
    "cancel",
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
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    if (!started || result.waiting || result._tag !== "Success") return
    if (review && Array.isArray(result.value)) {
      setStarted(false)
      setDeliveries(result.value.map(String))
      return
    }

    complete(result.value)
  }, [started, result, complete, review])

  const error = result._tag === "Failure" ? Option.getOrUndefined(Cause.findErrorOption(result.cause)) : null
  const reason = Predicate.isObject(error) ? error._tag : null
  return (
    <dialog
      className="m-auto w-[min(480px,100vw-32px)] rounded-xl bg-panel text-fg p-5 shadow-overlay backdrop:bg-black/25 dark:backdrop:bg-black/40 [&_h2]:font-semibold [&_h2]:text-[15px] [&_p]:my-2 [&_p]:text-fg-muted [&_p]:wrap-anywhere [&_label]:grid [&_label]:gap-1.5 [&_label]:mt-3 [&_input]:border [&_input]:border-hairline [&_input]:bg-bg [&_input]:p-1.5 [&_input]:rounded-md [&_footer]:flex [&_footer]:justify-end [&_footer]:gap-2 [&_footer]:mt-5"
      ref={dialog}
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!result.waiting) cancel()
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <h2 id="confirm-title">{labels[action]}?</h2>
        <p>{title(row)} {row.id != null && <small className="ml-2 text-fg-muted">{String(row.id)}</small>}</p>
        {preview && <p>Only this preview will change.</p>}
        {action === "disconnect" && (
          <p>Apps using this account will lose access. Check the app list before continuing.</p>
        )}
        {action === "reset" && <p>This deletes the guest’s demo records.</p>}
        {action === "reconnect" && <p>Enter operation names separated by commas. Review the permissions in Google.</p>}
        {deliveries && (
          <p role="status">
            {deliveries.length ? "Retry deliveries for " + deliveries.join(", ") : "No deliveries need a retry."}
          </p>
        )}
        {(action === "budget" || action === "replay" || action === "reconnect") && (
          <form.Field
            name="value"
            validators={{ onChange: Schema.toStandardSchemaV1(validator) }}
          >
            {(field) => (
              <label>
                {action === "budget"
                  ? "Monthly limit in microdollars"
                  : action === "reconnect"
                  ? "Google operations"
                  : "Reason for retry"}
                <input
                  name={field.name}
                  readOnly={!!deliveries}
                  inputMode={action === "budget" ? "numeric" : "text"}
                  value={field.state.value}
                  aria-invalid={!field.state.meta.isValid}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  required
                />
                {!field.state.meta.isValid && (
                  <span role="alert">
                    {action === "budget"
                      ? "Enter a whole number from 0 to 1,000,000,000,000."
                      : action === "reconnect"
                      ? "Enter valid operation names."
                      : "Enter a reason of up to 256 characters."}
                  </span>
                )}
              </label>
            )}
          </form.Field>
        )}
        {action === "quiet" && (
          <>
            <p>Replace the default delivery rule for email, Telegram and push. Urgent messages bypass quiet hours.</p>
            {(["start", "end"] as const).map((name) => (
              <form.Field key={name} name={name}>
                {(field) => (
                  <label>
                    {name === "start" ? "From" : "Until"}
                    <input
                      type="time"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                      required
                    />
                  </label>
                )}
              </form.Field>
            ))}
            <form.Subscribe selector={(state) => state.errors.length}>
              {(count) => count > 0 && <p role="alert">Choose different start and end times.</p>}
            </form.Subscribe>
          </>
        )}
        {started && result._tag === "Failure" && !result.waiting && (
          <p role="alert">
            {reason === "Conflict"
              ? "This record changed. Refresh before trying again."
              : reason === "Unauthorized"
              ? "Sign in again to confirm access."
              : "Couldn’t complete this action. Check the current state before retrying."}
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
    </dialog>
  )
}
