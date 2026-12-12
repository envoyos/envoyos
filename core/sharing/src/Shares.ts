/**
 * Publication, redemption and live grant checks for shared resources.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { guestActive } from "@envoyos/identity/access/index"
import { audit, type Call, denied, digest, secret } from "@envoyos/identity/Contract"
import { and, eq, gt, isNull, lte } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { argon2, randomUUID, timingSafeEqual } from "node:crypto"

import { shares, shareSessions, shareUploads } from "./Schema.ts"

const id = Schema.String.check(Schema.isUUID())
const decodeFile = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Struct({ id, name: Schema.String, bytes: Schema.Int, mediaType: Schema.String }))
)
const action = Schema.Literals(["preview", "download", "upload"])
const passphrase = Schema.optional(Schema.String.check(Schema.isBetweenLength(8, 256)))
const createInput = Schema.Struct({
  app: Schema.NonEmptyString,
  resourceId: id,
  resourceType: Schema.optional(Schema.Literals(["text", "file", "collection", "drop"])),
  maxBytes: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1099511627776 }))),
  maxFiles: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000 }))),
  audience: Schema.Literals(["guest", "link", "public"]),
  guestId: Schema.optional(id),
  actions: Schema.NonEmptyArray(action).check(Schema.isMaxLength(3)),
  expiresAt: Schema.Int,
  limit: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1_000_000 }))),
  indexPublic: Schema.optional(Schema.Boolean),
  confirm: Schema.optional(Schema.Boolean),
  passphrase
})
const revokeInput = Schema.Struct({ id })
const redeemInput = Schema.Struct({
  fragment: Schema.String.check(Schema.isBetweenLength(36, 180)),
  passphrase
})
const accessInput = Schema.Struct({
  session: Schema.String.check(Schema.isBetweenLength(32, 128)),
  action,
  content: Schema.optional(Schema.String.check(Schema.isBetweenLength(1, 4096)))
})

type Share = typeof shares.$inferSelect
type Resolve = (
  app: string,
  resourceId: string,
  actions: ReadonlyArray<typeof action.Type>,
  resourceType: Share["resourceType"]
) => Effect.Effect<string | undefined, EffectDrizzleQueryError>

const hashPassword = (message: string, nonce: string) =>
  Effect.callback<Buffer>((resume) => {
    argon2("argon2id", { message, nonce, tagLength: 32, memory: 19456, passes: 2, parallelism: 1 }, (error, key) => {
      resume(error ? Effect.die(error) : Effect.succeed(key))
    })
  })

const create = Effect.fnUntraced(function*(call: Call, input: unknown, resolve: Resolve) {
  if (call.actor?.kind !== "owner" || !Schema.is(createInput)(input)) return yield* denied

  const { app, resourceId, audience, actions, expiresAt, limit, passphrase, guestId } = input
  if (!call.apps.includes(app) || expiresAt <= call.now || new Set(actions).size !== actions.length) {
    return yield* denied
  }
  if (audience === "public" && (!input.confirm || !call.actor.fresh)) return yield* denied
  if (audience !== "link" && passphrase !== undefined) return yield* denied
  if ((audience === "guest") !== (guestId !== undefined)) return yield* denied
  if (guestId && !(yield* guestActive(call, guestId))) return yield* denied

  const resourceType = input.resourceType ?? "text"
  if (
    input.indexPublic &&
    (audience !== "public" || resourceType !== "file" || !actions.includes("preview") || limit !== undefined)
  ) return yield* denied
  if (resourceType === "drop" && (actions.length !== 1 || actions[0] !== "upload")) return yield* denied
  if (resourceType !== "drop" && (input.maxFiles !== undefined || input.maxBytes !== undefined)) return yield* denied
  if ((resourceType === "file" || resourceType === "collection") && actions.includes("upload")) return yield* denied

  const message = yield* resolve(app, resourceId, actions, resourceType)
  if (message === undefined) return yield* denied

  const id = randomUUID()
  const token = audience === "link" ? secret() : undefined
  const passwordHash = passphrase ? (yield* hashPassword(passphrase, id)).toString("hex") : null

  yield* call.tx.insert(shares).values({
    id,
    app,
    resourceId,
    resourceType,
    indexPublic: input.indexPublic ?? false,
    maxBytes: input.maxBytes ?? 1073741824,
    maxFiles: input.maxFiles ?? 10,
    audience,
    actions: [...actions],
    expiresAt,
    version: digest(message),
    guestId: guestId ?? null,
    limit: limit ?? null,
    tokenDigest: token ? digest(token) : null,
    passwordHash
  })
  yield* audit(call, audience === "public" ? "share.publish" : "share.create", id)

  if (input.indexPublic) yield* audit(call, "share.index", id)
  return { id, fragment: token ? id + "." + token : id }
})

const revoke = Effect.fnUntraced(function*(call: Call, input: unknown) {
  if (call.actor?.kind !== "owner" || !Schema.is(revokeInput)(input)) return yield* denied

  const [revoked] = yield* call.tx.update(shares).set({ revokedAt: call.now })
    .where(and(eq(shares.id, input.id), isNull(shares.revokedAt))).returning({ audience: shares.audience })
  if (!revoked) return yield* denied

  yield* audit(call, revoked.audience === "public" ? "share.unpublish" : "share.revoke", input.id)
  return { id: input.id, revoked: true }
})

const active = Effect.fnUntraced(function*(call: Call, id: string) {
  const [row] = yield* call.tx.select().from(shares)
    .where(and(eq(shares.id, id), isNull(shares.revokedAt), gt(shares.expiresAt, call.now))).for("update")
  if (!row || !call.apps.includes(row.app)) return yield* denied

  if (row.audience === "guest") {
    if (call.actor?.kind !== "guest" || call.actor.id !== row.guestId || !(yield* guestActive(call, call.actor.id))) {
      return yield* denied
    }
  }
  return row
})

const resource = Effect.fnUntraced(function*(row: Share, resolve: Resolve) {
  const message = yield* resolve(row.app, row.resourceId, row.actions, row.resourceType)
  if (message === undefined || digest(message) !== row.version) return yield* denied
  return message
})

const redeem = Effect.fn("Sharing.redeem")(function*(call: Call, input: unknown, resolve: Resolve) {
  if (!Schema.is(redeemInput)(input)) return yield* denied

  const parts = input.fragment.split(".")
  const shareId = parts[0]
  if (!Schema.is(id)(shareId)) return yield* denied

  const row = yield* active(call, shareId)
  if (row.limit !== null && row.uses >= row.limit) return yield* denied
  if (row.audience === "link" ? parts.length !== 2 || digest(parts[1]) !== row.tokenDigest : parts.length !== 1) {
    return yield* denied
  }

  if (row.passwordHash) {
    const failures = row.retryAt > call.now ? row.failures : 0
    if (failures >= 5) return yield* denied

    if (
      !input.passphrase ||
      !timingSafeEqual(yield* hashPassword(input.passphrase, row.id), Buffer.from(row.passwordHash, "hex"))
    ) {
      yield* call.tx.update(shares).set({
        failures: failures + 1,
        retryAt: failures === 0 ? call.now + 60_000 : row.retryAt
      }).where(eq(shares.id, row.id))
      yield* audit(call, "share.redeem", row.id, "deny")

      // Returning a denial commits the attempt count instead of rolling it back.
      return { denied: true as const }
    }
  }

  const fingerprint = yield* resource(row, resolve)
  const session = secret()
  yield* call.tx.update(shares).set({ uses: row.uses + 1, failures: 0 }).where(eq(shares.id, row.id))
  yield* call.tx.delete(shareSessions).where(lte(shareSessions.expiresAt, call.now))
  yield* call.tx.insert(shareSessions).values({
    digest: digest(session),
    shareId: row.id,
    expiresAt: Math.min(row.expiresAt, call.now + 15 * 60_000)
  })
  yield* audit(call, "share.redeem", row.id)
  return {
    session,
    actions: row.actions,
    ...(row.resourceType === "file"
      ? { file: yield* decodeFile(fingerprint).pipe(Effect.catch(() => denied)) }
      : row.resourceType === "drop"
      ? { drop: true, dropId: row.id }
      : row.resourceType === "collection"
      ? { collectionId: row.resourceId }
      : {})
  }
})

/**
 * Resolves the viewer's session and checks that its share still permits access.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const sessionShare = Effect.fnUntraced(function*(call: Call, token: string) {
  const [session] = yield* call.tx.select().from(shareSessions)
    .where(and(eq(shareSessions.digest, digest(token)), gt(shareSessions.expiresAt, call.now)))
  if (!session) return yield* denied

  return yield* active(call, session.shareId)
})

const access = Effect.fnUntraced(function*(call: Call, input: unknown, resolve: Resolve) {
  if (!Schema.is(accessInput)(input)) return yield* denied

  const row = yield* sessionShare(call, input.session)
  if (row.resourceType !== "text") return yield* denied
  if (!row.actions.includes(input.action)) return yield* denied
  const content = yield* resource(row, resolve)

  if (input.action !== "upload") return { content }
  if (!input.content || input.content.includes("\0")) return yield* denied

  const count = yield* call.tx.$count(shareUploads, eq(shareUploads.shareId, row.id))
  if (count >= 10) return yield* denied

  const id = randomUUID()
  yield* call.tx.insert(shareUploads).values({ id, shareId: row.id, content: input.content })
  yield* audit(call, "share.upload", row.id)
  return { id, uploaded: true }
})

/**
 * Handles grant management, redemption and access to shared resources.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const sharing = Effect.fn("Sharing.dispatch")(
  function*(call: Call, op: string, input: unknown, resolve: Resolve) {
    switch (op) {
      case "share-create":
        return yield* create(call, input, resolve)
      case "share-revoke":
        return yield* revoke(call, input)
      case "share-redeem":
        return yield* redeem(call, input, resolve)
      case "share-access":
        return yield* access(call, input, resolve)
      default:
        return yield* denied
    }
  }
)

/**
 * Revokes outstanding shares during account recovery.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const suspendShares = Effect.fn("Sharing.suspend")(function*(call: Call) {
  yield* call.tx.update(shares).set({ revokedAt: call.now }).where(isNull(shares.revokedAt))
})
