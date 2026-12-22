/**
 * Dispatch of invitation and paired-client access commands.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { Effect } from "effect"

import { deviceAccess } from "./Devices.ts"
import { invitationAccess } from "./Invitations.ts"
import { devices, guests, invitations } from "./Schema.ts"
import { revokeWorkspaces } from "./Workspaces.ts"

/**
 * Checks current guest and registered-app access.
 *
 * @stability unstable
 * @category re-exports
 * @since 0.0.1
 */
export { demoAllowed, guestActive } from "./Invitations.ts"

const deviceOperations: ReadonlySet<string> = new Set([
  "pair",
  "poll",
  "inspect",
  "approve",
  "devices",
  "rotate",
  "revoke"
])

/**
 * Routes delegated access commands to device or invitation operations.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const access = Effect.fnUntraced(function*(operation: string, input: unknown) {
  return deviceOperations.has(operation)
    ? yield* deviceAccess(operation, input)
    : yield* invitationAccess(operation, input)
})

/**
 * Revokes device credentials and invitations and disables guests during account recovery.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const suspendAccess = Effect.fnUntraced(function*() {
  const tx = yield* CurrentTransaction

  yield* revokeWorkspaces()
  yield* tx.update(devices).set({ revoked: true, tokenDigest: null, codeDigest: null, pollDigest: null })
  yield* tx.update(guests).set({ disabled: true })
  yield* tx.update(invitations).set({ revoked: true, digest: null })
})
