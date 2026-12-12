import { Button } from "@envoyos/tide-ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/tide-ui/dialog"
import { useForm } from "@tanstack/react-form"
import * as Schema from "effect/Schema"
import { type FormEvent, useCallback, useMemo } from "react"
import { shownError, TextField } from "./TextField.tsx"

const isSubmitting = (state: { readonly isSubmitting: boolean }) => state.isSubmitting

/** A name as a form takes it: trimmed, 1 to `max` characters, said plainly when it isn't. */
export const typedName = (max: number) =>
  Schema.Trim.check(
    Schema.isMinLength(1, { message: "Give it a name." }),
    Schema.isMaxLength(max, { message: `Keep it to ${max} characters.` })
  )

const nameFormOf = (max: number) => Schema.toStandardSchemaV1(Schema.Struct({ name: typedName(max) }))

/** Renames something (a device, a passkey) in a small dialog; `onSave` resolves once the new name is kept. */
export function RenameDialog({
  open,
  onOpenChange,
  title,
  label,
  name,
  max,
  onSave
}: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly title: string
  readonly label: string
  readonly name: string
  readonly max: number
  /** Saves the trimmed name; a rejection keeps the dialog open. */
  readonly onSave: (name: string) => Promise<boolean>
}) {
  const nameForm = useMemo(() => nameFormOf(max), [max])
  const form = useForm({
    defaultValues: { name },
    validators: { onChange: nameForm },
    onSubmit: async ({ value }) => {
      if (await onSave(value.name.trim())) onOpenChange(false)
    }
  })
  const submit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void form.handleSubmit()
  }, [form])
  const close = useCallback(() => onOpenChange(false), [onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="settings-surface sm:w-[420px]">
        <form noValidate onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <form.Field name="name">
              {(field) => (
                <TextField
                  label={label}
                  value={field.state.value}
                  error={shownError(field.state.meta, field.form.state.submissionAttempts > 0)}
                  onChange={field.handleChange}
                  onBlur={field.handleBlur}
                />
              )}
            </form.Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <form.Subscribe selector={isSubmitting}>
              {(submitting) => <Button type="submit" loading={submitting}>Save</Button>}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
