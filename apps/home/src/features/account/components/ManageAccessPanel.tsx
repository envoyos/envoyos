/**
 * Owner access: verify again, then change the password, add a passkey or replace the recovery codes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Enrollment } from "@envoyos/protocol/Identity"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Fingerprint, KeyRound, PlusIcon } from "@envoyos/ui/icons"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { lazy, Suspense } from "react"

import { codesAtom, passkeyAtom, passwordAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { ChangeForm } from "../model/changeForm.ts"
import { passwordRefused, verificationFailed } from "../model/failureCopy.ts"
import { PasswordForm } from "./PasswordForm.tsx"
import { newPasswordInput, repeatInput, submitForm, TextField, usernameInput } from "./TextField.tsx"

// Only a signed-in owner replaces codes, so the dialog stays off the sign-in path.
const ReplaceRecoveryCodes = lazy(() =>
  import("./ReplaceRecoveryCodes.tsx").then((module) => ({ default: module.ReplaceRecoveryCodes }))
)

/**
 * The owner access panel's content. A change needs a recent verification, which the server checks.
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
  const { busy, run, passkeys } = useCeremonyContext()
  const password = useAtomSet(passwordAtom, { mode: "promiseExit" })
  const passkey = useAtomSet(passkeyAtom, { mode: "promiseExit" })
  const replaceCodes = useAtomSet(codesAtom, { mode: "promiseExit" })
  const change = useForm({
    defaultValues: { username: "", password: "", repeat: "" },
    validators: { onChange: Schema.toStandardSchemaV1(ChangeForm) },
    onSubmit: ({ value }) =>
      run(
        () => password({ mode: "change", username: value.username.trim(), password: value.password }),
        "Verify your identity again before saving new sign-in details.",
        (result) => {
          change.reset()
          onChanged(result, "Sign-in updated. Other owner sessions ended.")
        }
      )
  })

  return (
    <>
      <section className="access-group" aria-labelledby="verify-heading">
        <h3 id="verify-heading">Confirm it’s you</h3>
        <p>Verify your identity before changing your sign-in details.</p>
        <PasswordForm
          action="verify-owner"
          label="Verify with password"
          expect="owner"
          primary
          fallback={passwordRefused}
          onSignedIn={onVerified}
        />
        {passkeys && (
          <Button
            variant="secondary"
            id="verify-owner"
            data-mode="login"
            disabled={busy}
            onClick={() => run(() => passkey({ mode: "login", expect: "owner" }), verificationFailed, onVerified)}
          >
            <Fingerprint />Verify with passkey
          </Button>
        )}
      </section>
      <section className="access-group" aria-labelledby="sign-in-heading">
        <h3 id="sign-in-heading">Sign-in details</h3>
        <form
          noValidate
          className="grid gap-2.5 text-left"
          data-password="change"
          onSubmit={(event) => submitForm(event, () => change.handleSubmit())}
        >
          <p>Save a new username and password to sign out other owner sessions.</p>
          <change.Field name="username">{(field) => <TextField field={field} {...usernameInput} />}</change.Field>
          <change.Field name="password">{(field) => <TextField field={field} {...newPasswordInput} />}</change.Field>
          <change.Field name="repeat">{(field) => <TextField field={field} {...repeatInput} />}</change.Field>
          <Button type="submit" variant="primary" disabled={busy}>Save new sign-in</Button>
        </form>
        {passkeys && (
          <Button
            variant="secondary"
            data-mode="add"
            disabled={busy}
            onClick={() =>
              run(() => passkey({ mode: "add" }), verificationFailed, (result) => onChanged(result, "Signed in."))}
          >
            <PlusIcon />Add passkey
          </Button>
        )}
      </section>
      <section className="access-group" aria-labelledby="recovery-heading">
        <h3 id="recovery-heading">Recovery codes</h3>
        <Suspense
          fallback={
            <Button variant="secondary" disabled>
              <KeyRound />Replace recovery codes
            </Button>
          }
        >
          <ReplaceRecoveryCodes
            onReplace={() => run(() => replaceCodes(), verificationFailed, (result) => onCodes(result.codes))}
          />
        </Suspense>
      </section>
    </>
  )
}
