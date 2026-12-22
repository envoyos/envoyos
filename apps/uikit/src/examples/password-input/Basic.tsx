/**
 * Password input example: a secret API key the reader can reveal before copying it.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { PasswordInput } from "@envoyos/ui/password-input"

/**
 * A secret API key the reader can reveal before copying it.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  return (
    <Field className="max-w-96">
      <FieldLabel>Secret API key</FieldLabel>
      <PasswordInput placeholder="sk_live_…" autoComplete="off" defaultValue="sk_live_8f2c41d09a" />
      <FieldDescription>Press the eye to check it before you copy it.</FieldDescription>
    </Field>
  )
}
