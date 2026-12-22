/**
 * Register incoming relays and outgoing subscriptions, or rotate one key.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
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
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { ComponentProps, ReactNode } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { serviceAppsAtom } from "../atoms/apps.ts"
import { addWebhook, rotateWebhookKey } from "../atoms/webhooks.ts"
import type { Webhook } from "../model/webhook.ts"
import { SigningKeyForm, WebhookForm, type WebhookFormValues } from "../model/webhookForm.ts"

function Frame({ title, description, pending, close, submit, children, footer }: {
  title: string
  description: string
  pending: boolean
  close: () => void
  submit: () => void
  children: ReactNode
  footer: ReactNode
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close()
      }}
    >
      <DialogContent className="sm:w-[460px]" showClose={!pending}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-3">{children}</DialogBody>
          <DialogFooter>
            <DialogClose disabled={pending}>Cancel</DialogClose>
            {footer}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function TextField({ label, value, error, change, blur, ...props }: {
  label: string
  value: string
  error: string | undefined
  change: (value: string) => void
  blur: () => void
} & Omit<ComponentProps<typeof Input>, "value" | "onChange" | "onBlur">) {
  return (
    <Field invalid={!!error}>
      <FieldLabel>{label}</FieldLabel>
      <Input {...props} value={value} onBlur={blur} onChange={(event) => change(event.currentTarget.value)} />
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>
  )
}

function RotateKey({ webhook, close }: { webhook: Webhook; close: () => void }) {
  const { notify } = useScreen()
  const rotate = useWrite(rotateWebhookKey(webhook.id))
  const form = useForm({
    defaultValues: { key: "" },
    validators: { onChange: Schema.toStandardSchemaV1(SigningKeyForm) },
    onSubmit: ({ value }) =>
      rotate.submit(Schema.decodeSync(SigningKeyForm)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return
        notify("Signing key rotated")
        close()
      })
  })

  return (
    <Frame
      title="Rotate signing key"
      description="Update the other endpoint to use the new signing key."
      pending={rotate.pending}
      close={close}
      submit={() => void form.handleSubmit()}
      footer={<Button type="submit" loading={rotate.pending} disabled={rotate.pending}>Rotate key</Button>}
    >
      <form.Field name="key">
        {(field) => (
          <TextField
            label="Signing key"
            type="password"
            placeholder="whsec_…"
            autoComplete="new-password"
            value={field.state.value}
            error={fieldError(field.state.meta)}
            change={field.handleChange}
            blur={field.handleBlur}
          />
        )}
      </form.Field>
      {rotate.result._tag === "Failure" && (
        <p role="alert">{failureMessage(rotate.result) ?? "Couldn’t rotate the key. Try again."}</p>
      )}
    </Frame>
  )
}

function AddWebhook({ close }: { close: () => void }) {
  const { notify } = useScreen()
  const add = useWrite(addWebhook)
  const apps = useAtomValue(serviceAppsAtom)
  const refreshApps = useAtomRefresh(serviceAppsAtom)
  const accounts = useAtomValue(accountsAtom)
  const refreshAccounts = useAtomRefresh(accountsAtom)
  const defaultValues: WebhookFormValues = {
    label: "",
    direction: "incoming",
    scope: "",
    destination: "",
    events: "",
    key: ""
  }
  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(WebhookForm) },
    onSubmit: ({ value }) =>
      add.submit(Schema.decodeSync(WebhookForm)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return
        notify("Webhook created")
        close()
      })
  })

  return (
    <form.Subscribe selector={(state) => state.values.direction}>
      {(direction) => {
        const incoming = direction === "incoming"
        const source: AsyncResult.AsyncResult<unknown, unknown> = incoming ? accounts : apps
        const choices = incoming
          ? AsyncResult.isSuccess(accounts)
            ? accounts.value.filter((item) => item.state === "active").map(({ id, label }) => ({ id, name: label }))
            : []
          : AsyncResult.isSuccess(apps)
          ? apps.value.filter(({ installation }) => !installation || installation.status === "active")
          : []

        return (
          <Frame
            title="Add webhook"
            description="Choose which events to receive or send."
            pending={add.pending}
            close={close}
            submit={() => void form.handleSubmit()}
            footer={
              <form.Subscribe selector={(state) => state.values.scope}>
                {(scope) => (
                  <Button
                    type="submit"
                    loading={add.pending}
                    disabled={add.pending || !choices.some((item) => item.id === scope)}
                  >
                    Create webhook
                  </Button>
                )}
              </form.Subscribe>
            }
          >
            <form.Field name="label">
              {(field) => (
                <TextField
                  label="Name"
                  maxLength={80}
                  value={field.state.value}
                  error={fieldError(field.state.meta)}
                  change={field.handleChange}
                  blur={field.handleBlur}
                />
              )}
            </form.Field>
            <form.Field name="direction">
              {(field) => (
                <Choice
                  label="Direction"
                  options={["incoming", "outgoing"]}
                  value={field.state.value}
                  change={(value) => {
                    form.setFieldValue("scope", "")
                    field.handleChange(value === "outgoing" ? "outgoing" : "incoming")
                  }}
                />
              )}
            </form.Field>
            <form.Field name="scope">
              {(field) => (
                <Choice
                  label={incoming ? "Account" : "Application"}
                  options={choices}
                  loading={AsyncResult.isInitial(source)}
                  value={field.state.value}
                  change={field.handleChange}
                />
              )}
            </form.Field>
            {!AsyncResult.isInitial(source) && !choices.length && (
              <div
                className="flex min-h-8 flex-wrap items-center gap-2 text-xs text-fg-muted"
                role={AsyncResult.isFailure(source) ? "alert" : "status"}
              >
                {AsyncResult.isFailure(source)
                  ? incoming ? "Couldn’t load accounts." : "Couldn’t load apps."
                  : incoming
                  ? "Connect an account to receive events."
                  : "Activate an app to send events."}
                {AsyncResult.isFailure(source) && (
                  <Button type="button" size="sm" onClick={incoming ? refreshAccounts : refreshApps}>Retry</Button>
                )}
              </div>
            )}
            {!incoming && (
              <form.Field name="destination">
                {(field) => (
                  <TextField
                    label="Destination"
                    type="url"
                    placeholder="https://…"
                    value={field.state.value}
                    error={fieldError(field.state.meta)}
                    change={field.handleChange}
                    blur={field.handleBlur}
                  />
                )}
              </form.Field>
            )}
            <form.Field name="events">
              {(field) => (
                <TextField
                  label="Events"
                  placeholder="issue.created, issue.updated"
                  value={field.state.value}
                  error={fieldError(field.state.meta)}
                  change={field.handleChange}
                  blur={field.handleBlur}
                />
              )}
            </form.Field>
            <form.Field name="key">
              {(field) => (
                <TextField
                  label="Signing key"
                  type="password"
                  placeholder="whsec_…"
                  autoComplete="new-password"
                  value={field.state.value}
                  error={fieldError(field.state.meta)}
                  change={field.handleChange}
                  blur={field.handleBlur}
                />
              )}
            </form.Field>
            {add.result._tag === "Failure" && (
              <p role="alert">
                {failureMessage(add.result) ?? "Couldn’t save the webhook. Check the details and try again."}
              </p>
            )}
          </Frame>
        )
      }}
    </form.Subscribe>
  )
}

/**
 * Add a webhook, or rotate the signing key of `current`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WebhookDialog({ current, close }: { current?: Webhook | undefined; close: () => void }) {
  return current ? <RotateKey webhook={current} close={close} /> : <AddWebhook close={close} />
}
