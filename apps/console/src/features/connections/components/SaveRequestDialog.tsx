/**
 * Save requests the owner already made, so they run again in the same order.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { XIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { flowInputAtom, flowReceiptsAtom, saveFlow } from "../atoms/flows.ts"
import { flowForm, type FlowFormValues, flowSchedules } from "../model/flowForm.ts"
import { RequestInput } from "./RequestInput.tsx"

// The server keeps a call's input for one day, so an older call can’t become a step.
const kept = 86_400_000

function StepInput({ id }: { id: string }) {
  const input = useAtomValue(flowInputAtom(id))

  if (AsyncResult.isFailure(input)) {
    return <p role="alert" className="text-xs text-danger-fg">This can’t be read anymore. Run the tool again.</p>
  }
  if (!AsyncResult.isSuccess(input)) return <p role="status" className="text-xs text-fg-muted">Loading…</p>

  return (
    <>
      <p className="text-xs text-fg-muted">{input.value.account}, {input.value.target}</p>
      <RequestInput input={input.value.request.input} />
    </>
  )
}

/**
 * Pick the steps, a name and when it runs.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SaveRequestDialog({ close }: { close: () => void }) {
  const { notify } = useScreen()
  const format = useFormat()
  const save = useWrite(saveFlow)
  const [id] = useState(() => crypto.randomUUID())
  const [opened] = useState(() => Date.now())
  const [app, setApp] = useState("")
  const receipts = useAtomValue(flowReceiptsAtom(app))

  const calls = AsyncResult.isSuccess(receipts)
    ? receipts.value.filter((call) => opened - call.started < kept)
    : []
  const defaultValues: FlowFormValues = { name: "", app: "", receipts: [], schedule: "manual", onFailure: "pause" }
  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(flowForm(id)) },
    onSubmit: ({ value }) =>
      save.submit(Schema.decodeSync(flowForm(id))(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Request saved")
        close()
      })
  })
  const label = (receipt: string) => {
    const call = calls.find((item) => item.id === receipt)

    return call ? humanize(call.operation) + ", " + format.ago(call.started, opened) : receipt
  }

  // The first step sets the app. Removing every step lets another app's calls back in.
  function steps(next: ReadonlyArray<string>) {
    const first = next.length ? app || calls.find((item) => item.id === next[0])?.app || "" : ""
    setApp(first)
    form.setFieldValue("app", first)
    form.setFieldValue("receipts", next)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.pending) close()
      }}
    >
      <DialogContent className="sm:w-[480px]" showClose={!save.pending}>
        <DialogHeader>
          <DialogTitle>New saved request</DialogTitle>
          <DialogDescription>
            Repeat tools you ran today, with the same input. Changes still ask you first.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
            <form.Field name="receipts">
              {(field) => (
                <>
                  {field.state.value.length > 0 && (
                    <ol className="divide-y divide-divider rounded-xl border border-hairline">
                      {field.state.value.map((receipt, index) => (
                        <li key={receipt} className="grid min-w-0 gap-1.5 px-3 py-2.5">
                          <span className="flex min-h-6 items-center justify-between gap-3">
                            <span className="min-w-0 truncate font-medium">{index + 1}. {label(receipt)}</span>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label={"Remove step " + (index + 1)}
                              onClick={() => steps(field.state.value.filter((item) => item !== receipt))}
                            >
                              <XIcon size={14} />
                            </Button>
                          </span>
                          <StepInput id={receipt} />
                        </li>
                      ))}
                    </ol>
                  )}
                  <Choice
                    label={field.state.value.length ? "Add another step" : "Tool to repeat"}
                    value=""
                    loading={AsyncResult.isInitial(receipts)}
                    options={calls.filter((call) => !field.state.value.includes(call.id)).map((call) => ({
                      id: call.id,
                      name: label(call.id)
                    }))}
                    disabled={field.state.value.length >= 20}
                    change={(receipt) => steps([...field.state.value, receipt])}
                    error={fieldError(field.state.meta)}
                  />
                  {AsyncResult.isSuccess(receipts) && !calls.length && !app && (
                    <p className="text-xs text-fg-muted">You ran no tools today. Try one on the Tools page first.</p>
                  )}
                </>
              )}
            </form.Field>
            <form.Field name="name">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  <FieldLabel>Name</FieldLabel>
                  <Input
                    value={field.state.value}
                    maxLength={128}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                    placeholder="Daily inbox check"
                  />
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                </Field>
              )}
            </form.Field>
            <form.Field name="schedule">
              {(field) => (
                <Choice
                  label="When it runs"
                  options={flowSchedules}
                  value={field.state.value}
                  change={(value) => {
                    const chosen = flowSchedules.find((item) => item.id === value)
                    if (chosen) field.handleChange(chosen.id)
                  }}
                />
              )}
            </form.Field>
            <Disclosure label="More options">
              <form.Field name="onFailure">
                {(field) => (
                  <Choice
                    label="If a step fails"
                    options={[{ id: "pause", name: "Pause it" }, { id: "continue", name: "Try again next time" }]}
                    value={field.state.value}
                    change={(value) => field.handleChange(value === "continue" ? "continue" : "pause")}
                  />
                )}
              </form.Field>
            </Disclosure>
            {AsyncResult.isFailure(receipts) && (
              <p role="alert" className="text-danger-fg">Couldn’t load your requests. Reload the page to try again.</p>
            )}
            {save.message() && <p role="alert" className="text-danger-fg">{save.message()}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose size="md" disabled={save.pending}>Cancel</DialogClose>
            <Button type="submit" loading={save.pending} disabled={save.pending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
