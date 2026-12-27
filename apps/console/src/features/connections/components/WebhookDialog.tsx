/**
 * Add a webhook: receive events from a connected service, or send an app's events elsewhere.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"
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
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type ComponentProps, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { serviceAppsAtom } from "../atoms/apps.ts"
import { addWebhook } from "../atoms/webhooks.ts"
import { WebhookForm, type WebhookFormValues } from "../model/webhookForm.ts"
import { AccountMark } from "./AccountMark.tsx"
import { WebhookAddress } from "./WebhookAddress.tsx"
import { WebhookKeyField } from "./WebhookKeyField.tsx"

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

function Ready({ provider, id }: { provider: string; id: string }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Webhook added</DialogTitle>
        <DialogDescription>
          Paste this address into {providerLabel("account", provider)}’s webhook settings.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <WebhookAddress provider={provider} id={id} />
      </DialogBody>
      <DialogFooter>
        <DialogClose size="md" variant="primary">Done</DialogClose>
      </DialogFooter>
    </>
  )
}

function Form({ close, added }: { close: () => void; added: (provider: string, id: string) => void }) {
  const { notify } = useScreen()
  const add = useWrite(addWebhook)
  const apps = useAtomValue(serviceAppsAtom)
  const refreshApps = useAtomRefresh(serviceAppsAtom)
  const accounts = useAtomValue(accountsAtom)
  const refreshAccounts = useAtomRefresh(accountsAtom)

  const connected = AsyncResult.isSuccess(accounts) ? accounts.value.filter((item) => item.state === "active") : []
  const running = AsyncResult.isSuccess(apps)
    ? apps.value.filter(({ installation }) => !installation || installation.status === "active")
    : []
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

        const account = value.direction === "incoming" && connected.find(({ id }) => id === value.scope)
        // The other service needs the address, so an incoming webhook shows it before the dialog closes.
        if (account) return added(account.provider, exit.value)

        notify("Webhook added")
        close()
      })
  })

  return (
    <form.Subscribe selector={(state) => state.values.direction}>
      {(direction) => {
        const incoming = direction === "incoming"
        const source: AsyncResult.AsyncResult<unknown, unknown> = incoming ? accounts : apps
        const choices = incoming
          ? connected.map(({ id, label, provider }) => ({ id, name: label, icon: <AccountMark provider={provider} /> }))
          : running.map(({ id, name, slug }) => ({ id, name, icon: <AppMark app={slug ?? id} /> }))

        return (
          <>
            <DialogHeader>
              <DialogTitle>Add webhook</DialogTitle>
              <DialogDescription>
                {incoming
                  ? "A service tells your apps when something happens."
                  : "An app tells another service when something happens."}
              </DialogDescription>
            </DialogHeader>
            <form
              noValidate
              className="flex min-h-0 flex-col"
              onSubmit={(event) => {
                event.preventDefault()
                void form.handleSubmit()
              }}
            >
              <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
                <form.Field name="direction">
                  {(field) => (
                    <SegmentedControl
                      aria-label="Direction"
                      value={field.state.value}
                      onValueChange={(value) => {
                        form.setFieldValue("scope", "", { dontUpdateMeta: true, dontValidate: true })
                        field.handleChange(value === "outgoing" ? "outgoing" : "incoming")
                      }}
                    >
                      <SegmentedControlItem value="incoming">Receive</SegmentedControlItem>
                      <SegmentedControlItem value="outgoing">Send</SegmentedControlItem>
                    </SegmentedControl>
                  )}
                </form.Field>
                <form.Field name="scope">
                  {(field) => (
                    <Choice
                      label={incoming ? "From" : "App"}
                      options={choices}
                      loading={AsyncResult.isInitial(source)}
                      value={field.state.value}
                      change={field.handleChange}
                      error={fieldError(field.state.meta)}
                    />
                  )}
                </form.Field>
                {!AsyncResult.isInitial(source) && !choices.length && (
                  <div
                    className="flex flex-wrap items-center gap-2 text-xs text-fg-muted"
                    role={AsyncResult.isFailure(source) ? "alert" : "status"}
                  >
                    {AsyncResult.isFailure(source)
                      ? "Couldn’t load these."
                      : incoming
                      ? "Connect an account first."
                      : "Install an app first."}
                    {AsyncResult.isFailure(source) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={incoming ? refreshAccounts : refreshApps}
                      >
                        Try again
                      </Button>
                    )}
                  </div>
                )}
                {!incoming && (
                  <form.Field name="destination">
                    {(field) => (
                      <TextField
                        label="Send to"
                        type="url"
                        placeholder="https://hooks.example.com/events"
                        value={field.state.value}
                        error={fieldError(field.state.meta)}
                        change={field.handleChange}
                        blur={field.handleBlur}
                      />
                    )}
                  </form.Field>
                )}
                <form.Field name="label">
                  {(field) => (
                    <TextField
                      label="Name"
                      placeholder="New issues"
                      maxLength={80}
                      value={field.state.value}
                      error={fieldError(field.state.meta)}
                      change={field.handleChange}
                      blur={field.handleBlur}
                    />
                  )}
                </form.Field>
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
                    <WebhookKeyField
                      value={field.state.value}
                      error={fieldError(field.state.meta)}
                      change={field.handleChange}
                      blur={field.handleBlur}
                    />
                  )}
                </form.Field>
                {add.message() && <p role="alert" className="text-danger-fg">{add.message()}</p>}
              </DialogBody>
              <DialogFooter>
                <DialogClose size="md" disabled={add.pending}>Cancel</DialogClose>
                <Button type="submit" loading={add.pending} disabled={add.pending}>Add webhook</Button>
              </DialogFooter>
            </form>
          </>
        )
      }}
    </form.Subscribe>
  )
}

/**
 * The form, then the address to paste into the other service.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WebhookDialog({ close }: { close: () => void }) {
  const busy = useAtomValue(addWebhook).waiting
  const [ready, setReady] = useState<{ provider: string; id: string }>()

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent className="sm:w-[440px]" showClose={!busy}>
        {ready
          ? <Ready {...ready} />
          : <Form close={close} added={(provider, id) => setReady({ provider, id })} />}
      </DialogContent>
    </Dialog>
  )
}
