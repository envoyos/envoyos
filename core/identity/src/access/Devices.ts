/**
 * Pairing, rotation and scope enforcement for delegated clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { and, desc, eq, gt, isNotNull, isNull, lt } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomBytes, randomUUID } from "node:crypto"

import { audit, type Call, denied } from "../Contract.ts"
import { devices } from "./Schema.ts"

const binding = {
  label: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(80)),
  app: Schema.NonEmptyString
}

const Pair = Schema.Union([
  Schema.Struct({
    ...binding,
    kind: Schema.Literal("terminal"),
    app: Schema.Literal("system"),
    actions: Schema.Tuple([Schema.Literal("inspect")]),
    resource: Schema.optionalKey(Schema.Never)
  }),
  Schema.Struct({
    ...binding,
    kind: Schema.Literals(["device", "service", "agent"]),
    actions: Schema.Array(Schema.Literals(["create", "read"])).check(Schema.isBetweenLength(1, 2)),
    resource: Schema.optionalKey(Schema.String.check(Schema.isUUID()))
  }),
  Schema.Struct({
    ...binding,
    kind: Schema.Literal("worker"),
    actions: Schema.Tuple([Schema.Literal("execute")]),
    resource: Schema.optionalKey(Schema.Never)
  })
])

const Code = Schema.Struct({ code: Schema.String.check(Schema.isPattern(/^[A-F0-9]{4}(-[A-F0-9]{4}){3}$/)) })
const Poll = Schema.Struct({ poll: Schema.NonEmptyString.check(Schema.isMaxLength(128)) })
const Identifier = Schema.Struct({ id: Schema.String.check(Schema.isUUID()) })

const details = {
  id: devices.id,
  app: devices.app,
  label: devices.label,
  kind: devices.kind,
  actions: devices.actions,
  resource: devices.resource,
  pairUntil: devices.pairUntil
}

const pair = Effect.fnUntraced(function*(call: Call, input: unknown) {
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

const poll = Effect.fnUntraced(function*(call: Call, input: unknown) {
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
    return { status: "pending", id: request.id }
  }

  const token = opaqueToken()
  const expires = call.now + 30 * 86_400_000

  yield* call.tx.update(devices).set({ pollDigest: null, tokenDigest: sha256Base64Url(token), expires }).where(match)
  yield* audit(call, "device.issue", request.id)

  return { status: "approved", id: request.id, token, expires }
})

/**
 * Handles pairing, token rotation and revocation for clients acting under delegated authority.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const deviceAccess = Effect.fnUntraced(function*(call: Call, op: string, input: unknown) {
  if (op === "pair") return yield* pair(call, input)
  if (op === "poll") return yield* poll(call, input)
  if (call.actor?.kind !== "owner") return yield* denied

  const owned = eq(devices.owner, call.actor.id)
  if (op === "devices") {
    return {
      devices: yield* call.tx.select({
        ...details,
        expires: devices.expires,
        lastUse: devices.lastUse,
        revoked: devices.revoked
      }).from(devices).where(owned).orderBy(desc(devices.pairUntil))
    }
  }

  if (!call.actor.fresh) return yield* denied
  if (op === "inspect" || op === "approve") {
    if (!Schema.is(Code)(input)) return yield* denied

    const [request] = yield* call.tx.select(details).from(devices).where(and(
      eq(devices.codeDigest, sha256Base64Url(input.code)),
      isNull(devices.owner),
      eq(devices.revoked, false),
      gt(devices.pairUntil, call.now),
      lt(devices.polls, 120)
    )).for("update")
    if (!request || (request.kind !== "terminal" && !call.apps.includes(request.app))) return yield* denied

    if (op === "approve") {
      yield* call.tx.update(devices).set({ owner: call.actor.id, codeDigest: null }).where(eq(devices.id, request.id))
      yield* audit(call, "device.approve", request.id)
    }

    return request
  }

  if (!Schema.is(Identifier)(input)) return yield* denied
  const active = and(owned, eq(devices.id, input.id), eq(devices.revoked, false))
  if (op === "rotate") {
    const token = opaqueToken()
    const [row] = yield* call.tx.update(devices).set({ tokenDigest: sha256Base64Url(token) })
      .where(and(active, isNotNull(devices.tokenDigest), gt(devices.expires, call.now)))
      .returning({ id: devices.id, expires: devices.expires })
    if (!row) return yield* denied

    yield* audit(call, "device.rotate", input.id)
    return { ...row, token }
  }

  if (op !== "revoke") return yield* denied

  const [row] = yield* call.tx.update(devices).set({ revoked: true, tokenDigest: null, pollDigest: null })
    .where(active).returning({ id: devices.id })

  if (!row) {
    const [revoked] = yield* call.tx.select({ id: devices.id }).from(devices).where(and(
      owned,
      eq(devices.id, input.id),
      eq(devices.revoked, true)
    ))

    if (!revoked) return yield* denied
    return revoked
  }

  yield* audit(call, "device.revoke", input.id)

  return row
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
