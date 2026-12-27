/**
 * Owner access: change the password, add a passkey or replace the recovery codes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Enrollment } from "@envoyos/protocol/Identity"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { KeyRound, PlusIcon } from "@envoyos/ui/icons"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { lazy, Suspense } from "react"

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
  const change = useForm({
    defaultValues: { username: "", password: "", repeat: "" },
    validators: { onChange: Schema.toStandardSchemaV1(ChangeForm) },
    onSubmit: ({ value }) =>
      run(
        () => password({ mode: "change", username: value.username.trim(), password: value.password }),
        "Couldn’t save the new sign-in details. Check them and try again.",
        (result) => {
          change.reset()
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
              run(
                () => passkey({ mode: "add" }),
                verificationFailed,
                (result) => onChanged(result, "Passkey added."),
                signIn.refused
              )}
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
            onReplace={() =>
              run(() => replaceCodes(), verificationFailed, (result) => onCodes(result.codes), signIn.refused)}
          />
        </Suspense>
      </section>
    </>
  )
}
