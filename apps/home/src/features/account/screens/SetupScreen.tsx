/**
 * First owner setup: name the workspace, then create the owner's sign-in.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { FieldLegend, FieldSet } from "@envoyos/ui/field"
import { UserPlus } from "@envoyos/ui/icons"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { lazy, Suspense, useLayoutEffect, useMemo, useState } from "react"

import { passwordAtom } from "../atoms/identity.ts"
import { StatusLine } from "../components/StatusLine.tsx"
import { newPasswordInput, repeatInput, submitForm, TextField, usernameInput } from "../components/TextField.tsx"
import { defaultWorkspaceName, WorkspaceHeader } from "../components/WorkspaceHeader.tsx"
import { type AccountHost, useCeremony } from "../hooks/useCeremony.ts"
import { setupClosed, useSetupWindow } from "../hooks/useSetupWindow.ts"
import type { AccountMode } from "../model/accountMode.ts"
import { continuesAuthorization, resumeTarget } from "../model/resumeTarget.ts"
import { setupForm } from "../model/setupForm.ts"

// The codes appear only after a ceremony succeeds, so their screen loads then.
const RecoveryCodes = lazy(() =>
  import("../components/RecoveryCodes.tsx").then((module) => ({ default: module.RecoveryCodes }))
)

const proofFragment = /^#setup=[a-zA-Z0-9_-]{43}$/

// A setup link carries its one-use proof in the fragment. Take it once and drop it from the address bar.
function useSetupProof() {
  const [proof, setProof] = useState("")

  useLayoutEffect(() => {
    function take() {
      if (!proofFragment.test(location.hash)) return

      setProof(location.hash.slice(7))
      history.replaceState(history.state, "", location.pathname + location.search)
    }

    take()
    window.addEventListener("hashchange", take)

    return () => window.removeEventListener("hashchange", take)
  }, [])

  return proof
}

function failureFallback(protection: "browser" | "protected", proof: string) {
  if (proof) return "Couldn’t set up the workspace. Open the latest setup link and try again."

  return protection === "browser"
    ? "Couldn’t set up the workspace. Check your account details and try again."
    : "Couldn’t set up the workspace. Check your enrollment secret and try again."
}

/**
 * The setup screen for the `Setup` mode. A protected setup asks for the enrollment secret unless a setup link
 * brought its proof. Setup ends on the new recovery codes, then signs the owner in.
 *
 * @stability unstable
 * @category screens
 * @since 0.0.1
 */
export function SetupScreen({ mode, host }: {
  readonly mode: Extract<AccountMode, { readonly _tag: "Setup" }>
  readonly host: AccountHost
}) {
  const { status, setStatus, busy, run } = useCeremony()
  const expired = useSetupWindow(mode.remaining)
  const proof = useSetupProof()
  const [photo, setPhoto] = useState("")
  const [photoBusy, setPhotoBusy] = useState(false)
  const [codes, setCodes] = useState<ReadonlyArray<string>>()
  const setup = useAtomSet(passwordAtom, { mode: "promiseExit" })
  const needsSecret = mode.protection === "protected" && !proof
  const schema = useMemo(() => setupForm(needsSecret), [needsSecret])
  const form = useForm({
    defaultValues: {
      workspaceName: defaultWorkspaceName,
      displayName: "",
      secret: "",
      username: "",
      password: "",
      repeat: ""
    },
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      if (expired) return
      if (photoBusy) return setStatus({ text: "Wait for your logo to finish processing." })

      const secret = proof || (needsSecret ? value.secret.trim() : "")
      const displayName = value.displayName.trim()

      run(
        () =>
          setup({
            mode: "setup",
            username: value.username.trim(),
            password: value.password,
            workspaceName: value.workspaceName.trim(),
            ...(displayName && { displayName }),
            ...(photo && { avatar: photo }),
            ...(secret && { secret })
          }),
        failureFallback(mode.protection, proof),
        (result) => {
          form.reset()
          setStatus({ text: "" })
          host.renew(continuesAuthorization(location.search))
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
          <form.Field name="workspaceName">
            {(field) => (
              <WorkspaceHeader
                workspace={field}
                photo={photo}
                setPhoto={setPhoto}
                busy={photoBusy}
                setBusy={setPhotoBusy}
              />
            )}
          </form.Field>
          {needsSecret && (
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
          )}
          <FieldSet className="grid gap-3.5">
            <FieldLegend className="sr-only">Owner setup</FieldLegend>
            <form.Field name="displayName">
              {(field) => (
                <TextField
                  field={field}
                  label="Display name"
                  id="owner-name"
                  placeholder="Your name"
                  autoComplete="name"
                  maxLength={64}
                />
              )}
            </form.Field>
            <form.Field name="username">{(field) => <TextField field={field} {...usernameInput} />}</form.Field>
            <form.Field name="password">{(field) => <TextField field={field} {...newPasswordInput} />}</form.Field>
            <form.Field name="repeat">{(field) => <TextField field={field} {...repeatInput} />}</form.Field>
            <Button
              type="submit"
              variant="primary"
              className="min-h-9 rounded-lg"
              data-mode="bootstrap"
              disabled={busy || closed}
            >
              <UserPlus />Set up workspace
            </Button>
          </FieldSet>
        </form>
      </div>
      {codes && (
        <Suspense fallback={null}>
          <RecoveryCodes
            codes={codes}
            signInAgain={false}
            onContinue={() => {
              setCodes(undefined)

              const target = resumeTarget(location.search, true)
              if (target) host.leave(target)
            }}
          />
        </Suspense>
      )}
      <StatusLine status={closed ? setupClosed : status} />
    </AccessPanel>
  )
}
