/**
 * Accepting a guest invitation, with a new passkey or an existing guest account.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useForm } from "@tanstack/react-form"
import { Option, Schema } from "effect"

import { claimAtom, passkeyAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { verificationFailed } from "../model/failureCopy.ts"
import { InvitationCode, JoinForm } from "../model/invitationForm.ts"
import { TextField } from "./TextField.tsx"

/**
 * The invitation panel's content. `invitation` fills the code from an invitation link. `onJoined` receives the
 * guest's ID, which the owner confirms before admitting them.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function JoinPanel({ invitation, onJoined }: {
  readonly invitation: string
  readonly onJoined: (guest: string) => void
}) {
  const { busy, run, passkeys, setStatus } = useCeremonyContext()
  const passkey = useAtomSet(passkeyAtom, { mode: "promiseExit" })
  const claim = useAtomSet(claimAtom, { mode: "promiseExit" })
  const form = useForm({
    defaultValues: { invitation },
    validators: { onChange: Schema.toStandardSchemaV1(JoinForm) },
    onSubmit: ({ value }) => {
      if (!passkeys) return setStatus({ text: "Open this invitation in a browser that supports passkeys." })

      run(() => passkey({ mode: "guest", secret: value.invitation.trim() }), verificationFailed, (result) => {
        form.reset()
        onJoined(result.id)
      })
    }
  })

  function claimWithGuest() {
    form.validate("change")
    form.setFieldMeta("invitation", (meta) => ({ ...meta, isTouched: true }))

    const code = Schema.decodeUnknownOption(InvitationCode)(form.getFieldValue("invitation"))
    if (Option.isNone(code)) return

    run(
      () => claim({ invitation: code.value.trim() }),
      "Could not claim this invitation. Check the invitation and your guest sign-in.",
      (guest) => {
        form.reset()
        onJoined(guest.id)
      }
    )
  }

  return (
    <form
      noValidate
      className="grid w-full gap-2.5 text-left"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="invitation">
        {(field) => (
          <TextField
            field={field}
            label="Invitation code"
            id="secret"
            placeholder="Paste your invitation code"
            type="password"
            autoComplete="off"
            maxLength={512}
            spellCheck={false}
          />
        )}
      </form.Field>
      <Button type="submit" variant="primary" data-mode="guest" disabled={busy}>Accept invitation</Button>
      <Button type="button" variant="secondary" id="claim" disabled={busy} onClick={claimWithGuest}>
        Use an existing guest account
      </Button>
    </form>
  )
}
