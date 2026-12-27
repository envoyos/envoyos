/**
 * The dialogs that add an email channel and check a channel's verification code.
 * @stability unstable
 * @since 0.0.1
 */
import type { DestinationRegistration } from "@envoyos/protocol/Notifications"
import { origins } from "@envoyos/react/Branding"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { OTPInput } from "@envoyos/ui/otp-input"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import type { AsyncResult } from "effect/reactivity"
import { type ReactNode, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { registerChannel, verifyChannel } from "../atoms/channels.ts"
import type { Channel } from "../model/channel.ts"
import { ChannelCodeForm, EmailChannelForm, emailRegistration } from "../model/emailChannelForm.ts"
import { channelActions } from "../model/settingsActions.ts"

// A channel whose code went out, or may have. `registration` is kept so the dialog can send a new code.
interface Sent {
  readonly id: string
  readonly registration: typeof DestinationRegistration.Type
  readonly outcome: string
}

// The server committed the channel but the provider refused the code or was never reached.
const undelivered = (outcome: string) => outcome === "failed" || outcome === "rejected"

function SignInAgain() {
  return <a className="underline" href={origins("app").account + "?destination=console"}>Sign in again to continue</a>
}

function Failure({ result, fallback }: { result: AsyncResult.AsyncResult<unknown, unknown>; fallback: string }) {
  if (result._tag !== "Failure" || result.waiting) return null
  if (failureTag(result) === "FreshSignInRequired") return <SignInAgain />

  return <Alert announce tone="danger">{failureMessage(result) ?? fallback}</Alert>
}

function AddressStep({ sent, close }: { sent: (channel: Sent) => void; close: () => void }) {
  const register = useWrite(registerChannel)
  const [refused, refuse] = useState(false)

  const form = useForm({
    defaultValues: { address: "", label: "" } satisfies typeof EmailChannelForm.Encoded,
    validators: {
      onChange: Schema.toStandardSchemaV1(EmailChannelForm),
      onSubmit: Schema.toStandardSchemaV1(EmailChannelForm)
    },
    onSubmit: ({ value }) => {
      const registration = emailRegistration(value)
      refuse(false)

      return register.submit(registration).then((exit) => {
        if (!Exit.isSuccess(exit)) return

        const { id, verification } = exit.value
        if (undelivered(verification)) return refuse(true)

        sent({ id, registration, outcome: verification })
      })
    }
  })

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <DialogHeader>
        <DialogTitle>Add an email address</DialogTitle>
        <DialogDescription>
          You get a code there, to make sure it is yours.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <div className="grid grid-cols-1 gap-3 text-sm">
          <form.Field name="address">
            {(field) => (
              <Field invalid={!!fieldError(field.state.meta)}>
                <FieldLabel>Email address</FieldLabel>
                <Input
                  type="email"
                  name={field.name}
                  autoComplete="email"
                  maxLength={254}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                />
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
          <form.Field name="label">
            {(field) => (
              <Field invalid={!!fieldError(field.state.meta)}>
                <FieldLabel>Name (optional)</FieldLabel>
                <Input
                  name={field.name}
                  autoComplete="off"
                  maxLength={80}
                  placeholder="Work"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                />
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
          {refused && !register.pending && (
            <Alert announce tone="danger">
              Couldn’t send the code. Check the email service in Services, then try again in a minute.
            </Alert>
          )}
          <Failure result={register.result} fallback="Couldn’t add the address. Check your connection and try again." />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={register.pending} onClick={close}>Cancel</Button>
        <Button type="submit" loading={register.pending} disabled={register.pending}>Send code</Button>
      </DialogFooter>
    </form>
  )
}

function CodeStep({ id, label, note, resend, close }: {
  id: string
  label: string
  note?: ReactNode
  resend?: ReactNode
  close: () => void
}) {
  const { notify } = useScreen()
  const verify = useWrite(verifyChannel(id))
  const [wrong, setWrong] = useState(false)

  const form = useForm({
    defaultValues: { code: "" } satisfies typeof ChannelCodeForm.Encoded,
    validators: { onSubmit: Schema.toStandardSchemaV1(ChannelCodeForm) },
    onSubmit: ({ value }) =>
      verify.submit(value.code).then((exit) => {
        if (!Exit.isSuccess(exit)) return
        if (!exit.value.verified) return setWrong(true)

        notify(channelActions.verify.receipt)
        close()
      })
  })

  const expired = failureTag(verify.result) === "Missing"

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <DialogHeader>
        <DialogTitle>Enter the code</DialogTitle>
        <DialogDescription className="wrap-anywhere">
          We sent it to {label}. It works for 10 minutes.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <div className="grid grid-cols-1 gap-3 text-sm">
          {note}
          <form.Field name="code">
            {(field) => {
              // The code is checked on submit only, so its error shows before the field is ever blurred.
              const error = wrong
                ? "That code didn’t match. Check the message and try again."
                : fieldError({ isTouched: true, errors: field.state.meta.errors })

              return (
                <Field className="min-w-0" invalid={!!error}>
                  <FieldLabel>Code</FieldLabel>
                  <OTPInput
                    groups={[4, 4]}
                    value={field.state.value}
                    aria-invalid={!!error}
                    disabled={verify.pending}
                    onValueChange={(code) => {
                      setWrong(false)
                      field.handleChange(code)
                    }}
                  />
                  {error && <FieldError role="alert">{error}</FieldError>}
                </Field>
              )
            }}
          </form.Field>
          {expired && !verify.pending
            ? (
              <Alert announce tone="danger">
                This code expired or was tried too often.{" "}
                {resend ? "Send a new code." : "Add the address again to get a new one."}
              </Alert>
            )
            : (
              <Failure
                result={verify.result}
                fallback="Couldn’t check the code. Check your connection and try again."
              />
            )}
          {resend}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={verify.pending} onClick={close}>Cancel</Button>
        <Button type="submit" loading={verify.pending} disabled={verify.pending}>Verify</Button>
      </DialogFooter>
    </form>
  )
}

function SendAgain({ registration, sent }: {
  registration: typeof DestinationRegistration.Type
  sent: (channel: Sent) => void
}) {
  const register = useWrite(registerChannel)

  return (
    <div className="grid justify-items-start gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        loading={register.pending}
        disabled={register.pending}
        onClick={() =>
          void register.submit(registration).then((exit) => {
            if (Exit.isSuccess(exit)) sent({ id: exit.value.id, registration, outcome: exit.value.verification })
          })}
      >
        Send a new code
      </Button>
      <Failure result={register.result} fallback="Couldn’t send a new code. Check your connection and try again." />
    </div>
  )
}

function EmailSteps({ close }: { close: () => void }) {
  const [current, setCurrent] = useState<Sent & { readonly attempt: number }>()

  const send = (channel: Sent) => setCurrent((previous) => ({ ...channel, attempt: (previous?.attempt ?? 0) + 1 }))

  if (!current) return <AddressStep sent={send} close={close} />

  const { id, registration, outcome, attempt } = current
  const note = undelivered(outcome)
    ? (
      <Alert announce tone="danger">
        Couldn’t send the code. Check the email service in Services, then send a new one.
      </Alert>
    )
    : outcome === "accepted"
    ? undefined
    : <Alert tone="warning">The email may be slow. If no code arrives in a minute, send a new one.</Alert>

  return (
    <CodeStep
      // A new code restarts the step, so an earlier wrong-code message never shows against it.
      key={attempt}
      id={id}
      label={registration.label}
      note={note}
      resend={<SendAgain registration={registration} sent={send} />}
      close={close}
    />
  )
}

/**
 * The dialog that adds an email address: the address first, then the code sent to it.
 * @internal
 */
export function AddEmailChannel({ close }: { close: () => void }) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[440px]">
        <EmailSteps close={close} />
      </DialogContent>
    </Dialog>
  )
}

/**
 * The code dialog for a channel that is waiting for verification. A new code needs the address, so it comes from
 * adding the address again.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function VerifyChannel({ channel, close }: { channel: Channel; close: () => void }) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[440px]">
        <CodeStep id={channel.id} label={channel.label} close={close} />
      </DialogContent>
    </Dialog>
  )
}
