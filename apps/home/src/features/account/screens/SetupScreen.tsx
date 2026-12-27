/**
 * First owner setup: name the workspace, then create the owner's sign-in.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { rememberReturn } from "@envoyos/client/ReturnPath"
import { setupPages } from "@envoyos/react-host/setup/SetupModel"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { FieldLegend, FieldSet } from "@envoyos/ui/field"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { lazy, Suspense, useLayoutEffect, useMemo, useState } from "react"

import { type RailStep, SetupFrame } from "../../setup/components/SetupFrame.tsx"
import { passwordAtom } from "../atoms/identity.ts"
import { newPasswordInput, repeatInput, submitForm, TextField, usernameInput } from "../components/TextField.tsx"
import { defaultWorkspaceName, WorkspaceHeader } from "../components/WorkspaceHeader.tsx"
import { type AccountHost, useCeremony } from "../hooks/useCeremony.ts"
import { setupClosed, useSetupWindow } from "../hooks/useSetupWindow.ts"
import type { AccountMode } from "../model/accountMode.ts"
import { continuesAuthorization, resumeTarget } from "../model/resumeTarget.ts"
import { setupForm } from "../model/setupForm.ts"

// The codes appear only after a ceremony succeeds, so their screen loads then.
const RecoveryCodeList = lazy(() =>
  import("../components/RecoveryCodes.tsx").then((module) => ({ default: module.RecoveryCodeList }))
)

// The other steps wait for the account.
const steps: ReadonlyArray<RailStep> = [
  { id: "you", name: "You", status: "open" },
  ...setupPages.map((page): RailStep => ({ id: page.id, name: page.name, status: "open" })),
  { id: "finish", name: "Finish", status: "open" }
]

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

  if (codes) {
    return (
      <Suspense fallback={null}>
        <SavedCodes
          codes={codes}
          onContinue={() => {
            const target = resumeTarget(location.search, true)
            if (!target) return
            // The rest of the setup lives on a page of its own, which sign-in then opens instead of the desktop.
            if (!continuesAuthorization(location.search)) rememberReturn("login", "/setup")

            host.leave(target)
          }}
        />
      </Suspense>
    )
  }

  return (
    <form id="setup-options" noValidate onSubmit={(event) => submitForm(event, () => form.handleSubmit())}>
      <SetupFrame
        steps={steps}
        current="you"
        title="Make it yours"
        help="This account owns the workspace and signs in to every app."
        footer={
          <div className="flex items-center gap-4">
            <p
              id="status"
              role="status"
              className={"min-w-0 flex-1 text-xs leading-4 " +
                (status.error || expired ? "font-medium text-danger-fg" : "text-fg-muted")}
            >
              {expired ? setupClosed.text : status.text}
            </p>
            <Button type="submit" size="lg" data-mode="bootstrap" loading={busy} disabled={expired}>
              Set up workspace
            </Button>
          </div>
        }
      >
        <FieldSet className="grid gap-5">
          <FieldLegend className="sr-only">Owner setup</FieldLegend>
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
          <div className="grid items-start gap-x-4 gap-y-5 sm:grid-cols-2">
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
          </div>
        </FieldSet>
      </SetupFrame>
    </form>
  )
}

function SavedCodes({ codes, onContinue }: {
  readonly codes: ReadonlyArray<string>
  readonly onContinue: () => void
}) {
  const [saved, setSaved] = useState(false)

  return (
    <SetupFrame
      steps={steps}
      current="codes"
      active="you"
      title="Save your recovery codes"
      help="Each one lets you back in once if you lose your password. Keep them somewhere safe."
      footer={
        <div className="flex justify-end">
          <Button type="button" size="lg" id="continue" disabled={!saved} onClick={onContinue}>Continue</Button>
        </div>
      }
    >
      <section id="backup" className="grid gap-3">
        <RecoveryCodeList codes={codes} saved={saved} onSaved={setSaved} />
      </section>
    </SetupFrame>
  )
}
