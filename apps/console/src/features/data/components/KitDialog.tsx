/**
 * The dialog that creates a recovery kit or verifies a saved one.
 * @stability unstable
 * @since 0.0.1
 */
import { origins } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { FileInput } from "@envoyos/ui/file-input"
import { PasswordInput } from "@envoyos/ui/password-input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import type { AsyncResult, Atom } from "effect/reactivity"
import type { ReactNode } from "react"

import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import type { KitInput, kitRequest } from "../atoms/kit.ts"
import { KitCreateForm, KitVerifyForm } from "../model/kitForm.ts"

type KitFailure = typeof kitRequest extends Atom.AtomResultFn<KitInput, unknown, infer E> ? E : never

// The part of `useWrite(kitRequest)` the dialog shows.
interface KitWrite {
  readonly pending: boolean
  readonly failure: KitFailure | undefined
  readonly result: AsyncResult.AsyncResult<unknown, unknown>
}

/**
 * One form per mode. The values stay in the dialog until the host accepts the request, so a failed request keeps
 * the passphrase and file for a retry.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function KitDialog({ mode, disabled, write, close, submit }: {
  mode: "create" | "verify"
  disabled: boolean
  write: KitWrite
  close: () => void
  submit: (input: KitInput) => Promise<void>
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !write.pending) close()
      }}
    >
      <DialogContent className="sm:w-[420px]">
        {mode === "create" ?
          <CreateKit disabled={disabled} write={write} close={close} submit={submit} /> :
          <VerifyKit disabled={disabled} write={write} close={close} submit={submit} />}
      </DialogContent>
    </Dialog>
  )
}

interface FormProps {
  disabled: boolean
  write: KitWrite
  close: () => void
  submit: (input: KitInput) => Promise<void>
}

function CreateKit({ disabled, write, close, submit }: FormProps) {
  const form = useForm({
    defaultValues: { passphrase: "", repeat: "" } satisfies typeof KitCreateForm.Encoded,
    validators: { onChange: Schema.toStandardSchemaV1(KitCreateForm) },
    onSubmit: ({ value }) => submit({ passphrase: Schema.decodeSync(KitCreateForm)(value).passphrase })
  })

  return (
    <KitForm
      title="Create recovery kit"
      action="Create kit"
      disabled={disabled}
      write={write}
      close={close}
      submit={() => void form.handleSubmit()}
    >
      <p className="text-fg-muted">
        You need this passphrase to restore. EnvoyOS can’t recover it.
      </p>
      {(["passphrase", "repeat"] as const).map((name) => (
        <form.Field key={name} name={name}>
          {(field) => (
            <Field invalid={!!fieldError(field.state.meta)}>
              <FieldLabel>{name === "passphrase" ? "Passphrase" : "Repeat passphrase"}</FieldLabel>
              <PasswordInput
                autoComplete="off"
                value={field.state.value}
                onBlur={field.handleBlur}
                onValueChange={(value) => field.handleChange(value)}
              />
              {fieldError(field.state.meta) ?
                <FieldError role="alert">{fieldError(field.state.meta)}</FieldError> :
                name === "passphrase" && <FieldDescription>At least 16 characters.</FieldDescription>}
            </Field>
          )}
        </form.Field>
      ))}
    </KitForm>
  )
}

function VerifyKit({ disabled, write, close, submit }: FormProps) {
  const form = useForm({
    defaultValues: { file: undefined, passphrase: "", saved: false } as typeof KitVerifyForm.Encoded,
    validators: { onChange: Schema.toStandardSchemaV1(KitVerifyForm) },
    onSubmit: ({ value }) => {
      const { file, passphrase } = Schema.decodeSync(KitVerifyForm)(value)

      return submit({ passphrase, file })
    }
  })

  return (
    <KitForm
      title="Verify saved kit"
      action="Verify"
      disabled={disabled}
      write={write}
      close={close}
      submit={() => void form.handleSubmit()}
    >
      <form.Field name="file">
        {(field) => (
          <Field invalid={!!fieldError(field.state.meta)}>
            <FieldLabel>Recovery kit file</FieldLabel>
            <FileInput
              className="h-8 w-full rounded-md bg-field ps-1 text-xs text-fg-muted file:h-6 file:rounded-sm file:bg-field-2 file:py-0"
              accept=".envoyos"
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.files?.[0])}
            />
            {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
          </Field>
        )}
      </form.Field>
      <form.Field name="passphrase">
        {(field) => (
          <Field invalid={!!fieldError(field.state.meta)}>
            <FieldLabel>Passphrase</FieldLabel>
            <PasswordInput
              autoComplete="off"
              value={field.state.value}
              onBlur={field.handleBlur}
              onValueChange={(value) => field.handleChange(value)}
            />
            {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
          </Field>
        )}
      </form.Field>
      <form.Field name="saved">
        {(field) => (
          <Field invalid={!!fieldError(field.state.meta)}>
            <label className="flex items-start gap-2">
              <Checkbox
                checked={field.state.value}
                onCheckedChange={(checked) => {
                  field.handleChange(checked === true)
                  field.handleBlur()
                }}
              />
              The kit and its passphrase are stored apart, away from this server.
            </label>
            {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
          </Field>
        )}
      </form.Field>
    </KitForm>
  )
}

function KitForm({ title, action, disabled, write, close, submit, children }: {
  title: string
  action: string
  disabled: boolean
  write: KitWrite
  close: () => void
  submit: () => void
  children: ReactNode
}) {
  const failure = write.failure

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!disabled) submit()
      }}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <div className="grid gap-4 text-[13px]">
          {children}
          {failure?._tag === "FreshSignInRequired" ?
            (
              <a className="underline" href={origins("app").account + "?destination=console"}>
                Sign in again to continue
              </a>
            ) :
            failure && (
              <p role="alert">
                {failure._tag === "RecoveryKitError"
                  ? failure.reason === "Invalid"
                    ? "Could not open the kit. Check the file and passphrase."
                    : "Could not prepare the recovery key. Try again in this browser."
                  : failureMessage(write.result) ?? "Could not submit the request. Check the host and try again."}
              </p>
            )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={write.pending} onClick={close}>Cancel</Button>
        <Button type="submit" loading={write.pending} disabled={disabled}>{action}</Button>
      </DialogFooter>
    </form>
  )
}
