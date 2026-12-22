/**
 * The one line an operation asks for before it runs.
 * @stability unstable
 * @since 0.0.1
 */
import type { HomeOperation } from "@envoyos/api/Operations"
import { Button } from "@envoyos/ui/button"
import { FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { Form, FormField, FormFieldError } from "@envoyos/ui/form"
import { Input } from "@envoyos/ui/input"
import { useState } from "react"

/**
 * Asks for `operation`'s field, then hands the input to `onRun`. `onBack` returns to the palette's list.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OperationPrompt({ operation, onBack, onRun }: {
  readonly operation: HomeOperation
  readonly onBack: () => void
  readonly onRun: (input: Readonly<Record<string, string>>) => void
}) {
  const [error, fail] = useState("")
  const field = operation.field
  if (!field) return null

  return (
    <Form
      className="grid gap-4 p-5 text-[13px]"
      onSubmit={(values) => {
        const value = String(values[field.name] ?? "").trim()

        if (field.required && !value) {
          return fail("Enter " + field.label.toLowerCase() + " to run " + operation.title + ".")
        }
        onRun(value ? { [field.name]: value } : {})
      }}
    >
      <FormField name={field.name}>
        <FieldLabel>{field.label}</FieldLabel>
        <Input
          name={field.name}
          autoFocus
          autoComplete="off"
          required={field.required}
          {...field.maxLength ? { maxLength: field.maxLength } : {}}
        />
        <FieldDescription>{operation.description} Runs in {operation.appName}.</FieldDescription>
        <FormFieldError />
      </FormField>
      {error && <p role="alert" className="text-xs text-danger-fg">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onBack}>Back</Button>
        <Button type="submit" variant="primary">Run {operation.title}</Button>
      </div>
    </Form>
  )
}
