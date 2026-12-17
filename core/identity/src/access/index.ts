/**
 * Dispatch of invitation and paired-client access commands.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import type { Call } from "../Contract.ts"
import { deviceAccess } from "./Devices.ts"
import { invitationAccess } from "./Invitations.ts"
import { devices, guests, invitations } from "./Schema.ts"
import { revokeWorkspaces } from "./Workspaces.ts"

/**
 * Checks app and resource access for an owner or paired client.
 *
 * @stability unstable
 * @category re-exports
 * @since 0.0.1
 */
export { authorize } from "./Devices.ts"

/**
 * Checks current guest and demo access.
 *
 * @stability unstable
 * @category re-exports
 * @since 0.0.1
 */
export { demoAllowed, guestActive } from "./Invitations.ts"

const deviceOps = new Set(["pair", "poll", "inspect", "approve", "devices", "rotate", "revoke"])

/**
 * Routes delegated access commands to device or invitation operations.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const access = (call: Call, op: string, input: unknown) =>
  deviceOps.has(op)
    ? deviceAccess(call, op, input)
    : invitationAccess(call, op, input)

/**
 * Revokes device credentials and invitations and disables guests during account recovery.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const suspendAccess = Effect.fnUntraced(function*(call: Call) {
  yield* revokeWorkspaces(call)
  yield* call.tx.update(devices).set({ revoked: true, tokenDigest: null, codeDigest: null, pollDigest: null })
  yield* call.tx.update(guests).set({ disabled: true })
  yield* call.tx.update(invitations).set({ revoked: true, digest: null })
})
