/**
 * Quick capture: one text field that goes to the owner's capture app.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { Form, FormField } from "@envoyos/ui/form"
import { Textarea } from "@envoyos/ui/textarea"
import { useState } from "react"

/**
 * Asks for the text, then hands it to `onSend`. `app` and `title` name where it goes. `onBack` returns to the list.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CapturePrompt({ app, title, onBack, onSend }: {
  readonly app: string
  readonly title: string
  readonly onBack: () => void
  readonly onSend: (text: string) => void
}) {
  const [error, fail] = useState("")

  return (
    <Form
      className="grid gap-4 p-5 text-[13px]"
      onSubmit={(values) => {
        const text = String(values["text"] ?? "").trim()

        if (!text) return fail("Write something to capture.")
        onSend(text)
      }}
    >
      <FormField name="text">
        <FieldLabel>Capture</FieldLabel>
        <Textarea name="text" autoFocus rows={3} maxLength={65536} />
        <FieldDescription>{title} in {app}. Choose another app in Personalization.</FieldDescription>
      </FormField>
      {error && <p role="alert" className="text-xs text-danger-fg">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onBack}>Back</Button>
        <Button type="submit" variant="primary">Send to {app}</Button>
      </div>
    </Form>
  )
}
