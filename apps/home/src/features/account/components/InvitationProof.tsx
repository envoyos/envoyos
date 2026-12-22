/**
 * The emailed code that proves a mailed invitation reached its address.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Mail } from "@envoyos/ui/icons"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

import { verifyInviteAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { verificationFailed } from "../model/failureCopy.ts"
import { InvitationProofForm } from "../model/invitationForm.ts"
import { TextField } from "./TextField.tsx"

/**
 * Request a code for `link`, then check it. `onVerified` receives the invitation the code unlocks.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InvitationProof({ link, onVerified }: {
  readonly link: string
  readonly onVerified: (invitation: string) => void
}) {
  const { busy, run, setStatus } = useCeremonyContext()
  const verify = useAtomSet(verifyInviteAtom, { mode: "promiseExit" })
  const form = useForm({
    defaultValues: { code: "" },
    validators: { onChange: Schema.toStandardSchemaV1(InvitationProofForm) },
    onSubmit: ({ value }) =>
      run(() => verify({ link, code: value.code.trim() }), verificationFailed, (result) => {
        if (!("invitation" in result)) return

        form.reset()
        onVerified(result.invitation)
      })
  })

  return (
    <section id="invitation-proof">
      <Mail />
      <h1>Verify invitation</h1>
      <p>Request a code at the email address on your invitation.</p>
      <Button
        variant="secondary"
        id="send-proof"
        disabled={busy}
        onClick={() =>
          run(() => verify({ link }), verificationFailed, (result) => {
            form.reset()
            setStatus({
              text: "delivery" in result && result.delivery === "accepted"
                ? "Check your email for a new code. Earlier codes have expired."
                : "Could not confirm delivery. Wait a minute before requesting another code."
            })
          })}
      >
        Email me a code
      </Button>
      <form
        noValidate
        className="grid gap-2.5"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.Field name="code">
          {(field) => (
            <TextField
              field={field}
              label="Eight-digit code"
              id="proof"
              placeholder="00000000"
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={8}
            />
          )}
        </form.Field>
        <Button type="submit" variant="primary" id="check-proof" disabled={busy}>Verify code</Button>
      </form>
    </section>
  )
}
