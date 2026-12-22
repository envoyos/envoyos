/**
 * Recovery with a recovery code: a new password, or a new passkey.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Enrollment } from "@envoyos/protocol/Identity"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { KeyRound } from "@envoyos/ui/icons"
import { useForm } from "@tanstack/react-form"
import { Option, Schema } from "effect"

import { passkeyAtom, passwordAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { RecoveryCode } from "../model/credentials.ts"
import { verificationFailed } from "../model/failureCopy.ts"
import { RecoverForm } from "../model/recoverForm.ts"
import { newPasswordInput, repeatInput, TextField, usernameInput } from "./TextField.tsx"

/**
 * The recover panel's content. Recovery removes the old password and passkeys and signs out other devices.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecoverPanel({ onRecovered }: { readonly onRecovered: (result: typeof Enrollment.Type) => void }) {
  const { busy, run, passkeys } = useCeremonyContext()
  const password = useAtomSet(passwordAtom, { mode: "promiseExit" })
  const passkey = useAtomSet(passkeyAtom, { mode: "promiseExit" })
  const form = useForm({
    defaultValues: { code: "", username: "", password: "", repeat: "" },
    validators: { onChange: Schema.toStandardSchemaV1(RecoverForm) },
    onSubmit: ({ value }) =>
      run(
        () =>
          password({
            mode: "recover",
            secret: value.code.trim(),
            username: value.username.trim(),
            password: value.password
          }),
        "Check your recovery code and try again.",
        (result) => {
          form.reset()
          onRecovered(result)
        }
      )
  })

  // A new passkey needs only the code, so this checks that field alone and leaves the password fields untouched.
  function recoverWithPasskey() {
    form.validate("change")
    form.setFieldMeta("code", (meta) => ({ ...meta, isTouched: true }))

    const code = Schema.decodeUnknownOption(RecoveryCode)(form.getFieldValue("code"))
    if (Option.isNone(code)) return

    run(() => passkey({ mode: "recover", secret: code.value.trim() }), verificationFailed, (result) => {
      form.reset()
      onRecovered(result)
    })
  }

  return (
    <form
      noValidate
      className="grid w-full gap-3.5 text-left"
      data-password="recover"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <p>Recovery removes your old password and passkeys and signs out other devices.</p>
      <form.Field name="code">
        {(field) => (
          <TextField
            field={field}
            label="Recovery code"
            id="recovery-code"
            placeholder="Paste a recovery code"
            type="password"
            autoComplete="off"
            maxLength={512}
            spellCheck={false}
          />
        )}
      </form.Field>
      <form.Field name="username">{(field) => <TextField field={field} {...usernameInput} />}</form.Field>
      <form.Field name="password">{(field) => <TextField field={field} {...newPasswordInput} />}</form.Field>
      <form.Field name="repeat">{(field) => <TextField field={field} {...repeatInput} />}</form.Field>
      <Button type="submit" variant="primary" disabled={busy}>Reset with recovery code</Button>
      {passkeys && (
        <Button type="button" variant="secondary" data-mode="recover" disabled={busy} onClick={recoverWithPasskey}>
          <KeyRound />Recover with a new passkey
        </Button>
      )}
    </form>
  )
}
