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
import { Schema } from "effect"
import { lazy, Suspense, useState } from "react"

import { codesAtom, passkeyAtom, passwordAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { useSignInFirst } from "../hooks/useSignInFirst.ts"
import { ChangeForm } from "../model/changeForm.ts"
import { verificationFailed } from "../model/failureCopy.ts"
import { OwnerSignIn } from "./OwnerSignIn.tsx"
import { newPasswordInput, repeatInput, submitForm, TextField, usernameInput } from "./TextField.tsx"

// Only a signed-in owner replaces codes, so the dialog stays off the sign-in path.
const ReplaceRecoveryCodes = lazy(() =>
  import("./ReplaceRecoveryCodes.tsx").then((module) => ({ default: module.ReplaceRecoveryCodes }))
)

/**
 * The owner access panel's content. When a change needs a recent sign-in, "Confirm it's you" opens over it.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ManageAccessPanel({ onSignedIn, onChanged, onCodes }: {
  readonly onSignedIn: () => void
  readonly onChanged: (result: typeof Enrollment.Type, text: string) => void
  readonly onCodes: (codes: ReadonlyArray<string>) => void
}) {
  const { busy, run, passkeys } = useCeremonyContext()
  const signIn = useSignInFirst()
  const password = useAtomSet(passwordAtom, { mode: "promiseExit" })
  const passkey = useAtomSet(passkeyAtom, { mode: "promiseExit" })
  const replaceCodes = useAtomSet(codesAtom, { mode: "promiseExit" })
  const [changing, setChanging] = useState(false)
  const form = useForm({
    defaultValues: { username: "", password: "", repeat: "" },
    validators: { onChange: Schema.toStandardSchemaV1(ChangeForm) },
    onSubmit: ({ value }) =>
      run(
        () => password({ mode: "change", username: value.username.trim(), password: value.password }),
        "Couldn’t save the new sign-in details. Check them and try again.",
        (result) => {
          form.reset()
          setChanging(false)
          onChanged(result, "Sign-in updated. Other owner sessions ended.")
        },
        signIn.refused
      )
  })

  return (
    <>
      {signIn.needed && (
        <OwnerSignIn
          onSignedIn={() => {
            signIn.done()
            onSignedIn()
          }}
        />
      )}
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
                run(
                  () => passkey({ mode: "add" }),
                  verificationFailed,
                  (result) => onChanged(result, "Passkey added."),
                  signIn.refused
                )}
            >
              Add
            </Button>
          </SettingsRow>
        )}
        <SettingsRow icon={<KeyRound />} title="Recovery codes" hint="For when you’re locked out.">
          <Suspense fallback={<Button size="sm" variant="secondary" disabled>Replace</Button>}>
            <ReplaceRecoveryCodes
              onReplace={() =>
                run(() => replaceCodes(), verificationFailed, (result) => onCodes(result.codes), signIn.refused)}
            />
          </Suspense>
        </SettingsRow>
      </SettingsList>
    </>
  )
}
