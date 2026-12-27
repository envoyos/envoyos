/**
 * Owner access: change the password, add a passkey or replace the recovery codes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Enrollment } from "@envoyos/protocol/Identity"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Fingerprint, KeyRound, LockIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useForm } from "@tanstack/react-form"
import { type Exit, Schema } from "effect"
import { lazy, Suspense, useState } from "react"

import { codesAtom, passkeyAtom, passwordAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { ChangeForm } from "../model/changeForm.ts"
import { needsVerification, verificationFailed } from "../model/failureCopy.ts"
import { newPasswordInput, repeatInput, submitForm, TextField, usernameInput } from "./TextField.tsx"
import { VerifyIdentity } from "./VerifyIdentity.tsx"

// Only a signed-in owner replaces codes, so the dialog stays off the sign-in path.
const ReplaceRecoveryCodes = lazy(() =>
  import("./ReplaceRecoveryCodes.tsx").then((module) => ({ default: module.ReplaceRecoveryCodes }))
)

/**
 * The owner access panel's content. The server wants a recent verification for every change. When it refuses one, the
 * panel asks the owner to confirm who they are and then runs that change again.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ManageAccessPanel({ onVerified, onChanged, onCodes }: {
  readonly onVerified: (result: typeof Enrollment.Type) => void
  readonly onChanged: (result: typeof Enrollment.Type, text: string) => void
  readonly onCodes: (codes: ReadonlyArray<string>) => void
}) {
  const { busy, run, passkeys, setStatus } = useCeremonyContext()
  const password = useAtomSet(passwordAtom, { mode: "promiseExit" })
  const passkey = useAtomSet(passkeyAtom, { mode: "promiseExit" })
  const replaceCodes = useAtomSet(codesAtom, { mode: "promiseExit" })
  const [changing, setChanging] = useState(false)
  // The change the server refused, kept to run again once the owner confirms who they are.
  const [refused, setRefused] = useState<{ readonly again: () => void }>()
  const form = useForm({
    defaultValues: { username: "", password: "", repeat: "" },
    validators: { onChange: Schema.toStandardSchemaV1(ChangeForm) },
    onSubmit: ({ value }) =>
      change(
        () => password({ mode: "change", username: value.username.trim(), password: value.password }),
        "Couldn’t save your new sign-in. Check the username and password and try again.",
        (result) => {
          form.reset()
          setChanging(false)
          onChanged(result, "Sign-in updated. Other owner sessions ended.")
        }
      )
  })

  function change<A, E>(
    start: () => Promise<Exit.Exit<A, E>>,
    fallback: string,
    onSuccess: (value: A) => void
  ) {
    run(start, fallback, onSuccess, (cause) => {
      if (!needsVerification(cause)) return

      setStatus({ text: "" })
      setRefused({ again: () => change(start, fallback, onSuccess) })
    })
  }

  if (refused) {
    return (
      <section aria-labelledby="verify-heading">
        <h3 id="verify-heading" className="text-[13px] font-medium text-ink">Confirm it’s you</h3>
        <VerifyIdentity
          id="verify-owner"
          action="verify-owner"
          verb="Confirm"
          expect="owner"
          onVerified={(result) => {
            setRefused(undefined)
            onVerified(result)
            refused.again()
          }}
        />
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setRefused(undefined)
            setStatus({ text: "" })
          }}
        >
          Cancel
        </Button>
      </section>
    )
  }

  return (
    <SettingsList className="text-left">
      <SettingsRow icon={<LockIcon />} title="Password" hint="Username and password.">
        <Button
          size="sm"
          variant="secondary"
          aria-expanded={changing}
          onClick={() => setChanging(!changing)}
        >
          {changing ? "Cancel" : "Change"}
        </Button>
      </SettingsRow>
      {changing && (
        <form
          noValidate
          className="grid gap-3 p-4 text-left"
          data-password="change"
          onSubmit={(event) => submitForm(event, () => form.handleSubmit())}
        >
          <form.Field name="username">{(field) => <TextField field={field} {...usernameInput} />}</form.Field>
          <form.Field name="password">{(field) => <TextField field={field} {...newPasswordInput} />}</form.Field>
          <form.Field name="repeat">{(field) => <TextField field={field} {...repeatInput} />}</form.Field>
          <p className="text-xs">Saving signs you out everywhere else.</p>
          <Button type="submit" variant="primary" disabled={busy}>Save new sign-in</Button>
        </form>
      )}
      {passkeys && (
        <SettingsRow icon={<Fingerprint />} title="Passkey" hint="Fingerprint, face or PIN.">
          <Button
            size="sm"
            variant="secondary"
            data-mode="add"
            aria-label="Add passkey"
            disabled={busy}
            onClick={() =>
              change(
                () => passkey({ mode: "add" }),
                verificationFailed,
                (result) => onChanged(result, "Passkey added.")
              )}
          >
            Add
          </Button>
        </SettingsRow>
      )}
      <SettingsRow icon={<KeyRound />} title="Recovery codes" hint="For when you’re locked out.">
        <Suspense fallback={<Button size="sm" variant="secondary" disabled>Replace</Button>}>
          <ReplaceRecoveryCodes
            onReplace={() => change(() => replaceCodes(), verificationFailed, (result) => onCodes(result.codes))}
          />
        </Suspense>
      </SettingsRow>
    </SettingsList>
  )
}
