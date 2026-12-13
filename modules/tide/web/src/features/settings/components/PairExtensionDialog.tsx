import { useAtomSet } from "@effect/atom-react/Hooks"
import { EXTENSION_SCOPES } from "@envoyos/tide-domain/Auth"
import type { Pairing } from "@envoyos/tide-domain/devices/Pairing"
import { Button } from "@envoyos/tide-ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/tide-ui/dialog"
import { ExtensionScopes, PairingCode } from "@envoyos/tide-ui/tide/devices/pairing"
import { useForm } from "@tanstack/react-form"
import * as DateTime from "effect/DateTime"
import * as Exit from "effect/Exit"
import * as Schema from "effect/Schema"
import { type FormEvent, type ReactNode, useCallback, useState } from "react"
import { apiOrigin } from "../../../lib/api/origins.ts"
import { appName } from "../../../lib/identity.ts"
import { pairingAtom } from "../atoms/settings.ts"
import { extensionDeviceName } from "../model/pairing.ts"
import { needsVerification, VerifyAccess } from "./DeviceAccess.tsx"
import { typedName } from "./RenameDialog.tsx"
import { shownError, TextField } from "./TextField.tsx"

const PairingForm = Schema.toStandardSchemaV1(Schema.Struct({ name: typedName(50) }))
const PROBLEM = "The code wasn't made. Try again in a moment."
const isSubmitting = (state: { readonly isSubmitting: boolean }) => state.isSubmitting

/**
 * Pairs the extension: a name (the browser's, to start with) and the extension's three scopes, then a one-time code to
 * type into its popup, with how long it still works and a new one once it runs out. Closing forgets the code.
 */
export function PairExtensionDialog({ open, onOpenChange }: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
}) {
  const makePairing = useAtomSet(pairingAtom, { mode: "promiseExit" })
  const [made, setMade] = useState<{ readonly name: string; readonly pairing: Pairing } | null>(null)
  const [problem, setProblem] = useState<ReactNode>(null)
  const [renewing, setRenewing] = useState(false)

  const pair = useCallback(async (name: string) => {
    setProblem(null)
    const exit = await makePairing({ payload: { name, scopes: EXTENSION_SCOPES } })
    if (Exit.isSuccess(exit)) setMade({ name, pairing: exit.value })
    else setProblem(needsVerification(exit.cause) ? <VerifyAccess /> : PROBLEM)
  }, [makePairing])

  const form = useForm({
    defaultValues: { name: typeof navigator === "undefined" ? "" : extensionDeviceName(navigator.userAgent) },
    validators: { onChange: PairingForm, onSubmit: PairingForm },
    onSubmit: ({ value }) => pair(value.name.trim())
  })
  const submit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void form.handleSubmit()
  }, [form])
  const renew = useCallback(async () => {
    if (made === null) return
    setRenewing(true)
    await pair(made.name)
    setRenewing(false)
  }, [made, pair])
  const close = useCallback(() => onOpenChange(false), [onOpenChange])
  // Once closed, the code is forgotten; it runs out on its own within 10 minutes.
  const settled = useCallback((isOpen: boolean) => {
    if (isOpen) return
    setMade(null)
    setProblem(null)
    form.reset()
  }, [form])

  return (
    <Dialog open={open} onOpenChange={onOpenChange} onOpenChangeComplete={settled}>
      <DialogContent className="settings-surface sm:w-[480px]">
        {made === null ?
          (
            <form noValidate onSubmit={submit}>
              <DialogHeader>
                <DialogTitle>Pair the extension</DialogTitle>
                <DialogDescription>
                  Get a one-time code, then enter it in the extension's popup to connect it to {appName}.
                </DialogDescription>
              </DialogHeader>
              <DialogBody className="flex flex-col gap-5">
                <form.Field name="name">
                  {(field) => (
                    <TextField
                      label="Name"
                      placeholder="Chrome on the laptop"
                      value={field.state.value}
                      error={shownError(field.state.meta, field.form.state.submissionAttempts > 0)}
                      onChange={field.handleChange}
                      onBlur={field.handleBlur}
                    />
                  )}
                </form.Field>
                <div className="grid gap-2">
                  <p aria-hidden="true" className="text-sm leading-5 font-medium text-fg-muted">It may</p>
                  <ExtensionScopes />
                </div>
                {problem === null ? null : <p role="alert" className="text-[14px] text-danger-fg">{problem}</p>}
              </DialogBody>
              <DialogFooter>
                <Button variant="secondary" onClick={close}>Cancel</Button>
                <form.Subscribe selector={isSubmitting}>
                  {(submitting) => <Button type="submit" loading={submitting}>Get a code</Button>}
                </form.Subscribe>
              </DialogFooter>
            </form>
          ) :
          (
            <>
              <DialogHeader>
                <DialogTitle>{`Pair ${made.name}`}</DialogTitle>
                <DialogDescription>It shows under Devices once the extension uses the code.</DialogDescription>
              </DialogHeader>
              <DialogBody className="flex flex-col gap-3">
                <PairingCode
                  code={made.pairing.code}
                  expiresAt={DateTime.toDateUtc(made.pairing.expiresAt)}
                  address={apiOrigin}
                  renewing={renewing}
                  onRenew={renew}
                />
                {problem === null ? null : <p role="alert" className="text-[14px] text-danger-fg">{problem}</p>}
              </DialogBody>
              <DialogFooter>
                <Button onClick={close}>Done</Button>
              </DialogFooter>
            </>
          )}
      </DialogContent>
    </Dialog>
  )
}
