/**
 * Replace the signing key of one webhook.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { rotateWebhookKey } from "../atoms/webhooks.ts"
import type { Webhook } from "../model/webhook.ts"
import { webhookActions } from "../model/webhookActions.ts"
import { SigningKeyForm } from "../model/webhookForm.ts"
import { WebhookKeyField } from "./WebhookKeyField.tsx"

/**
 * Take a new key for `webhook`, then close.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ReplaceKeyDialog({ webhook, close }: { webhook: Webhook; close: () => void }) {
  const { notify } = useScreen()
  const rotate = useWrite(rotateWebhookKey(webhook.id))
  const form = useForm({
    defaultValues: { key: "" },
    validators: { onChange: Schema.toStandardSchemaV1(SigningKeyForm) },
    onSubmit: ({ value }) =>
      rotate.submit(Schema.decodeSync(SigningKeyForm)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify(webhookActions.rotate.receipt)
        close()
      })
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !rotate.pending) close()
      }}
    >
      <DialogContent className="sm:w-[440px]" showClose={!rotate.pending}>
        <DialogHeader>
          <DialogTitle>Replace signing key</DialogTitle>
          <DialogDescription>Calls fail until both sides use the new key.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-3 text-[13px]">
            <form.Field name="key">
              {(field) => (
                <WebhookKeyField
                  value={field.state.value}
                  error={fieldError(field.state.meta)}
                  change={field.handleChange}
                  blur={field.handleBlur}
                />
              )}
            </form.Field>
            {rotate.message() && <p role="alert" className="text-danger-fg">{rotate.message()}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose size="md" disabled={rotate.pending}>Cancel</DialogClose>
            <Button type="submit" loading={rotate.pending} disabled={rotate.pending}>Replace key</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
