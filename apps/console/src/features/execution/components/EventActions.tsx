/**
 * Send one event again to the subscribers that did not get it.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Exit, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { eventDeliveriesAtom, replayEvent } from "../atoms/events.ts"
import type { Event } from "../model/event.ts"
import { eventActions, undelivered } from "../model/eventActions.ts"
import { executionName } from "../model/recordName.ts"
import { ReplayForm } from "../model/replayForm.ts"

function SendAgain({ event, subscribers, close }: {
  event: Event
  subscribers: ReadonlyArray<string>
  close: () => void
}) {
  const { notify } = useScreen()
  const replay = useWrite(replayEvent(event.id))
  const form = useForm({
    defaultValues: { reason: "Sent again from Console" },
    validators: { onChange: Schema.toStandardSchemaV1(ReplayForm) },
    onSubmit: ({ value }) =>
      replay.submit(Schema.decodeSync(ReplayForm)(value)).then((exit) => {
        if (!Exit.isSuccess(exit)) return

        close()
        notify(eventActions.replay.receipt)
      })
  })

  return (
    <Confirm
      title={eventActions.replay.question}
      action={eventActions.replay.label}
      danger={eventActions.replay.danger}
      pending={replay.pending}
      failure={replay.message()}
      onCancel={close}
      onConfirm={() => void form.handleSubmit()}
    >
      <p>
        {executionName(event)} goes to {subscribers.map(humanize).join(" and ")}{" "}
        again. Anything that already got it is left alone.
      </p>
      <Disclosure label="More options">
        <form.Field name="reason">
          {(field) => (
            <Field invalid={!!fieldError(field.state.meta)}>
              <FieldLabel>Note for the history</FieldLabel>
              <Input
                value={field.state.value}
                readOnly={replay.pending}
                onBlur={field.handleBlur}
                onChange={(change) => field.handleChange(change.currentTarget.value)}
              />
              {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
            </Field>
          )}
        </form.Field>
      </Disclosure>
    </Confirm>
  )
}

/**
 * The send again button, shown only while a delivery of this event failed.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function EventActions({ event }: { event: Event }) {
  const deliveries = Option.getOrElse(AsyncResult.value(useAtomValue(eventDeliveriesAtom(event.id))), () => [])
  const [open, setOpen] = useState(false)
  const subscribers = undelivered(deliveries)

  if (!subscribers.length) return null

  return (
    <>
      <Button onClick={() => setOpen(true)}>{eventActions.replay.label}</Button>
      {open && <SendAgain event={event} subscribers={subscribers} close={() => setOpen(false)} />}
    </>
  )
}
