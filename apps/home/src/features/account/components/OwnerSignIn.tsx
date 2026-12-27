/**
 * Owner sign-in inside a panel, for an action the server refused because no owner is signed in here.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Enrollment } from "@envoyos/protocol/Identity"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Fingerprint } from "@envoyos/ui/icons"

import { passkeyAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { passwordRefused, verificationFailed } from "../model/failureCopy.ts"
import { PasswordForm } from "./PasswordForm.tsx"

/**
 * A password form and, where passkeys work, a passkey button. The page stays open after the sign-in.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OwnerSignIn({ onSignedIn }: { readonly onSignedIn: (result: typeof Enrollment.Type) => void }) {
  const { busy, run, passkeys } = useCeremonyContext()
  const passkey = useAtomSet(passkeyAtom, { mode: "promiseExit" })

  return (
    <section className="access-group" aria-labelledby="owner-sign-in-heading">
      <h3 id="owner-sign-in-heading">Sign in as the owner</h3>
      <PasswordForm
        action="owner-sign-in"
        label="Sign in with password"
        expect="owner"
        fallback={passwordRefused}
        onSignedIn={onSignedIn}
      />
      {passkeys && (
        <Button
          variant="secondary"
          id="owner-sign-in"
          disabled={busy}
          onClick={() => run(() => passkey({ mode: "login", expect: "owner" }), verificationFailed, onSignedIn)}
        >
          <Fingerprint />Sign in with passkey
        </Button>
      )}
    </section>
  )
}
