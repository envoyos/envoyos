/**
 * Change when one app's background jobs run and how many run at once.
 * @stability unstable
 * @since 0.0.1
 */
import { workerPolicy } from "@envoyos/protocol/Workflows"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { NumberInput } from "@envoyos/ui/number-input"
import { Switch } from "@envoyos/ui/switch"
import { TimePicker } from "@envoyos/ui/time-picker"
import { useForm, useStore } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { useMemo } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { TimeZoneSelect } from "../../../components/TimeZoneSelect.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { updatePolicy } from "../atoms/workerPolicies.ts"
import type { WorkerPolicy } from "../model/workerPolicy.ts"
import { workerPolicyForm, workerPolicyValues } from "../model/workerPolicyForm.ts"

/**
 * What each state of an app's background jobs does, as a label and a description.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const dispatchModes = {
  active: ["On", "Jobs start as soon as there is room."],
  paused: ["Paused", "New jobs wait until you turn this back on."],
  draining: ["Finishing up", "Running jobs finish. Waiting jobs stay, new ones are refused."],
  stopped: ["Stopped", "Running and waiting jobs are cancelled. Changes already made elsewhere stay."]
} as const satisfies Record<typeof workerPolicy.state.Type, readonly [string, string]>

/**
 * The background jobs dialog of one app. A failed save keeps the draft and shows why.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkerPolicyDialog({ policy, close }: { policy: WorkerPolicy; close: () => void }) {
  const { notify } = useScreen()
  const save = useWrite(updatePolicy(policy.app))
  const schema = useMemo(() => workerPolicyForm(policy.revision), [policy.revision])
  const form = useForm({
    defaultValues: workerPolicyValues(policy, Intl.DateTimeFormat().resolvedOptions().timeZone),
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      save.submit(Schema.decodeSync(schema)(value)).then((exit) => {
        if (!Exit.isSuccess(exit)) return

        notify("Background jobs updated")
        close()
      })
  })
  const { state, allDay } = useStore(form.store, (current) => current.values)
  const failure = save.message()

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.pending) close()
      }}
    >
      <DialogContent className="sm:w-[440px]" showClose={!save.pending}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AppMark app={policy.app} />
            {policy.name} background jobs
          </DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid gap-4 text-left">
            <div className="grid grid-cols-2 items-start gap-3">
              <Choice
                label="Status"
                value={state}
                options={workerPolicy.state.literals.map((id) => ({ id, name: dispatchModes[id][0] }))}
                change={(id) => {
                  const next = workerPolicy.state.literals.find((literal) => literal === id)
                  if (next) form.setFieldValue("state", next)
                }}
              />
              <form.Field name="concurrency">
                {(field) => (
                  <Field invalid={!!fieldError(field.state.meta)}>
                    <FieldLabel>At once</FieldLabel>
                    <NumberInput
                      aria-label="Jobs at once"
                      min={1}
                      max={32}
                      value={field.state.value}
                      onValueChange={(value) => field.handleChange(value)}
                    />
                    {fieldError(field.state.meta) && (
                      <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                    )}
                  </Field>
                )}
              </form.Field>
              <p
                aria-live="polite"
                className={"col-span-full -mt-1 text-xs " + (state === "stopped" ? "text-danger-fg" : "text-fg-muted")}
              >
                {dispatchModes[state][1]}
              </p>
            </div>
            <div className="grid gap-3 rounded-xl border border-hairline px-3 py-2.5">
              <label className="flex min-h-7 items-center justify-between gap-3 text-[13px] font-medium">
                Any time of day
                <Switch checked={allDay} onCheckedChange={(checked) => form.setFieldValue("allDay", checked)} />
              </label>
              {!allDay && (
                <div className="grid grid-cols-2 items-start gap-3">
                  {([["start", "From"], ["end", "To"]] as const).map(([name, label]) => (
                    <form.Field name={name} key={name}>
                      {(field) => (
                        <Field invalid={!!fieldError(field.state.meta)}>
                          <FieldLabel>{label}</FieldLabel>
                          <TimePicker
                            aria-label={label}
                            step={30}
                            value={field.state.value}
                            onValueChange={(value) => field.handleChange(value)}
                          />
                          {fieldError(field.state.meta) && (
                            <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                          )}
                        </Field>
                      )}
                    </form.Field>
                  ))}
                </div>
              )}
            </div>
            <Disclosure label="More options">
              <form.Field name="capacity">
                {(field) => (
                  <Field invalid={!!fieldError(field.state.meta)}>
                    <FieldLabel>Jobs that can wait</FieldLabel>
                    <NumberInput
                      aria-label="Jobs that can wait"
                      min={1}
                      max={10_000}
                      step={100}
                      value={field.state.value}
                      onValueChange={(value) => field.handleChange(value)}
                    />
                    <FieldDescription>New jobs are refused once this many wait.</FieldDescription>
                    {fieldError(field.state.meta) && (
                      <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                    )}
                  </Field>
                )}
              </form.Field>
              <form.Field name="timezone">
                {(field) => (
                  <Field>
                    <FieldLabel>Time zone</FieldLabel>
                    <TimeZoneSelect value={field.state.value} change={(zone) => field.handleChange(zone)} />
                  </Field>
                )}
              </form.Field>
            </Disclosure>
            {failure && <p role="alert" className="text-xs text-danger-fg">{failure}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="secondary" disabled={save.pending} />}>
              Cancel
            </DialogClose>
            <Button
              type="submit"
              loading={save.pending}
              disabled={save.pending}
              variant={state === "stopped" ? "danger" : "primary"}
            >
              {state === "stopped" ? "Stop and cancel jobs" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
