/**
 * Pairing, rotation and scope enforcement for delegated clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { CurrentTransaction } from "@envoyos/database/Database"
import { DeviceTarget, Pair, PairingCode, Poll } from "@envoyos/protocol/IdentityDevices"
import { Forbidden, FreshSignInRequired, Invalid, Missing, RateLimited, Unauthorized } from "@envoyos/sdk/Errors"
import { DeviceId } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, gt, isNotNull, isNull, lt } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomBytes, randomUUID } from "node:crypto"

import { audit, CurrentActor, RequestContext } from "../Contract.ts"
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
 * cannot pair, and fails with `Forbidden`.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const pair = Effect.fnUntraced(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { apps, now } = yield* RequestContext

  if (actor?.kind === "guest") return yield* new Forbidden()
  if (!Schema.is(Pair)(input)) return yield* new Invalid()
  if (input.kind !== "terminal" && !apps.includes(input.app)) return yield* new Invalid({ field: "app" })

  const id = DeviceId.make(randomUUID())
  const code = randomBytes(8).toString("hex").toUpperCase().replace(/(.{4})(?=.)/g, "$1-")
  const poll = opaqueToken()
  const pairUntil = now + 600_000

  yield* tx.delete(devices).where(and(isNull(devices.owner), lt(devices.pairUntil, now)))
  yield* tx.insert(devices).values({
    id,
    label: input.label,
    kind: input.kind,
    app: input.app,
    actions: [...new Set(input.actions)],
    resource: input.resource ?? null,
    pairUntil,
    codeDigest: sha256Base64Url(code),
    pollDigest: sha256Base64Url(poll),
    nextPoll: now
  })

  return { id, code, poll, pairUntil }
})

/**
 * Returns `pending` until the owner approves, then issues the client's 30-day token once. Polls faster than every
 * 5 seconds fail with `RateLimited`. An unknown or expired pairing, or one polled more than 120 times, fails with
 * `Missing`.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const poll = Effect.fnUntraced(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const { now, apps } = yield* RequestContext

  if (!Schema.is(Poll)(input)) return yield* new Invalid()

  const [request] = yield* tx.select().from(devices).where(and(
    eq(devices.pollDigest, sha256Base64Url(input.poll)),
    eq(devices.revoked, false),
    gt(devices.pairUntil, now),
    lt(devices.polls, 120)
  )).for("update")

  if (!request || (request.kind !== "terminal" && !apps.includes(request.app))) return yield* new Missing()

  const match = eq(devices.id, request.id)
  if (!request.owner) {
    if (request.nextPoll > now) {
      return yield* new RateLimited({ retryAfter: Math.max(1, Math.ceil((request.nextPoll - now) / 1000)) })
    }

    yield* tx.update(devices).set({ polls: request.polls + 1, nextPoll: now + 5_000 }).where(match)
    return { status: "pending" as const, id: request.id }
  }

  const token = opaqueToken()
  const expires = now + 30 * 86_400_000

  yield* tx.update(devices).set({ pollDigest: null, tokenDigest: sha256Base64Url(token), expires }).where(match)
  yield* audit("device.issue", request.id)

  return { status: "approved" as const, id: request.id, token, expires }
})

/**
 * Lists the owner's paired clients, newest pairing first. Fails with `Forbidden` for any other caller.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const listDevices = Effect.fnUntraced(function*() {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()

  return {
    devices: yield* tx.select({
      ...details,
      expires: devices.expires,
      lastUse: devices.lastUse,
      revoked: devices.revoked
    }).from(devices).where(eq(devices.owner, actor.id)).orderBy(desc(devices.pairUntil))
  }
})

/**
 * Shows a pending pairing to the fresh owner and, with `approve`, binds it to them so the client's next poll
 * receives a token. Fails with `Missing` for an unknown, expired or foreign code.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const reviewPairing = Effect.fnUntraced(function*(input: unknown, approve: boolean) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now, apps } = yield* RequestContext

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(PairingCode)(input)) return yield* new Invalid()

  const [request] = yield* tx.select(details).from(devices).where(and(
    eq(devices.codeDigest, sha256Base64Url(input.code)),
    isNull(devices.owner),
    eq(devices.revoked, false),
    gt(devices.pairUntil, now),
    lt(devices.polls, 120)
  )).for("update")
  if (!request || (request.kind !== "terminal" && !apps.includes(request.app))) return yield* new Missing()

  if (approve) {
    yield* tx.update(devices).set({ owner: actor.id, codeDigest: null }).where(eq(devices.id, request.id))
    yield* audit("device.approve", request.id)
  }

  return request
})

/**
 * Replaces an active client's token and returns it once. Fails with `Missing` for an unknown, revoked or expired
 * client.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const rotateDevice = Effect.fnUntraced(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(DeviceTarget)(input)) return yield* new Invalid()

  const token = opaqueToken()
  const [row] = yield* tx.update(devices).set({ tokenDigest: sha256Base64Url(token) })
    .where(and(
      eq(devices.owner, actor.id),
      eq(devices.id, input.id),
      eq(devices.revoked, false),
      isNotNull(devices.tokenDigest),
      gt(devices.expires, now)
    ))
    .returning({ id: devices.id, expires: devices.expires })
  if (!row) return yield* new Missing()

  yield* audit("device.rotate", input.id)
  return { ...row, token }
})

/**
 * Revokes a client. Revoking a client twice succeeds. Fails with `Missing` for a client the owner never paired.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const revokeDevice = Effect.fnUntraced(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(DeviceTarget)(input)) return yield* new Invalid()

  const owned = and(eq(devices.owner, actor.id), eq(devices.id, input.id))
  const [row] = yield* tx.update(devices).set({ revoked: true, tokenDigest: null, pollDigest: null })
    .where(and(owned, eq(devices.revoked, false))).returning({ id: devices.id })

  if (!row) {
    const [revoked] = yield* tx.select({ id: devices.id }).from(devices).where(
      and(owned, eq(devices.revoked, true))
    )

    if (!revoked) return yield* new Missing()
    return revoked
  }

  yield* audit("device.revoke", input.id)

  return row
})

/**
 * Handles pairing, token rotation and revocation for clients acting under delegated authority, by operation name.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const deviceAccess = Effect.fnUntraced(function*(operation: string, input: unknown) {
  switch (operation) {
    case "pair":
      return yield* pair(input)
    case "poll":
      return yield* poll(input)
    case "devices":
      return yield* listDevices()
    case "inspect":
    case "approve":
      return yield* reviewPairing(input, operation === "approve")
    case "rotate":
      return yield* rotateDevice(input)
    case "revoke":
      return yield* revokeDevice(input)
    default:
      return yield* new Invalid({ field: "operation" })
  }
})
