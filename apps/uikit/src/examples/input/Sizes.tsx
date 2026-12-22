/**
 * Input example: the small, medium and large sizes.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"

/**
 * The small, medium and large sizes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sizes() {
  return (
    <div className="flex w-full max-w-80 flex-col gap-5">
      <Field>
        <FieldLabel>Search teammates</FieldLabel>
        <Input size="sm" placeholder="Name or email" />
        <FieldDescription>Small, 24px tall.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel>Username</FieldLabel>
        <Input placeholder="mira" />
        <FieldDescription>Medium, 32px tall, and 44px on touch screens.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel>Question</FieldLabel>
        <Input size="lg" placeholder="Ask anything" />
        <FieldDescription>Large, 44px tall.</FieldDescription>
      </Field>
    </div>
  )
}
