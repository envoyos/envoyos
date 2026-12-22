/**
 * Field example: a label, an input and a description in one column.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"

/**
 * A label, an input and a description in one column.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Anatomy() {
  return (
    <Field className="max-w-96">
      <FieldLabel>Project name</FieldLabel>
      <Input placeholder="Marketing site" />
      <FieldDescription>Shown in the sidebar and in invitations.</FieldDescription>
    </Field>
  )
}
