/**
 * Quick capture: one text field that goes to the owner's capture app.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { Form, FormField, FormFieldError, FormSubmit, FormSummary } from "@envoyos/ui/form"
import { Textarea } from "@envoyos/ui/textarea"
import { useRef } from "react"

import { type Draft, draftFor, editDraft, forgetDraft, keepDraft, savedDraft } from "../model/draft.ts"

/**
 * Asks for the text, then hands it and its idempotency key to `onSend`, which answers whether it landed. The text stays
 * until then, so a failure keeps it for a retry with the same key. `app` and `title` name where it goes. `onBack`
 * returns to the list.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CapturePrompt({ app, title, onBack, onSend }: {
  readonly app: string
  readonly title: string
  readonly onBack: () => void
  readonly onSend: (text: string, key: string) => Promise<boolean>
}) {
  const draft = useRef<Draft | undefined>(savedDraft())

  return (
    <Form
      className="grid gap-4 p-5 text-[13px]"
      onSubmit={(values) => {
        const text = String(values["text"] ?? "").trim()

        if (!text) return { fields: { text: "Write something to capture." } }

        const current = draftFor(draft.current, text)
        draft.current = current
        keepDraft(current)

        return onSend(text, current.key).then((sent) => {
          if (!sent) return { form: "Couldn’t send to " + app + ". Check the connection and try again." }

          draft.current = undefined
          forgetDraft()
        })
      }}
    >
      <FormField name="text">
        <FieldLabel>Capture</FieldLabel>
        <Textarea
          name="text"
          autoFocus
          rows={3}
          maxLength={65536}
          defaultValue={draft.current?.text ?? ""}
          onChange={(event) => keepDraft(editDraft(draft.current, event.currentTarget.value.trim()))}
        />
        <FieldDescription>{title} in {app}. Choose another app in Personalization.</FieldDescription>
        <FormFieldError />
      </FormField>
      <FormSummary />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onBack}>Back</Button>
        <FormSubmit variant="primary">Send to {app}</FormSubmit>
      </div>
    </Form>
  )
}
