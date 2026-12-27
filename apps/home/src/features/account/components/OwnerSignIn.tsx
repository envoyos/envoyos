/**
 * Owner sign-in inside a panel, for an action the server refused because no owner is signed in here.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Enrollment } from "@envoyos/protocol/Identity"

import { VerifyIdentity } from "./VerifyIdentity.tsx"

/**
 * The page stays open after the sign-in, so what the person typed is still there.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OwnerSignIn({ onSignedIn }: { readonly onSignedIn: (result: typeof Enrollment.Type) => void }) {
  return (
    <section aria-labelledby="owner-sign-in-heading">
      <h3 id="owner-sign-in-heading" className="text-[13px] font-medium text-ink">Sign in as the owner</h3>
      <VerifyIdentity id="owner-sign-in" action="owner-sign-in" expect="owner" onVerified={onSignedIn} />
    </section>
  )
}
