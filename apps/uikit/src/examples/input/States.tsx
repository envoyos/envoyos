/**
 * Input example: filled, disabled, read-only, invalid, empty and overflowing inputs.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"

/**
 * Filled, disabled, read-only, invalid, empty and overflowing inputs.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function States() {
  return (
    <div className="grid w-full max-w-[560px] grid-cols-1 gap-5 sm:grid-cols-2">
      <Field>
        <FieldLabel>Filled</FieldLabel>
        <Input defaultValue="mira" />
      </Field>
      <Field disabled>
        <FieldLabel>Disabled</FieldLabel>
        <Input defaultValue="admin" />
      </Field>
      <Field>
        <FieldLabel>Read-only</FieldLabel>
        <Input readOnly defaultValue="ana@example.com" />
      </Field>
      <Field invalid>
        <FieldLabel>Invalid</FieldLabel>
        <Input defaultValue="mira okafor" />
      </Field>
      <Field>
        <FieldLabel>Empty</FieldLabel>
        <Input placeholder="Placeholder text" />
      </Field>
      <Field>
        <FieldLabel>Long value</FieldLabel>
        <Input defaultValue="a-very-long-project-name-that-is-far-too-wide-for-this-field-to-show" />
      </Field>
    </div>
  )
}
