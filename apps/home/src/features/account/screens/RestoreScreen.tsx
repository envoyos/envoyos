/**
 * Restore on the recovery server: prove the enrollment secret and set the restored owner's new sign-in.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { KeyRound } from "@envoyos/ui/icons"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { lazy, Suspense, useState } from "react"

import { passwordAtom } from "../atoms/identity.ts"
import { StatusLine } from "../components/StatusLine.tsx"
import { newPasswordInput, repeatInput, submitForm, TextField, usernameInput } from "../components/TextField.tsx"
import { type AccountHost, useCeremony } from "../hooks/useCeremony.ts"
import { setupClosed, useSetupWindow } from "../hooks/useSetupWindow.ts"
import type { AccountMode } from "../model/accountMode.ts"
import { RestoreForm } from "../model/restoreForm.ts"

// The codes appear only after a ceremony succeeds, so their screen loads then.
const RecoveryCodes = lazy(() =>
  import("../components/RecoveryCodes.tsx").then((module) => ({ default: module.RecoveryCodes }))
)

/**
 * The restore screen for the `Restore` mode. The recovery server signs no one in, so it ends on the new recovery
 * codes and a link to sign in again.
 *
 * @stability unstable
 * @category screens
 * @since 0.0.1
 */
export function RestoreScreen({ mode, host }: {
  readonly mode: Extract<AccountMode, { readonly _tag: "Restore" }>
  readonly host: AccountHost
}) {
  const { status, setStatus, busy, run } = useCeremony()
  const expired = useSetupWindow(mode.remaining)
  const [codes, setCodes] = useState<ReadonlyArray<string>>()
  const restore = useAtomSet(passwordAtom, { mode: "promiseExit" })
  const form = useForm({
    defaultValues: { secret: "", username: "", password: "", repeat: "" },
    validators: { onChange: Schema.toStandardSchemaV1(RestoreForm) },
    onSubmit: ({ value }) => {
      if (expired) return

      run(
        () =>
          restore({
            mode: "restore",
            secret: value.secret.trim(),
            username: value.username.trim(),
            password: value.password
          }),
        "Couldn’t recover the workspace. Check your enrollment secret and try again.",
        (result) => {
          form.reset()
          setStatus({ text: "" })
          host.renew(true)
          setCodes(result.codes ?? [])
        }
      )
    }
  })

  const closed = expired && !codes

  return (
    <AccessPanel showHeader={false}>
      <div id="passkeys" className="panel-surface" hidden={!!codes}>
        <form
          id="setup-options"
          noValidate
          className="grid gap-3.5"
          onSubmit={(event) => submitForm(event, () => form.handleSubmit())}
        >
          <div className="grid justify-items-center gap-2.5 pb-3">
            <div className="account-emblem" aria-hidden="true">
              <IdentityMark app="auth" size={56} />
            </div>
            <h1>Recover workspace</h1>
          </div>
          <form.Field name="secret">
            {(field) => (
              <TextField
                field={field}
                label="Enrollment secret"
                id="secret"
                placeholder="Paste your enrollment secret"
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
          <Button type="submit" variant="primary" data-mode="bootstrap" disabled={busy || closed}>
            <KeyRound />Recover workspace
          </Button>
        </form>
      </div>
      {codes && (
        <Suspense fallback={null}>
          <RecoveryCodes codes={codes} signInAgain onContinue={() => setCodes(undefined)} />
        </Suspense>
      )}
      <StatusLine status={closed ? setupClosed : status} />
    </AccessPanel>
  )
}
