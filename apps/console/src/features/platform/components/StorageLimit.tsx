/**
 * How much file storage an app uses, and the limit the owner sets.
 * @stability unstable
 * @since 0.0.1
 */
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
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { Progress } from "@envoyos/ui/progress"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { setQuota } from "../atoms/workloads.ts"
import { gigabytes, quotaForm } from "../model/quotaForm.ts"
import type { Workload } from "../model/workload.ts"

type Usage = Workload["storage"]

function LimitDialog({ app, usage, close }: { app: string; usage: Usage; close: () => void }) {
  const { notify } = useScreen()
  const format = useFormat()
  const write = useWrite(setQuota(app))
  const [previous] = useState(usage.limit)

  const minimum = usage.stored + usage.reserved
  const schema = quotaForm(minimum, format.bytes(minimum))
  const form = useForm({
    defaultValues: { limit: gigabytes(previous) },
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      const { limit } = Schema.decodeSync(schema)(value)
      if (limit === previous) return close()

      return write.submit({ previous, limit }).then((exit) => {
        if (exit._tag === "Failure") return

        notify("Storage limit updated")
        close()
      })
    }
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !write.pending) close()
      }}
    >
      <DialogContent className="sm:w-[420px]" showClose={!write.pending}>
        <DialogHeader>
          <DialogTitle>Edit storage limit</DialogTitle>
          <DialogDescription>The app can’t save more files once it reaches the limit.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-2">
            <form.Field name="limit">
              {(field) => {
                const error = fieldError(field.state.meta)

                return (
                  <Field invalid={!!error}>
                    <FieldLabel>Limit in GB</FieldLabel>
                    <Input
                      inputMode="decimal"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {error
                      ? <FieldError role="alert">{error}</FieldError>
                      : <FieldDescription>It uses {format.bytes(minimum)} now.</FieldDescription>}
                  </Field>
                )
              }}
            </form.Field>
            {write.message() && <p role="alert" className="text-xs text-danger-fg">{write.message()}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose size="md" variant="ghost" disabled={write.pending}>Cancel</DialogClose>
            <Button type="submit" loading={write.pending} disabled={write.pending}>Save limit</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * The row with the app's file storage and its limit.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageLimit({ app, usage }: { app: string; usage: Usage }) {
  const format = useFormat()
  const [editing, setEditing] = useState(false)

  const { limit, reserved, stored } = usage
  const used = stored + reserved

  return (
    <SettingsRow
      title="File storage"
      hint={format.bytes(used) + " of " + format.bytes(limit) + (used >= limit ? ". The app can’t save more." : "")}
    >
      <Progress
        className="w-20"
        size="sm"
        aria-label="File storage used"
        value={limit ? Math.min(100, used * 100 / limit) : 100}
        tone={used >= limit ? "danger" : "accent"}
      />
      <Button variant="secondary" onClick={() => setEditing(true)}>Edit limit</Button>
      {editing && <LimitDialog app={app} usage={usage} close={() => setEditing(false)} />}
    </SettingsRow>
  )
}
