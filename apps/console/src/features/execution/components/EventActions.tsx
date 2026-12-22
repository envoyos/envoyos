/**
 * Replay for one event: review the deliveries it would retry, then confirm.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { replayEvent, reviewReplay } from "../atoms/events.ts"
import type { Event } from "../model/event.ts"
import { eventActions } from "../model/eventActions.ts"
import { executionName } from "../model/recordName.ts"
import { ReplayForm } from "../model/replayForm.ts"

function ReplayDialog({ event, close }: { event: Event; close: () => void }) {
  const { notify } = useScreen()
  const review = useWrite(reviewReplay(event.id))
  const replay = useWrite(replayEvent(event.id))
  const [subscribers, setSubscribers] = useState<ReadonlyArray<string>>()
  const current = subscribers ? replay : review
  const result: AsyncResult.AsyncResult<unknown, unknown> = current.result
  const form = useForm({
    defaultValues: { reason: "" },
    validators: { onChange: Schema.toStandardSchemaV1(ReplayForm) },
    onSubmit: ({ value }) => {
      const { reason } = Schema.decodeSync(ReplayForm)(value)

      if (!subscribers) {
        return review.submit({ reason }).then((exit) => {
          if (Exit.isSuccess(exit)) setSubscribers(exit.value)
        })
      }

      return replay.submit({ reason }).then((exit) => {
        if (!Exit.isSuccess(exit)) return

        close()
        notify(eventActions.replay.receipt)
      })
    }
  })

  return (
    <Confirm
      title={eventActions.replay.label + "?"}
      action={subscribers ? eventActions.replay.label : "Review deliveries"}
      danger={eventActions.replay.danger}
      pending={current.pending}
      disabled={subscribers?.length === 0}
      failure={AsyncResult.isFailure(result) && !current.pending
        ? failureMessage(result) ?? "Couldn’t complete this action. Check the current state before retrying."
        : undefined}
      onCancel={close}
      onConfirm={() => void form.handleSubmit()}
    >
      <p>
        {executionName(event)} <small className="ml-2 text-fg-muted">{event.id}</small>
      </p>
      {subscribers && (
        <p>{subscribers.length ? "Retry deliveries for " + subscribers.join(", ") : "No deliveries need a retry."}</p>
      )}
      <form.Field name="reason">
        {(field) => (
          <Field invalid={!!fieldError(field.state.meta)}>
            <FieldLabel>Reason for retry</FieldLabel>
            <Input
              value={field.state.value}
              readOnly={!!subscribers || current.pending}
              onBlur={field.handleBlur}
              onChange={(change) => field.handleChange(change.currentTarget.value)}
            />
            {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
          </Field>
        )}
      </form.Field>
    </Confirm>
  )
}

/**
 * The replay button, and its dialog while open.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function EventActions({ event }: { event: Event }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>{eventActions.replay.label}</Button>
      {open && <ReplayDialog event={event} close={() => setOpen(false)} />}
    </>
  )
}
