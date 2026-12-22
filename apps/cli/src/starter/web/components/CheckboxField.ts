/**
 * The generated `web/src/components/CheckboxField.tsx`: a labelled checkbox bound to a form field.
 * @stability unstable
 * @since 0.0.1
 */
import { imports } from "../Imports.ts"

/**
 * The generated shared `CheckboxField.tsx`. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const checkboxField = (system: boolean) =>
  imports(
    [
      system && "import { Checkbox } from \"@envoyos/ui/checkbox\"",
      system && "import { Label } from \"@envoyos/ui/label\""
    ],
    ["import { fieldError, type FieldMeta } from \"../lib/fieldError.ts\""]
  ) +
  `
export interface CheckboxFieldApi {
  readonly state: { readonly value: boolean; readonly meta: FieldMeta }
  readonly handleChange: (value: boolean) => void
}

export function CheckboxField({ label, field }: { readonly label: string; readonly field: CheckboxFieldApi }) {
  const error = fieldError(field.state.meta)

  return (
    <div className="flex flex-col gap-1">
${
  system
    ? `      <Label className="flex items-center gap-2">
        <Checkbox checked={field.state.value} onCheckedChange={(checked) => field.handleChange(checked === true)} />
        {label}
      </Label>
      {error && <p role="alert" className="text-xs text-danger-fg">{error}</p>}`
    : `      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={field.state.value}
          onChange={(event) => field.handleChange(event.currentTarget.checked)}
        />
        {label}
      </label>
      {error && <span role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</span>}`
}
    </div>
  )
}
`
