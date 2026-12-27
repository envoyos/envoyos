/**
 * The two ways to prove who you are: a passkey, or a username and password.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Enrollment } from "@envoyos/protocol/Identity"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Fingerprint } from "@envoyos/ui/icons"
import { Separator } from "@envoyos/ui/separator"
import { useState } from "react"

import { passkeyUsed } from "../../../lib/passkeyMarker.ts"
import { passkeyAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { passwordRefused, verificationFailed } from "../model/failureCopy.ts"
import { PasswordForm } from "./PasswordForm.tsx"

/**
 * A passkey button and a password form. The passkey leads in a browser that used one before; otherwise the password
 * leads. `expect: "owner"` makes the server refuse a guest before it signs anyone in. `id` names the passkey button
 * and `action` the form.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function VerifyIdentity({ id, action, verb, expect, passkeyFallback = verificationFailed, onVerified }: {
  readonly id: string
  readonly action: string
  readonly verb: "Sign in" | "Confirm"
  readonly expect?: "owner" | undefined
  readonly passkeyFallback?: string | undefined
  readonly onVerified: (result: typeof Enrollment.Type) => void
}) {
  const { busy, run, passkeys } = useCeremonyContext()
  const passkey = useAtomSet(passkeyAtom, { mode: "promiseExit" })
  // Read once, so the order never changes under the pointer.
  const [used] = useState(passkeyUsed)
  const passkeyFirst = passkeys && used

  const passkeyButton = passkeys && (
    <Button
      block
      variant={passkeyFirst ? "primary" : "secondary"}
      id={id}
      data-mode="login"
      disabled={busy}
      onClick={() => run(() => passkey({ mode: "login", ...(expect && { expect }) }), passkeyFallback, onVerified)}
    >
      <Fingerprint />
      {verb + " with passkey"}
    </Button>
  )

  return (
    <div className="mt-3 grid w-full gap-3">
      {passkeyFirst && passkeyButton}
      {passkeyFirst && <Separator label="or" />}
      <PasswordForm
        action={action}
        label={verb === "Sign in" ? verb : "Confirm with password"}
        primary={!passkeyFirst}
        expect={expect}
        fallback={passwordRefused}
        onSignedIn={onVerified}
      />
      {!passkeyFirst && passkeyButton && <Separator label="or" />}
      {!passkeyFirst && passkeyButton}
    </div>
  )
}
