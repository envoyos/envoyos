/**
 * Form example: the kit's Form relying on the browser's own checks.
 * @stability unstable
 * @since 0.0.1
 */
import { FieldLabel } from "@envoyos/ui/field"
import { Form, FormField, FormFieldError, FormSubmit, type FormValues } from "@envoyos/ui/form"
import { Input } from "@envoyos/ui/input"
import { toast } from "@envoyos/ui/toast"

function subscribe(values: FormValues) {
  const email = values["email"]

  return new Promise((resolve) => setTimeout(resolve, 800)).then(() => {
    toast.success(`Subscribed ${typeof email === "string" ? email : "you"} to the weekly summary`)
  })
}

/**
 * The kit's Form relying on the browser's own checks.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function NativeChecks() {
  return (
    <Form onSubmit={subscribe} className="w-full max-w-[400px]">
      <FormField name="email">
        <FieldLabel>Email for the weekly summary</FieldLabel>
        <Input name="email" type="email" required placeholder="you@example.com" />
        <FormFieldError />
      </FormField>
      <FormSubmit variant="secondary">Subscribe</FormSubmit>
    </Form>
  )
}
