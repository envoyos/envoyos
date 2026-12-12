import { Effect } from "effect"

import type { Call } from "../Contract.ts"
import { deviceAccess } from "./Devices.ts"
import { invitationAccess } from "./Invitations.ts"
import { devices, guests, invitations } from "./Schema.ts"

export { authorize } from "./Devices.ts"
export { demoAllowed, guestActive } from "./Invitations.ts"

const deviceOps = new Set(["pair", "poll", "inspect", "approve", "devices", "rotate", "revoke"])

/** @stability unstable */
export const access = (call: Call, op: string, input: unknown) =>
  deviceOps.has(op)
    ? deviceAccess(call, op, input)
    : invitationAccess(call, op, input)

/** @stability unstable */
export const suspendAccess = Effect.fnUntraced(function*(call: Call) {
  yield* call.tx.update(devices).set({ revoked: true, tokenDigest: null, codeDigest: null, pollDigest: null })
  yield* call.tx.update(guests).set({ disabled: true })
  yield* call.tx.update(invitations).set({ revoked: true, digest: null })
})
