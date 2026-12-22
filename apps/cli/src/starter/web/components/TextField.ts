/**
 * The generated `web/src/components/TextField.tsx`: a labelled text input or text area bound to a form field.
 * @stability unstable
 * @since 0.0.1
 */
import { imports } from "../Imports.ts"

/**
 * The generated shared `TextField.tsx`. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const textField = (system: boolean) =>
  imports(
    [
      system && "import { Field, FieldError, FieldLabel } from \"@envoyos/ui/field\"",
      system && "import { Input } from \"@envoyos/ui/input\"",
      system && "import { Textarea } from \"@envoyos/ui/textarea\""
    ],
    ["import { fieldError, type FieldMeta } from \"../lib/fieldError.ts\""]
  ) +
  `
export interface TextFieldApi {
  readonly name: string
  readonly state: { readonly value: string; readonly meta: FieldMeta }
  readonly handleChange: (value: string) => void
  readonly handleBlur: () => void
}

export function TextField({ label, field, multiline = false, type = "text", autoComplete }: {
  readonly label: string
  readonly field: TextFieldApi
  readonly multiline?: boolean
  readonly type?: "text" | "password" | "number"
  readonly autoComplete?: string
}) {
  const error = fieldError(field.state.meta)
  const control = {
    name: field.name,
    value: field.state.value,
    onBlur: field.handleBlur,
    onChange: (event: { readonly currentTarget: { readonly value: string } }) =>
      field.handleChange(event.currentTarget.value)
  }

  return (
${
  system
    ? `    <Field invalid={!!error}>
      <FieldLabel>{label}</FieldLabel>
      {multiline
        ? <Textarea {...control} rows={8} />
        : <Input {...control} type={type} autoComplete={autoComplete} />}
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>`
    : `    <label className="flex flex-col gap-1 text-sm font-medium">
      {label}
      {multiline
        ? <textarea {...control} rows={8} aria-invalid={!!error} className="rounded-md border px-3 py-2" />
        : (
          <input
            {...control}
            type={type}
            autoComplete={autoComplete}
            aria-invalid={!!error}
            className="rounded-md border px-3 py-2"
          />
        )}
      {error && <span role="alert" className="text-red-700 dark:text-red-400">{error}</span>}
    </label>`
}
  )
}
`
