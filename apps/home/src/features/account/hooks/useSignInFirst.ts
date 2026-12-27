/**
 * Whether an owner action was refused because no owner is signed in here.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Cause, Option, Predicate } from "effect"
import { useState } from "react"

import { useCeremonyContext } from "./useCeremony.ts"

/**
 * Pass `refused` as the failure callback of an owner action. When the server wants an owner session, `needed` turns
 * true and the status line says so, so the panel can show `OwnerSignIn` beside what the person typed. `done` hides
 * it again.
 *
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSignInFirst() {
  const { setStatus } = useCeremonyContext()
  const [needed, setNeeded] = useState(false)

  const refused = (cause: Cause.Cause<unknown>) => {
    const signedOut = Option.exists(
      Cause.findErrorOption(cause),
      (error) => Predicate.isTagged(error, "Unauthorized") || Predicate.isTagged(error, "Forbidden")
    )
    if (!signedOut) return

    setNeeded(true)
    setStatus({ text: "Sign in as the owner first, then try again.", error: true })
  }

  return { needed, refused, done: () => setNeeded(false) }
}
