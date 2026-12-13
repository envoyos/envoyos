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
import { Dialog, DialogContent, DialogTitle } from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { useForm } from "@tanstack/react-form"
import { Cause, Option, Predicate, Schema } from "effect"
import { useEffect, useState } from "react"

import { type Change, labels } from "../lib/actions.ts"
import type { bind } from "../lib/atomRegistry.ts"
import { title } from "../lib/records.ts"

function microdollars(amount: string) {
  const [whole, part = ""] = amount.trim().split(".")
  return Number(whole) * 1_000_000 + Number(part.padEnd(6, "0"))
}
const limit = Schema.String.check(
  Schema.makeFilter((value) =>
    /^(?:[0-9]+(?:\.[0-9]{1,6})?|\.[0-9]{1,6})$/.test(value.trim()) &&
    Schema.is(budget.fields.limit)(microdollars(value))
  )
)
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
  const validator = action === "budget" ? limit : action === "reconnect" ? operations : replayReason

  const form = useForm({
    defaultValues: { value: "", start: "22:00", end: "08:00" },
    validators: { onChange: Schema.toStandardSchemaV1(timeRange) },
    onSubmit: ({ value: fields }) => {
      const value = action === "quiet" ? [minutes(fields.start), minutes(fields.end)].join("-") : fields.value

      setStarted(true)
      submit({ row, key: change.key, value: action === "budget" ? String(microdollars(value)) : value })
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
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) cancel()
      }}
    >
      <DialogContent showClose={false} morph={false} className="w-[min(480px,calc(100%-2rem))]">
        <form
          className="overflow-y-auto p-5 [&_p]:my-2 [&_p]:text-fg-muted [&_p]:wrap-anywhere [&_label]:grid [&_label]:gap-1.5 [&_label]:mt-3 [&_footer]:flex [&_footer]:justify-end [&_footer]:gap-2 [&_footer]:mt-5"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogTitle className="text-[15px] font-semibold">{labels[action]}?</DialogTitle>
          <p>{title(row)} {row.id != null && <small className="ml-2 text-fg-muted">{String(row.id)}</small>}</p>
          {action === "disconnect" && (
            <p>Apps using this account will lose access. Check the app list before continuing.</p>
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
          {(action === "budget" || action === "replay" || action === "reconnect") && (
            <form.Field
              name="value"
              validators={{ onChange: Schema.toStandardSchemaV1(validator) }}
            >
              {(field) => (
                <label>
                  {action === "budget"
                    ? "Monthly limit (USD)"
                    : action === "reconnect"
                    ? "Google operations"
                    : "Reason for retry"}
                  <Input
                    name={field.name}
                    readOnly={!!deliveries}
                    inputMode={action === "budget" ? "decimal" : "text"}
                    value={field.state.value}
                    aria-invalid={!field.state.meta.isValid}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    required
                  />
                  {!field.state.meta.isValid && (
                    <span role="alert">
                      {action === "budget"
                        ? "Enter $0 to $1,000,000 with up to six decimal places."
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
                    <fieldset className="mt-3">
                      <legend className="mb-1.5">{name === "start" ? "From" : "Until"}</legend>
                      <div className="flex items-center gap-2">
                        {(["hour", "minute"] as const).map((part, index) => (
                          <Select<string>
                            key={part}
                            value={field.state.value.split(":")[index]!}
                            onValueChange={(value) => {
                              if (value === null) return
                              const parts = field.state.value.split(":")
                              parts[index] = value
                              field.handleChange(parts.join(":"))
                            }}
                          >
                            {index === 1 && <span aria-hidden="true">:</span>}
                            <SelectTrigger
                              aria-label={`${name === "start" ? "From" : "Until"} ${part}`}
                              className="w-24 tabular-nums"
                            />
                            <SelectContent>
                              {Array.from({ length: index === 0 ? 24 : 60 }, (_, n) => {
                                const number = String(n).padStart(2, "0")
                                return <SelectItem key={number} value={number}>{number}</SelectItem>
                              })}
                            </SelectContent>
                          </Select>
                        ))}
                      </div>
                    </fieldset>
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
      </DialogContent>
    </Dialog>
  )
}
