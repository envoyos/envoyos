/**
 * Form example: a failure that belongs to the whole form, shown in the summary, then a retry that works.
 * @stability unstable
 * @since 0.0.1
 */
import { useRef } from "react"

import { FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { Form, FormField, FormSubmit, FormSummary, type FormValues } from "@envoyos/ui/form"
import { Input } from "@envoyos/ui/input"
import { toast } from "@envoyos/ui/toast"

/**
 * A failure that belongs to the whole form, shown in the summary, then a retry that works.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function FormError() {
  const attempts = useRef(0)

  // Stands in for a request that fails every other time.
  const send = (values: FormValues) =>
    new Promise((resolve) => setTimeout(resolve, 900)).then(() => {
      attempts.current += 1
      if (attempts.current % 2 === 1) {
        return { form: "Couldn't reach the server. Check your connection and try again." }
      }

      const note = values["note"]
      toast.success(`Sent: ${typeof note === "string" ? note : ""}`)
      return undefined
    })

  return (
    <Form onSubmit={send} className="w-full max-w-[400px]">
      <FormSummary />
      <FormField name="note">
        <FieldLabel>Deploy note</FieldLabel>
        <Input name="note" defaultValue="Retry the deployment" />
        <FieldDescription>The first send fails; the retry goes through.</FieldDescription>
      </FormField>
      <FormSubmit>Send</FormSubmit>
    </Form>
  )
}
