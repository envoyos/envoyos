/**
 * Textarea example: disabled, invalid, read-only and long text.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Textarea } from "@envoyos/ui/textarea"

const LONG_NOTE = [
  "Line one of a long note.",
  "Line two keeps going.",
  "Line three.",
  "Line four.",
  "Line five.",
  "Line six.",
  "Line seven.",
  "Line eight.",
  "Line nine.",
  "Line ten, and now it scrolls inside the well instead of growing."
].join("\n")

/**
 * Disabled, invalid, read-only and long text.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function States() {
  return (
    <div className="grid w-full max-w-[560px] grid-cols-1 gap-5 sm:grid-cols-2">
      <Field disabled>
        <FieldLabel>Disabled</FieldLabel>
        <Textarea defaultValue="Locked while the invoice is being processed." />
      </Field>
      <Field invalid>
        <FieldLabel>Invalid</FieldLabel>
        <Textarea defaultValue="<script>" />
        <FieldError>Remove the HTML tags</FieldError>
      </Field>
      <Field>
        <FieldLabel>Read-only</FieldLabel>
        <Textarea readOnly defaultValue="Invoices are emailed on the first of each month." />
      </Field>
      <Field>
        <FieldLabel>Long text</FieldLabel>
        <Textarea defaultValue={LONG_NOTE} />
      </Field>
    </div>
  )
}
