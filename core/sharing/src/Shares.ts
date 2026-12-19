/**
 * Publication, redemption and live grant checks for shared resources.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { guestActive } from "@envoyos/identity/access/index"
import { audit, type Call, denied } from "@envoyos/identity/Contract"
import {
  DocumentDescriptor,
  DocumentView,
  type ShareAccess,
  type ShareAction,
  ShareCheck,
  SharedFile,
  type ShareGrant,
  ShareOptions,
  ShareRedeem,
  ShareRequest,
  ShareTarget
} from "@envoyos/protocol/Sharing"
import { and, eq, gt, isNull, lte } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { argon2, randomUUID, timingSafeEqual } from "node:crypto"

import { shares, shareSessions, shareUploads } from "./Schema.ts"

const id = ShareOptions.fields.resourceId
const decodeFile = Schema.decodeUnknownEffect(Schema.fromJsonString(SharedFile))
const revokeInput = ShareTarget
const session = Schema.String.check(Schema.isBetweenLength(32, 128))
const accessInput = Schema.Struct({ session, ...ShareRequest.fields })
const checkInput = Schema.Struct({ session, ...ShareCheck.fields })
const decodeDocument = Schema.decodeUnknownEffect(Schema.fromJsonString(DocumentView), { onExcessProperty: "error" })

type Share = typeof shares.$inferSelect
type Resolve = (
  app: string,
  resourceId: string,
  actions: ReadonlyArray<typeof ShareAction.Type>,
  resourceType: Share["resourceType"],
  live: boolean,
  descriptor?: typeof DocumentDescriptor.Type
) => Effect.Effect<string | undefined, EffectDrizzleQueryError>

const hashPassword = (message: string, nonce: string) =>
  Effect.callback<Buffer>((resume) => {
    argon2("argon2id", { message, nonce, tagLength: 32, memory: 19456, passes: 2, parallelism: 1 }, (error, key) => {
      resume(error ? Effect.die(error) : Effect.succeed(key))
    })
  })

/** Only a verified backend can supply an installation binding. @internal */
export const createShare = Effect.fnUntraced(function*(call: Call, input: unknown, resolve: Resolve, source?: {
  installationRevision: number
  resourceName: string
  revision?: string
}) {
  if (call.actor?.kind !== "owner" || !Schema.is(ShareOptions)(input)) return yield* denied

  const { app, resourceId, audience, actions, expiresAt, limit, passphrase, guestId } = input
  if (!call.apps.includes(app) || expiresAt <= call.now || new Set(actions).size !== actions.length) {
    return yield* denied
  }
  if (audience === "public" && (!input.confirm || !call.actor.fresh)) return yield* denied
  if (audience !== "link" && passphrase !== undefined) return yield* denied
  if ((audience === "guest") !== (guestId !== undefined)) return yield* denied
  if (guestId && !(yield* guestActive(call, guestId))) return yield* denied

  const resourceType = input.resourceType ?? "text"
  if (input.live && ((!["file", "document"].includes(resourceType)) || input.indexPublic)) return yield* denied
  if (resourceType !== "document" && actions.includes("comment")) return yield* denied
  if (
    resourceType === "document" && (!source || audience === "public" || actions.includes("upload") ||
      (actions.includes("comment") && !actions.includes("preview")))
  ) return yield* denied
  if (
    input.indexPublic &&
    (audience !== "public" || resourceType !== "file" || !actions.includes("preview") || limit !== undefined)
  ) return yield* denied
  if (resourceType === "drop" && (actions.length !== 1 || actions[0] !== "upload")) return yield* denied
  if (resourceType !== "drop" && (input.maxFiles !== undefined || input.maxBytes !== undefined)) return yield* denied
  if ((resourceType === "file" || resourceType === "collection") && actions.includes("upload")) return yield* denied

  const descriptor = resourceType === "document" ?
    yield* describe({
      app,
      resourceId,
      resourceName: source?.resourceName ?? null,
      revision: source?.revision ?? null,
      actions,
      expiresAt,
      live: input.live ?? false
    }) :
    undefined
  const message = yield* resolve(app, resourceId, actions, resourceType, input.live ?? false, descriptor)
  if (message === undefined) return yield* denied

  if (descriptor) {
    const view = yield* decodeDocument(message).pipe(Effect.catch(() => denied))
    if (view.revision !== descriptor.revision) return yield* denied
  }

  const id = randomUUID()
  const token = audience === "link" ? opaqueToken() : undefined
  const passwordHash = passphrase ? (yield* hashPassword(passphrase, id)).toString("hex") : null

  const snapshot = descriptor && !input.live ? message : null
  yield* call.tx.insert(shares).values({
    id,
    createdAt: call.now,
    app,
    resourceId,
    resourceType,
    live: input.live ?? false,
    indexPublic: input.indexPublic,
    maxBytes: input.maxBytes,
    maxFiles: input.maxFiles,
    audience,
    actions: [...actions],
    expiresAt,
    version: descriptor ? documentVersion(descriptor, snapshot) : sha256Base64Url(message),
    installationRevision: source?.installationRevision,
    resourceName: source?.resourceName ?? null,
    revision: descriptor?.revision,
    snapshot,
    guestId: guestId ?? null,
    limit: limit ?? null,
    tokenDigest: token ? sha256Base64Url(token) : null,
    passphraseRequired: passwordHash !== null,
    passwordHash
  })
  yield* audit(call, audience === "public" ? "share.publish" : "share.create", id)

  if (input.indexPublic) yield* audit(call, "share.index", id)
  return { id, fragment: token ? id + "." + token : id }
})

/**
 * Revokes an active grant and erases its snapshot and secrets. Fails with `Unauthorized` for an unknown or revoked
 * grant.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const revokeShare = Effect.fnUntraced(function*(call: Call, input: unknown) {
  if (call.actor?.kind !== "owner" || !Schema.is(revokeInput)(input)) return yield* denied

  const [revoked] = yield* call.tx.update(shares).set({
    revokedAt: call.now,
    snapshot: null,
    tokenDigest: null,
    passwordHash: null
  })
    .where(and(eq(shares.id, input.id), isNull(shares.revokedAt))).returning({ audience: shares.audience })
  if (!revoked) return yield* denied

  yield* audit(call, revoked.audience === "public" ? "share.unpublish" : "share.revoke", input.id)
  return { id: input.id, revoked: true }
})

const active = Effect.fnUntraced(function*(call: Call, id: string) {
  const [row] = yield* call.tx.select().from(shares)
    .where(and(eq(shares.id, id), isNull(shares.revokedAt), gt(shares.expiresAt, call.now))).for("update")
  if (!row) return yield* denied
  if (row.installationRevision !== null) {
    const client = call.installed?.find((entry) => entry.id === row.app)
    const capability = row.resourceType === "document" ? "sharing.documents" : "storage.objects.share"
    if (
      !client || client.restoring || client.revision !== row.installationRevision || !client.grants.includes(capability)
    ) return yield* denied
  } else if (!call.apps.includes(row.app)) return yield* denied

  if (row.audience === "guest") {
    if (call.actor?.kind !== "guest" || call.actor.id !== row.guestId || !(yield* guestActive(call, call.actor.id))) {
      return yield* denied
    }
  }
  return row
})

const describe = (row: {
  app: string
  resourceName?: string | null
  resourceId: string
  revision?: string | null
  actions: ReadonlyArray<typeof ShareAction.Type>
  live: boolean
  expiresAt: number
}) =>
  Schema.decodeUnknownEffect(DocumentDescriptor)({
    format: 1,
    renderer: "document",
    installation: row.app,
    resource: row.resourceName,
    id: row.resourceId,
    revision: row.revision,
    actions: row.actions,
    live: row.live,
    expiresAt: row.expiresAt
  }).pipe(Effect.catch(() => denied))

// Bind grants to the exact renderer contract. An incompatible change requires a new owner review.
const documentVersion = (descriptor: typeof DocumentDescriptor.Type, snapshot: string | null) =>
  sha256Base64Url(JSON.stringify([descriptor, snapshot]))

const resource = Effect.fnUntraced(function*(row: Share, resolve: Resolve) {
  const document = row.resourceType === "document" ? yield* describe(row) : undefined
  if (document && documentVersion(document, row.snapshot) !== row.version) return yield* denied
  const current = yield* resolve(row.app, row.resourceId, row.actions, row.resourceType, row.live, document)
  if (current === undefined) return yield* denied

  // Even a frozen publication needs a successful source check after deletion or app disable.
  const message = document && !row.live ? row.snapshot : current
  if (message === null || (!document && !row.live && sha256Base64Url(message) !== row.version)) return yield* denied
  return message
})

/**
 * Redeems a share fragment for a 15-minute share session. A wrong passphrase commits the failure count and returns
 * `{ denied: true }`, so the caller can commit before it refuses. Other refusals fail with `Unauthorized`.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const redeemShare = Effect.fn("Sharing.redeem")(function*(call: Call, input: unknown, resolve: Resolve) {
  if (!Schema.is(ShareRedeem)(input)) return yield* denied

  const parts = input.fragment.split(".")
  const shareId = parts[0]
  if (!Schema.is(id)(shareId)) return yield* denied

  const row = yield* active(call, shareId)
  if (row.limit !== null && row.uses >= row.limit) return yield* denied
  if (
    row.audience === "link"
      ? parts.length !== 2 || sha256Base64Url(parts[1]) !== row.tokenDigest
      : parts.length !== 1
  ) {
    return yield* denied
  }

  if (row.passwordHash) {
    // A locked share refuses before hashing, so waiting attempts cost nothing.
    if (call.now < row.retryAt) return yield* denied

    if (
      !input.passphrase ||
      !timingSafeEqual(yield* hashPassword(input.passphrase, row.id), Buffer.from(row.passwordHash, "hex"))
    ) {
      // Five free guesses, then a wait that doubles from 1 minute up to 1 day.
      const failures = row.failures + 1
      const wait = failures < 5 ? 0 : Math.min(60_000 * 2 ** (failures - 5), 86_400_000)

      yield* call.tx.update(shares).set({ failures, retryAt: call.now + wait }).where(eq(shares.id, row.id))
      yield* audit(call, "share.redeem", row.id, "deny")

      // Returning a denial commits the attempt count instead of rolling it back.
      return { denied: true as const }
    }
  }

  const fingerprint = yield* resource(row, resolve)
  const session = opaqueToken()
  const expiresAt = Math.min(row.expiresAt, call.now + 15 * 60_000)
  yield* call.tx.update(shares).set({ uses: row.uses + 1, failures: 0, retryAt: 0 }).where(eq(shares.id, row.id))
  yield* call.tx.delete(shareSessions).where(lte(shareSessions.expiresAt, call.now))
  yield* call.tx.insert(shareSessions).values({
    digest: sha256Base64Url(session),
    shareId: row.id,
    expiresAt
  })
  yield* audit(call, "share.redeem", row.id)
  return {
    session,
    expiresAt,
    live: row.live,
    ...(row.resourceType === "document" ? { document: true } : {}),
    actions: row.actions,
    ...(row.resourceType === "file"
      ? { file: yield* decodeFile(fingerprint).pipe(Effect.catch(() => denied)) }
      : row.resourceType === "drop"
      ? { drop: true, dropId: row.id }
      : row.resourceType === "collection"
      ? { collectionId: row.resourceId }
      : {})
  } satisfies typeof ShareGrant.Type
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
    .where(and(eq(shareSessions.digest, sha256Base64Url(token)), gt(shareSessions.expiresAt, call.now)))
  if (!session) return yield* denied

  return yield* active(call, session.shareId)
})

const access = Effect.fnUntraced(function*(call: Call, input: unknown, resolve: Resolve) {
  if (Schema.is(checkInput)(input)) {
    const row = yield* sessionShare(call, input.session)
    const value = yield* resource(row, resolve)
    if (row.resourceType === "file" && row.live) {
      return { valid: true as const, file: yield* decodeFile(value).pipe(Effect.catch(() => denied)) }
    }
    if (row.resourceType !== "document") return { valid: true as const }
    const view = yield* decodeDocument(value).pipe(Effect.catch(() => denied))
    return { valid: true as const, revision: view.revision }
  }
  if (!Schema.is(accessInput)(input)) return yield* denied

  const row = yield* sessionShare(call, input.session)
  if (!row.actions.includes(input.action)) return yield* denied
  if (row.resourceType !== "text" && row.resourceType !== "document") return yield* denied
  const content = yield* resource(row, resolve)

  if (row.resourceType === "document") {
    const view = yield* decodeDocument(content).pipe(Effect.catch(() => denied))
    if (input.action === "preview" || input.action === "download") {
      yield* audit(call, "share." + input.action, row.id)
      return view
    }
    if (input.action !== "comment" || view.revision !== input.revision) return yield* denied
  } else if (input.action !== "upload") {
    if (input.action === "preview" || input.action === "download") yield* audit(call, "share." + input.action, row.id)
    return { content }
  }
  if (!input.content || (input.action === "comment" && !input.content.trim()) || input.content.includes("\0")) {
    return yield* denied
  }

  const count = yield* call.tx.$count(shareUploads, eq(shareUploads.shareId, row.id))
  if (count >= 10) return yield* denied

  const id = randomUUID()
  yield* call.tx.insert(shareUploads).values({
    id,
    shareId: row.id,
    content: input.content,
    revision: input.action === "comment" ? input.revision : null
  })
  yield* audit(call, "share." + input.action, row.id)
  return { id, uploaded: true as const }
})

/**
 * Checks, reads or adds to the share behind the share session `token`. Every refusal fails with `Unauthorized`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const accessShare = (call: Call, token: string, input: typeof ShareAccess.Type, resolve: Resolve) =>
  access(call, { ...input, session: token }, resolve)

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
        return yield* createShare(call, input, resolve)
      case "share-revoke":
        return yield* revokeShare(call, input)
      case "share-redeem":
        return yield* redeemShare(call, input, resolve)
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
  yield* call.tx.update(shares).set({ revokedAt: call.now, snapshot: null, tokenDigest: null, passwordHash: null })
    .where(isNull(shares.revokedAt))
})
