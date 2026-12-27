/**
 * Keeps the owner signed in to Home for as long as they use it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomMount } from "@envoyos/react/Runtime"

import { renewAtom } from "../atoms/identity.ts"

/**
 * Renews the Home cookie once when it mounts. It shows nothing, and a failed renewal waits for the next visit.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RenewSession() {
  useAtomMount(renewAtom)

  return null
}
