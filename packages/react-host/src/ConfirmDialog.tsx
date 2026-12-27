/**
 * The "Confirm it's you" dialog: the owner's password, or a passkey where this browser has one.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomSet } from "@effect/atom-react"
import type { ConfirmAtoms } from "@envoyos/client/ConfirmAtoms"
import { passkeysSupported } from "@envoyos/client/Passkeys"
import { installation } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Fingerprint } from "@envoyos/ui/icons"
import { PasswordInput } from "@envoyos/ui/password-input"
import { Cause, Exit, Option, Predicate } from "effect"
import { useState } from "react"

const messages: Readonly<Record<string, string>> = {
  RateLimited: "Too many attempts. Wait a minute, then try again.",
  Unavailable: "The workspace is busy right now. Try again in a moment.",
  CeremonyCancelled: "The passkey prompt closed. Try again or use your password.",
  PasskeyRequired: "This browser couldn’t use your passkey here. Use your password instead."
}

const explain = (cause: Cause.Cause<unknown>) => {
  const error = Option.getOrUndefined(Cause.findErrorOption(cause))
  if (Predicate.isTagged(error, "Invalid")) {
    return Predicate.hasProperty(error, "field") && error.field === "password"
      ? "That password isn’t right. Try again."
      : "That passkey isn’t one of yours. Try another or use your password."
  }
  const tag = Predicate.hasProperty(error, "_tag") ? String(error._tag) : ""

  return Object.hasOwn(messages, tag) ? messages[tag] : "Couldn’t check that. Check your connection and try again."
}

/**
 * Ask once. `onClose` reports whether the owner confirmed.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ConfirmDialog({ atoms, onClose }: {
  readonly atoms: ConfirmAtoms
  readonly onClose: (confirmed: boolean) => void
}) {
  const withPassword = useAtomSet(atoms.passwordAtom, { mode: "promiseExit" })
  const withPasskey = useAtomSet(atoms.passkeyAtom, { mode: "promiseExit" })
  const [passkeys] = useState(() => installation?.passkeys !== false && passkeysSupported())
  const [password, setPassword] = useState("")
  const [pending, setPending] = useState<"password" | "passkey">()
  const [error, setError] = useState<string>()

  const check = (method: "password" | "passkey", start: () => Promise<Exit.Exit<unknown, unknown>>) => {
    setPending(method)
    setError(undefined)

    void start().then((exit) => {
      setPending(undefined)

      if (Exit.isSuccess(exit)) return onClose(true)

      setError(explain(exit.cause))
    })
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose(false)
      }}
    >
      <DialogContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            // The dialog renders through React inside the page's own tree, so its submit must not reach a page form.
            event.stopPropagation()
            if (password && !pending) check("password", () => withPassword(password))
          }}
        >
          <DialogHeader>
            <DialogTitle>Confirm it’s you</DialogTitle>
            <DialogDescription>This change is sensitive. What you entered stays as it is.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="grid gap-3">
              <Field invalid={!!error}>
                <FieldLabel>Password</FieldLabel>
                <PasswordInput
                  id="confirm-password"
                  autoComplete="current-password"
                  value={password}
                  onValueChange={setPassword}
                />
                {error && <FieldError role="alert">{error}</FieldError>}
              </Field>
              {passkeys && (
                <Button
                  block
                  type="button"
                  variant="secondary"
                  loading={pending === "passkey"}
                  disabled={!!pending}
                  onClick={() => check("passkey", () => withPasskey())}
                >
                  <Fingerprint />Use a passkey
                </Button>
              )}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onClose(false)}>Cancel</Button>
            <Button type="submit" loading={pending === "password"} disabled={!password || !!pending}>Confirm</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
