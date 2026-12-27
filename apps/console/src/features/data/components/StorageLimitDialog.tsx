/**
 * Change how much one app may store.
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
import { NumberInput } from "@envoyos/ui/number-input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { setQuota } from "../../platform/atoms/workloads.ts"
import { limitBytes, limitGigabytes, storageLimitForm } from "../model/storageLimit.ts"

/**
 * The storage limit dialog. It saves against the limit the owner saw when it opened, so a change made elsewhere fails
 * instead of being overwritten.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageLimitDialog({ app, name, used, limit: current, close }: {
  /** The installation ID, or the slug of a registered app. */
  app: string
  name: string
  /** Stored bytes plus the bytes held for pending uploads. */
  used: number
  /** The limit in bytes. */
  limit: number
  close: () => void
}) {
  const { notify } = useScreen()
  const format = useFormat()
  const write = useWrite(setQuota(app))
  const [previous] = useState(current)

  const form = useForm({
    defaultValues: { limit: limitGigabytes(previous) as number | null },
    validators: { onChange: Schema.toStandardSchemaV1(storageLimitForm(used, format.bytes(used))) },
    onSubmit: ({ value }) => {
      const limit = limitBytes(value.limit ?? 0)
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
      <DialogContent className="sm:w-[380px]" showClose={!write.pending}>
        <DialogHeader>
          <DialogTitle>Edit storage limit</DialogTitle>
          <DialogDescription>{name} can’t upload past this size.</DialogDescription>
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
                    <FieldLabel>Limit</FieldLabel>
                    <NumberInput
                      unit="GB"
                      step={0.25}
                      largeStep={5}
                      format={{ maximumFractionDigits: 2 }}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onValueChange={(value) => field.handleChange(value)}
                    />
                    {error
                      ? <FieldError role="alert">{error}</FieldError>
                      : <FieldDescription>{format.bytes(used)} in use</FieldDescription>}
                  </Field>
                )
              }}
            </form.Field>
            {write.message() && <p role="alert" className="text-xs text-danger-fg">{write.message()}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button type="button" disabled={write.pending} variant="secondary" />}>
              Cancel
            </DialogClose>
            <Button type="submit" loading={write.pending} disabled={write.pending}>Save limit</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
