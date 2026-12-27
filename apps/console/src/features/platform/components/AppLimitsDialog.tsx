/**
 * Change how much CPU, memory and database one app may use.
 * @stability unstable
 * @since 0.0.1
 */
import type { Managed, Request } from "@envoyos/protocol/Agent"
import { presets, ResourceLimits } from "@envoyos/protocol/DiagnosticsHost"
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
import { NumberInput } from "@envoyos/ui/number-input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

import { fieldError } from "../../../lib/fieldError.ts"
import { connectionLimitsForm } from "../model/connectionLimitsForm.ts"

type Limits = typeof ResourceLimits.Type
type Values = { readonly [Key in keyof Limits]: number | null }

const fields = [
  { key: "cpu", label: "CPU", unit: "cores", step: 0.25 },
  { key: "memoryMiB", label: "Memory", unit: "MB", step: 128 },
  { key: "connections", label: "Database connections", unit: undefined, step: 1 }
] as const

/**
 * The limits dialog. The host refuses the change when the limits are no longer `expected`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppLimitsDialog({ app, name, expected, minimum, allowance, disabled, send, close }: {
  app: typeof Managed.Type
  name: string
  expected: Limits
  /** The fewest connections this app version needs. */
  minimum: number
  /** The most connections the app may hold without taking them from another app. */
  allowance: number
  disabled: boolean
  send: (request: typeof Request.Type) => void
  close: () => void
}) {
  const form = useForm({
    defaultValues: expected as Values,
    validators: {
      onChange: Schema.toStandardSchemaV1(connectionLimitsForm({ minimum, allowance, current: expected }))
    },
    onSubmit: ({ value }) => {
      const limits = Schema.decodeUnknownSync(ResourceLimits)(value)
      if (fields.some(({ key }) => limits[key] !== expected[key])) {
        send({ action: "resources", id: app.id, slug: app.slug, revision: app.revision, expected, ...limits })
      }
      close()
    }
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[400px]">
        <DialogHeader>
          <DialogTitle>Limits for {name}</DialogTitle>
          <DialogDescription>
            {app.running ? "The app restarts to pick these up." : "They apply the next time the app starts."}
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
          <DialogBody className="grid grid-cols-1 gap-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Sizes">
              {Object.entries(presets).map(([label, preset]) => (
                <Button
                  key={label}
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    for (const { key } of fields) form.setFieldValue(key, preset[key])
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
            {fields.map(({ key, label, unit, step }) => (
              <form.Field key={key} name={key}>
                {(field) => {
                  const error = fieldError(field.state.meta)

                  return (
                    <Field invalid={!!error}>
                      <FieldLabel>{label}</FieldLabel>
                      <NumberInput
                        {...unit && { unit }}
                        step={step}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onValueChange={(value) => field.handleChange(value)}
                      />
                      {error && <FieldError role="alert">{error}</FieldError>}
                    </Field>
                  )
                }}
              </form.Field>
            ))}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="secondary" />}>Cancel</DialogClose>
            <Button type="submit" disabled={disabled}>{app.running ? "Save and restart" : "Save limits"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
