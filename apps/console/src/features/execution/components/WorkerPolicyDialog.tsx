/**
 * Change one app's dispatch mode, limits and working hours.
 * @stability unstable
 * @since 0.0.1
 */
import { workerPolicy } from "@envoyos/protocol/Workflows"
import { Button } from "@envoyos/ui/button"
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
import { Input } from "@envoyos/ui/input"
import { useForm, useStore } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useMemo } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { updatePolicy } from "../atoms/workerPolicies.ts"
import type { WorkerPolicy } from "../model/workerPolicy.ts"
import { workerPolicyForm, workerPolicyValues } from "../model/workerPolicyForm.ts"

/**
 * What each dispatch mode does, as a label and a description.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const dispatchModes = {
  active: ["Active", "Start queued jobs during working hours."],
  paused: ["Paused", "Accept new jobs and hold them until you resume."],
  draining: ["Finishing up", "Finish active work. Reject new jobs and hold queued jobs."],
  stopped: [
    "Stopped",
    "Cancel outstanding work and reject submissions. External changes may already have taken effect."
  ]
} as const satisfies Record<typeof workerPolicy.state.Type, readonly [string, string]>

const fields = [
  ["concurrency", "Concurrent jobs"],
  ["capacity", "Waiting jobs"],
  ["start", "Start"],
  ["end", "End"],
  ["timezone", "Time zone"]
] as const

/**
 * The policy editor. A failed save keeps the draft and shows why.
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

        notify("Worker policy updated")
        close()
      })
  })
  const state = useStore(form.store, (current) => current.values.state)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.pending) close()
      }}
    >
      <DialogContent className="sm:w-[470px]" showClose={!save.pending}>
        <DialogHeader>
          <DialogTitle>{policy.name} workers</DialogTitle>
          <DialogDescription>Choose when jobs run and how many can run at once.</DialogDescription>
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
            <div className="grid gap-2">
              <div
                className="grid grid-cols-2 gap-1 rounded-lg bg-field p-1 sm:grid-cols-4"
                role="group"
                aria-label="Dispatch mode"
              >
                {workerPolicy.state.literals.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="focus-ring rounded-md px-1 py-1.5 text-xs font-medium text-fg-muted hover:text-fg aria-pressed:bg-selected aria-pressed:text-ink motion-safe:transition-colors motion-safe:duration-150"
                    aria-pressed={state === key}
                    onClick={() => form.setFieldValue("state", key)}
                  >
                    {dispatchModes[key][0]}
                  </button>
                ))}
              </div>
              <p
                aria-live="polite"
                className={"min-h-12 text-xs sm:min-h-8 " + (state === "stopped" ? "text-danger" : "text-fg-muted")}
              >
                {dispatchModes[state][1]}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {fields.map(([name, label]) => (
                <form.Field name={name} key={name}>
                  {(field) => (
                    <Field
                      invalid={!!fieldError(field.state.meta)}
                      className={name === "timezone" ? "col-span-full" : ""}
                    >
                      <FieldLabel>{label}</FieldLabel>
                      <Input
                        value={field.state.value}
                        inputMode={name === "concurrency" || name === "capacity" ? "numeric" : "text"}
                        onBlur={field.handleBlur}
                        onChange={(event) => field.handleChange(event.currentTarget.value)}
                      />
                      {fieldError(field.state.meta) && (
                        <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                      )}
                    </Field>
                  )}
                </form.Field>
              ))}
            </div>
            <p className="text-xs text-fg-muted">
              Start and end use the time zone. For all-day access, enter 00:00 and 24:00. Overnight hours are allowed.
            </p>
            {AsyncResult.isFailure(save.result) && !save.pending && (
              <p role="alert" className="text-xs text-danger">
                {failureMessage(save.result) ?? "Couldn’t save. Refresh the policy before retrying."}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" disabled={save.pending} />}>
              Cancel
            </DialogClose>
            <Button
              type="submit"
              loading={save.pending}
              disabled={save.pending}
              variant={state === "stopped" ? "danger" : "primary"}
            >
              {state === "stopped" ? "Stop and cancel jobs" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
