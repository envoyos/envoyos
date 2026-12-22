/**
 * Add, rotate, test, enable and disable named provider keys.
 * @stability unstable
 * @since 0.0.1
 */
import type { connection } from "@envoyos/protocol/ai/Connections"
import { providers } from "@envoyos/protocol/ai/Profiles"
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
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { KeyRound, PlusIcon, ShieldCheck } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { type ReactNode, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { addConnection, testConnection, updateConnection } from "../atoms/providers.ts"
import { addProviderForm, rotateProviderForm } from "../model/providerForm.ts"
import { providerName } from "../model/providerName.ts"
import { ProviderPicker } from "./ModelPicker.tsx"
import { RowMenu } from "./RowActions.tsx"

type Connection = typeof connection.Type

type Action = "rotate" | "test" | "enable" | "disable"

const titles = {
  rotate: "Rotate key",
  test: "Test connection",
  enable: "Enable connection",
  disable: "Disable connection"
} satisfies Record<Action, string>

/**
 * The button that adds a provider connection.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AddProvider() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <PlusIcon size={14} />Add provider
      </Button>
      {open && <AddProviderDialog close={() => setOpen(false)} />}
    </>
  )
}

/**
 * The row menu for one provider connection.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProviderActions({ connection }: { connection: Connection }) {
  const [action, setAction] = useState<Action>()
  const close = () => setAction(undefined)

  return (
    <>
      <RowMenu label={connection.name}>
        {connection.enabled && <DropdownMenuItem onSelect={() => setAction("test")}>Test connection</DropdownMenuItem>}
        {connection.enabled && <DropdownMenuItem onSelect={() => setAction("rotate")}>Rotate key</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => setAction(connection.enabled ? "disable" : "enable")}>
          {connection.enabled ? "Disable" : "Enable"} connection
        </DropdownMenuItem>
      </RowMenu>
      {action === "rotate" && <RotateDialog connection={connection} close={close} />}
      {action === "test" && <TestDialog connection={connection} close={close} />}
      {(action === "enable" || action === "disable") && (
        <ToggleDialog connection={connection} enabled={action === "enable"} close={close} />
      )}
    </>
  )
}

function ProviderDialog(
  { title, description, pending, close, children }: {
    title: string
    description: string
    pending: boolean
    close: () => void
    children: ReactNode
  }
) {
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !pending) close()
      }}
    >
      <DialogContent showClose={!pending} className="sm:w-[440px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound size={16} className="text-icon" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

function KeyNotice() {
  return (
    <div className="flex items-start gap-2 rounded-md bg-field px-3 py-2.5 text-xs text-fg-muted">
      <ShieldCheck size={16} className="shrink-0" />Keys are encrypted. Apps only receive model access.
    </div>
  )
}

function KeyField(
  { label, field, preview }: {
    label: string
    preview: boolean
    field: {
      state: { value: string; meta: { isTouched: boolean; errors: ReadonlyArray<unknown> } }
      handleChange: (value: string) => void
      handleBlur: () => void
    }
  }
) {
  const error = fieldError(field.state.meta)

  return (
    <Field invalid={!!error}>
      <FieldLabel>{label}</FieldLabel>
      <Input
        type="password"
        disabled={preview}
        autoComplete="off"
        spellCheck={false}
        maxLength={4096}
        placeholder={preview ? "Preview uses a simulated key" : "Paste an API key"}
        value={preview ? "" : field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.currentTarget.value)}
      />
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>
  )
}

function AddProviderDialog({ close }: { close: () => void }) {
  const { operator, notify } = useScreen()
  const add = useWrite(addConnection)
  const form = useForm({
    defaultValues: { provider: "anthropic", name: "", key: operator.preview ? "preview" : "" },
    validators: { onChange: Schema.toStandardSchemaV1(addProviderForm) },
    onSubmit: ({ value }) =>
      add.submit(Schema.decodeSync(addProviderForm)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Connection saved")
        close()
      })
  })

  return (
    <ProviderDialog
      title="Add provider"
      description="Choose a provider and name this connection."
      pending={add.pending}
      close={close}
    >
      <form
        className="flex min-h-0 flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <DialogBody className="grid grid-cols-1 gap-4">
          <form.Field name="provider">
            {(field) => (
              <ProviderPicker
                label="Provider"
                value={field.state.value}
                change={field.handleChange}
                options={providers.literals.filter((id) => id !== "ollama").map((id) => ({
                  id,
                  name: providerName(id),
                  provider: id,
                  enabled: true
                }))}
              />
            )}
          </form.Field>
          <form.Field name="name">
            {(field) => (
              <Field invalid={!!fieldError(field.state.meta)}>
                <FieldLabel>Connection name</FieldLabel>
                <Input
                  maxLength={80}
                  placeholder="Production"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                />
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
          <form.Field name="key">
            {(field) => <KeyField label="API key" field={field} preview={operator.preview} />}
          </form.Field>
          <KeyNotice />
          {add.failure && (
            <p role="alert">
              {failureMessage(add.result) ?? "Couldn’t save. Check the connection name and refresh your owner session."}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose size="md">Cancel</DialogClose>
          <Button type="submit" loading={add.pending} disabled={add.pending}>Add provider</Button>
        </DialogFooter>
      </form>
    </ProviderDialog>
  )
}

function RotateDialog({ connection, close }: { connection: Connection; close: () => void }) {
  const { operator, notify } = useScreen()
  const update = useWrite(updateConnection(connection.id))
  const form = useForm({
    defaultValues: { provider: String(connection.provider), key: operator.preview ? "preview" : "" },
    validators: { onChange: Schema.toStandardSchemaV1(rotateProviderForm) },
    onSubmit: ({ value }) =>
      update.submit(Schema.decodeSync(rotateProviderForm)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Connection saved")
        close()
      })
  })

  return (
    <ProviderDialog
      title={titles.rotate}
      description={connection.name + " (" + providerName(connection.provider) + ")"}
      pending={update.pending}
      close={close}
    >
      <form
        className="flex min-h-0 flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <DialogBody className="grid grid-cols-1 gap-4">
          <form.Field name="key">
            {(field) => <KeyField label="New API key" field={field} preview={operator.preview} />}
          </form.Field>
          <KeyNotice />
          <p>Linked profiles will use the new key on their next request.</p>
          {update.failure && (
            <p role="alert">
              {failureMessage(update.result) ?? "Couldn’t save. Refresh your owner session and try again."}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose size="md">Cancel</DialogClose>
          <Button type="submit" loading={update.pending} disabled={update.pending}>{titles.rotate}</Button>
        </DialogFooter>
      </form>
    </ProviderDialog>
  )
}

function ToggleDialog({ connection, enabled, close }: { connection: Connection; enabled: boolean; close: () => void }) {
  const { notify } = useScreen()
  const update = useWrite(updateConnection(connection.id))
  const title = enabled ? titles.enable : titles.disable

  return (
    <ProviderDialog
      title={title}
      description={connection.name + " (" + providerName(connection.provider) + ")"}
      pending={update.pending}
      close={close}
    >
      <DialogBody className="grid gap-4">
        <p>
          {enabled
            ? "Linked profiles will be able to use this connection again."
            : "Linked profiles will stop accepting new requests."}
        </p>
        {update.failure && (
          <p role="alert">
            {failureMessage(update.result) ?? "Couldn’t save. Refresh your owner session and try again."}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose size="md">Cancel</DialogClose>
        <Button
          loading={update.pending}
          disabled={update.pending}
          onClick={() =>
            void update.submit({ provider: connection.provider, enabled }).then((exit) => {
              if (Exit.isFailure(exit)) return

              notify("Connection saved")
              close()
            })}
        >
          {title}
        </Button>
      </DialogFooter>
    </ProviderDialog>
  )
}

function TestDialog({ connection, close }: { connection: Connection; close: () => void }) {
  const { operator } = useScreen()
  const test = useWrite(testConnection(connection.id))
  const models = test.result._tag === "Success" ? test.result.value : undefined

  return (
    <ProviderDialog
      title={titles.test}
      description={connection.name + " (" + providerName(connection.provider) + ")"}
      pending={test.pending}
      close={close}
    >
      <DialogBody>
        {models ?
          (
            <>
              <p role="status">
                {operator.preview ? "Preview" : "Connection verified"}. Found {models.length}{" "}
                {models.length === 1 ? "model" : "models"}.
              </p>
              <ul className="mt-3 max-h-60 empty:hidden overflow-auto overscroll-contain divide-y divide-hairline rounded-lg border border-hairline break-all font-mono text-xs text-fg-muted [&_li]:px-3 [&_li]:py-2">
                {models.map((model) => <li key={model}>{model}</li>)}
              </ul>
            </>
          ) :
          <p>Request the model inventory without sending a prompt.</p>}
        {test.failure !== undefined || test.result._tag === "Failure"
          ? (
            <p role="alert" className="mt-3">
              {failureMessage(test.result) ?? "Couldn’t list models. Check the key and model permissions."}
            </p>
          )
          : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose size="md">Close</DialogClose>
        {!models && (
          <Button
            loading={test.pending}
            disabled={test.pending}
            onClick={() => void test.submit(connection.provider)}
          >
            {titles.test}
          </Button>
        )}
      </DialogFooter>
    </ProviderDialog>
  )
}
