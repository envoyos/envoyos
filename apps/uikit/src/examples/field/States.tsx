/**
 * Field example: a disabled field and an invalid field with a long error.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"

/**
 * A disabled field and an invalid field with a long error.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function States() {
  return (
    <div className="grid w-full max-w-[560px] grid-cols-1 gap-5 sm:grid-cols-2">
      <Field disabled>
        <FieldLabel>Workspace address</FieldLabel>
        <Input defaultValue="northwind" />
        <FieldDescription>The address is locked while a custom domain is connected.</FieldDescription>
      </Field>
      <Field invalid>
        <FieldLabel>Workspace address</FieldLabel>
        <Input defaultValue="north wind" />
        <FieldError>
          Addresses use lowercase letters, numbers and hyphens only, so replace the space between the words
        </FieldError>
      </Field>
    </div>
  )
}
