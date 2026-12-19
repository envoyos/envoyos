/**
 * Pairing, rotation and scope enforcement for delegated clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { DeviceTarget, Pair, PairingCode, Poll } from "@envoyos/protocol/IdentityDevices"
import { and, desc, eq, gt, isNotNull, isNull, lt } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomBytes, randomUUID } from "node:crypto"

import { audit, type Call, denied } from "../Contract.ts"
import { devices } from "./Schema.ts"

const details = {
  id: devices.id,
  app: devices.app,
  label: devices.label,
  kind: devices.kind,
  actions: devices.actions,
  resource: devices.resource,
  pairUntil: devices.pairUntil
}

/**
 * Starts pairing a client and returns the code the owner approves and the secret the client polls with. A guest
 * cannot pair. Fails with `Unauthorized`.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const pair = Effect.fnUntraced(function*(call: Call, input: unknown) {
  if (
    call.actor?.kind === "guest" || !Schema.is(Pair)(input) ||
    (input.kind !== "terminal" && !call.apps.includes(input.app))
  ) return yield* denied

  const id = randomUUID()
  const code = randomBytes(8).toString("hex").toUpperCase().replace(/(.{4})(?=.)/g, "$1-")
  const poll = opaqueToken()
  const pairUntil = call.now + 600_000

  yield* call.tx.delete(devices).where(and(isNull(devices.owner), lt(devices.pairUntil, call.now)))
  yield* call.tx.insert(devices).values({
    id,
    label: input.label,
    kind: input.kind,
    app: input.app,
    actions: [...new Set(input.actions)],
    resource: input.resource ?? null,
    pairUntil,
    codeDigest: sha256Base64Url(code),
    pollDigest: sha256Base64Url(poll),
    nextPoll: call.now
  })

  return { id, code, poll, pairUntil }
})

/**
 * Returns `pending` until the owner approves, then issues the client's 30-day token once. Polls faster than every
 * 5 seconds, or more than 120 times, fail with `Unauthorized`.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const poll = Effect.fnUntraced(function*(call: Call, input: unknown) {
  if (!Schema.is(Poll)(input)) return yield* denied

  const [request] = yield* call.tx.select().from(devices).where(and(
    eq(devices.pollDigest, sha256Base64Url(input.poll)),
    eq(devices.revoked, false),
    gt(devices.pairUntil, call.now),
    lt(devices.polls, 120)
  )).for("update")

  if (!request || (request.kind !== "terminal" && !call.apps.includes(request.app))) return yield* denied

  const match = eq(devices.id, request.id)
  if (!request.owner) {
    if (request.nextPoll > call.now) return yield* denied

    yield* call.tx.update(devices).set({ polls: request.polls + 1, nextPoll: call.now + 5_000 }).where(match)
    return { status: "pending" as const, id: request.id }
  }

  const token = opaqueToken()
  const expires = call.now + 30 * 86_400_000

  yield* call.tx.update(devices).set({ pollDigest: null, tokenDigest: sha256Base64Url(token), expires }).where(match)
  yield* audit(call, "device.issue", request.id)

  return { status: "approved" as const, id: request.id, token, expires }
})

/**
 * Lists the owner's paired clients, newest pairing first. Fails with `Unauthorized` for any other caller.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const listDevices = Effect.fnUntraced(function*(call: Call) {
  if (call.actor?.kind !== "owner") return yield* denied

  return {
    devices: yield* call.tx.select({
      ...details,
      expires: devices.expires,
      lastUse: devices.lastUse,
      revoked: devices.revoked
    }).from(devices).where(eq(devices.owner, call.actor.id)).orderBy(desc(devices.pairUntil))
  }
})

/**
 * Shows a pending pairing to the fresh owner and, with `approve`, binds it to them so the client's next poll
 * receives a token. Fails with `Unauthorized` for an unknown, expired or foreign code.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const reviewPairing = Effect.fnUntraced(function*(call: Call, input: unknown, approve: boolean) {
  if (call.actor?.kind !== "owner" || !call.actor.fresh || !Schema.is(PairingCode)(input)) return yield* denied

  const [request] = yield* call.tx.select(details).from(devices).where(and(
    eq(devices.codeDigest, sha256Base64Url(input.code)),
    isNull(devices.owner),
    eq(devices.revoked, false),
    gt(devices.pairUntil, call.now),
    lt(devices.polls, 120)
  )).for("update")
  if (!request || (request.kind !== "terminal" && !call.apps.includes(request.app))) return yield* denied

  if (approve) {
    yield* call.tx.update(devices).set({ owner: call.actor.id, codeDigest: null }).where(eq(devices.id, request.id))
    yield* audit(call, "device.approve", request.id)
  }

  return request
})

/**
 * Replaces an active client's token and returns it once. Fails with `Unauthorized` for an unknown, revoked or
 * expired client.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const rotateDevice = Effect.fnUntraced(function*(call: Call, input: unknown) {
  if (call.actor?.kind !== "owner" || !call.actor.fresh || !Schema.is(DeviceTarget)(input)) return yield* denied

  const token = opaqueToken()
  const [row] = yield* call.tx.update(devices).set({ tokenDigest: sha256Base64Url(token) })
    .where(and(
      eq(devices.owner, call.actor.id),
      eq(devices.id, input.id),
      eq(devices.revoked, false),
      isNotNull(devices.tokenDigest),
      gt(devices.expires, call.now)
    ))
    .returning({ id: devices.id, expires: devices.expires })
  if (!row) return yield* denied

  yield* audit(call, "device.rotate", input.id)
  return { ...row, token }
})

/**
 * Revokes a client. Revoking a client twice succeeds. Fails with `Unauthorized` for a client the owner never paired.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const revokeDevice = Effect.fnUntraced(function*(call: Call, input: unknown) {
  if (call.actor?.kind !== "owner" || !call.actor.fresh || !Schema.is(DeviceTarget)(input)) return yield* denied

  const owned = and(eq(devices.owner, call.actor.id), eq(devices.id, input.id))
  const [row] = yield* call.tx.update(devices).set({ revoked: true, tokenDigest: null, pollDigest: null })
    .where(and(owned, eq(devices.revoked, false))).returning({ id: devices.id })

  if (!row) {
    const [revoked] = yield* call.tx.select({ id: devices.id }).from(devices).where(
      and(owned, eq(devices.revoked, true))
    )

    if (!revoked) return yield* denied
    return revoked
  }

  yield* audit(call, "device.revoke", input.id)

  return row
})

/**
 * Handles pairing, token rotation and revocation for clients acting under delegated authority, by operation name.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const deviceAccess = Effect.fnUntraced(function*(call: Call, op: string, input: unknown) {
  switch (op) {
    case "pair":
      return yield* pair(call, input)
    case "poll":
      return yield* poll(call, input)
    case "devices":
      return yield* listDevices(call)
    case "inspect":
    case "approve":
      return yield* reviewPairing(call, input, op === "approve")
    case "rotate":
      return yield* rotateDevice(call, input)
    case "revoke":
      return yield* revokeDevice(call, input)
    default:
      return yield* denied
  }
})

/**
 * Checks the owner or an active device's app, action and resource scope. Returns the principal for the
 * operation.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const authorize = Effect.fn("Access.authorize")(function*(
  call: Call,
  token: string | undefined,
  app: string,
  action: string,
  resource: string
) {
  if (!call.apps.includes(app) || (action !== "read" && action !== "create")) return yield* denied
  if (token === undefined) {
    if (call.actor?.kind !== "owner") return yield* denied
    return call.actor.id
  }

  const [device] = yield* call.tx.select().from(devices).where(and(
    eq(devices.tokenDigest, sha256Base64Url(token)),
    eq(devices.app, app),
    eq(devices.revoked, false),
    isNotNull(devices.owner),
    gt(devices.expires, call.now)
  )).for("update")
  if (!device || !device.actions.includes(action) || (device.resource !== null && device.resource !== resource)) {
    return yield* denied
  }

  if (device.lastUse === null || call.now - device.lastUse >= 60_000) {
    yield* call.tx.update(devices).set({ lastUse: call.now }).where(eq(devices.id, device.id))
  }

  return device.kind + "/" + device.id
})
