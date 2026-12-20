/**
 * Publication, redemption and live grant checks for shared resources.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { outside } from "@envoyos/database/Isolation"
import { guestActive } from "@envoyos/identity/access/index"
import { audit, type Call } from "@envoyos/identity/Contract"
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
import {
  Conflict,
  Forbidden,
  FreshSignInRequired,
  Invalid,
  Missing,
  RateLimited,
  Unauthorized
} from "@envoyos/sdk/Errors"
import { ShareId } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, isNull, lt, lte, or, sql } from "drizzle-orm"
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

/**
 * Reads the current content or version of a shared resource. A call with a `descriptor` reads a document from its
 * app and must not use the transaction: redemption, access and creation run it after that transaction commits.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Resolve = (
  app: string,
  resourceId: string,
  actions: ReadonlyArray<typeof ShareAction.Type>,
  resourceType: Share["resourceType"],
  live: boolean,
  descriptor?: typeof DocumentDescriptor.Type
) => Effect.Effect<string | undefined, EffectDrizzleQueryError>

/**
 * Runs `work` in its own short transaction for the current request, with a resolver bound to that transaction.
 * Creation, redemption and access call it once to read and decide and again to write. Document reads and passphrase
 * hashes run between the calls, so no transaction or share lock waits on them. A caller that already holds a
 * transaction may pass `(work) => work(call, resolve)`, which runs every step in it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Transact<E = never, R = never> = <A, E2, R2>(
  work: (call: Call, resolve: Resolve) => Effect.Effect<A, E2, R2>
) => Effect.Effect<A, E | E2, R | R2>

const hashPassword = (message: string, nonce: string) =>
  Effect.callback<Buffer>((resume) => {
    argon2("argon2id", { message, nonce, tagLength: 32, memory: 19456, passes: 2, parallelism: 1 }, (error, key) => {
      resume(error ? Effect.die(error) : Effect.succeed(key))
    })
  }).pipe(outside("share.derive"))

/** Only a verified backend can supply an installation binding. @internal */
export const createShare = Effect.fnUntraced(
  function*<E = never, R = never>(transact: Transact<E, R>, input: unknown, source?: {
    installationRevision: number
    resourceName: string
    revision?: string
  }) {
    const plan = yield* transact((call, resolve) =>
      Effect.gen(function*() {
        if (!call.actor) return yield* new Unauthorized()
        if (call.actor.kind !== "owner") {
          return yield* new Forbidden()
        }
        if (!Schema.is(ShareOptions)(input)) return yield* new Invalid()

        const { app, resourceId, audience, actions, expiresAt, limit, passphrase, guestId } = input
        if (!call.apps.includes(app)) return yield* new Missing()
        if (expiresAt <= call.now) return yield* new Invalid({ field: "expiresAt" })
        if (new Set(actions).size !== actions.length) return yield* new Invalid({ field: "actions" })
        if (audience === "public" && !input.confirm) return yield* new Invalid({ field: "confirm" })
        if (audience === "public" && !call.actor.fresh) return yield* new FreshSignInRequired()
        if (audience !== "link" && passphrase !== undefined) return yield* new Invalid({ field: "passphrase" })
        if ((audience === "guest") !== (guestId !== undefined)) return yield* new Invalid({ field: "guestId" })
        if (guestId && !(yield* guestActive(call, guestId))) return yield* new Missing()

        const resourceType = input.resourceType ?? "text"
        if (input.live && ((!["file", "document"].includes(resourceType)) || input.indexPublic)) {
          return yield* new Invalid()
        }
        if (resourceType !== "document" && actions.includes("comment")) return yield* new Invalid()
        if (
          resourceType === "document" && (!source || audience === "public" || actions.includes("upload") ||
            (actions.includes("comment") && !actions.includes("preview")))
        ) return yield* new Invalid()
        if (
          input.indexPublic &&
          (audience !== "public" || resourceType !== "file" || !actions.includes("preview") || limit !== undefined)
        ) return yield* new Invalid()
        if (resourceType === "drop" && (actions.length !== 1 || actions[0] !== "upload")) return yield* new Invalid()
        if (resourceType !== "drop" && (input.maxFiles !== undefined || input.maxBytes !== undefined)) {
          return yield* new Invalid()
        }
        if ((resourceType === "file" || resourceType === "collection") && actions.includes("upload")) {
          return yield* new Invalid()
        }

        const descriptor = resourceType === "document" ?
          yield* describe({
            app,
            resourceId,
            resourceName: source?.resourceName ?? null,
            revision: source?.revision ?? null,
            actions,
            expiresAt,
            live: input.live ?? false
          }).pipe(Effect.mapError(() => new Invalid())) :
          undefined

        // A document is read from its app after this transaction commits. Every other resource is read here.
        const read = descriptor
          ? resolve(app, resourceId, actions, resourceType, input.live ?? false, descriptor)
          : Effect.succeed(yield* resolve(app, resourceId, actions, resourceType, input.live ?? false))

        return { options: input, resourceType, descriptor, read }
      })
    )

    const { options, resourceType, descriptor } = plan
    const message = yield* plan.read
    if (message === undefined) return yield* new Missing()

    if (descriptor) {
      // `resolveDocument` checked the view, so a failure here is a defect.
      const view = yield* Effect.orDie(decodeDocument(message))
      if (view.revision !== descriptor.revision) return yield* new Conflict()
    }

    const id = ShareId.make(randomUUID())
    const token = options.audience === "link" ? opaqueToken() : undefined
    const passwordHash = options.passphrase ? (yield* hashPassword(options.passphrase, id)).toString("hex") : null
    const snapshot = descriptor && !options.live ? message : null

    return yield* transact((call) =>
      Effect.gen(function*() {
        yield* call.tx.insert(shares).values({
          id,
          createdAt: call.now,
          app: options.app,
          resourceId: options.resourceId,
          resourceType,
          live: options.live ?? false,
          indexPublic: options.indexPublic,
          maxBytes: options.maxBytes,
          maxFiles: options.maxFiles,
          audience: options.audience,
          actions: [...options.actions],
          expiresAt: options.expiresAt,
          version: descriptor ? documentVersion(descriptor, snapshot) : sha256Base64Url(message),
          installationRevision: source?.installationRevision,
          resourceName: source?.resourceName ?? null,
          revision: descriptor?.revision,
          snapshot,
          guestId: options.guestId ?? null,
          limit: options.limit ?? null,
          tokenDigest: token ? sha256Base64Url(token) : null,
          passphraseRequired: passwordHash !== null,
          passwordHash
        })
        yield* audit(call, options.audience === "public" ? "share.publish" : "share.create", id)

        if (options.indexPublic) yield* audit(call, "share.index", id)
        return { id, fragment: token ? id + "." + token : id }
      })
    )
  }
)

/**
 * Revokes an active grant and erases its snapshot and secrets. Fails with `Missing` for an unknown or revoked grant.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const revokeShare = Effect.fnUntraced(function*(call: Call, input: unknown) {
  if (!call.actor) return yield* new Unauthorized()
  if (call.actor.kind !== "owner") return yield* new Forbidden()
  if (!Schema.is(revokeInput)(input)) return yield* new Invalid()

  const [revoked] = yield* call.tx.update(shares).set({
    revokedAt: call.now,
    snapshot: null,
    tokenDigest: null,
    passwordHash: null
  })
    .where(and(eq(shares.id, input.id), isNull(shares.revokedAt))).returning({ audience: shares.audience })
  if (!revoked) return yield* new Missing()

  yield* audit(call, revoked.audience === "public" ? "share.unpublish" : "share.revoke", input.id)
  return { id: input.id, revoked: true }
})

// The share that still grants access, or `undefined`. Each caller names its own refusal. It takes no row lock: a
// write that depends on the share fences its own update.
const active = Effect.fnUntraced(function*(call: Call, id: string) {
  if (!Schema.is(ShareId)(id)) return undefined
  const [row] = yield* call.tx.select().from(shares)
    .where(and(eq(shares.id, id), isNull(shares.revokedAt), gt(shares.expiresAt, call.now)))
  if (!row) return undefined
  if (row.installationRevision !== null) {
    const client = call.installed?.find((entry) => entry.id === row.app)
    const capability = row.resourceType === "document" ? "sharing.documents" : "storage.objects.share"
    if (
      !client || client.restoring || client.revision !== row.installationRevision || !client.grants.includes(capability)
    ) return undefined
  } else if (!call.apps.includes(row.app)) return undefined

  if (row.audience === "guest") {
    if (call.actor?.kind !== "guest" || call.actor.id !== row.guestId || !(yield* guestActive(call, call.actor.id))) {
      return undefined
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
  })

// Bind grants to the exact renderer contract. An incompatible change requires a new owner review.
const documentVersion = (descriptor: typeof DocumentDescriptor.Type, snapshot: string | null) =>
  sha256Base64Url(JSON.stringify([descriptor, snapshot]))

// Reads a stored resource in the caller's transaction. A document is read from its app, so this returns that read
// for the caller to run after commit. The read yields `undefined` once the source is gone or no longer matches what
// the owner shared.
const resource = Effect.fnUntraced(function*(row: Share, resolve: Resolve) {
  if (row.resourceType !== "document") {
    const current = yield* resolve(row.app, row.resourceId, row.actions, row.resourceType, row.live)
    const matches = current !== undefined && (row.live || sha256Base64Url(current) === row.version)

    return Effect.succeed(matches ? current : undefined)
  }

  // A stored row decoded when it was created, so a failure here is a defect.
  const document = yield* Effect.orDie(describe(row))
  if (documentVersion(document, row.snapshot) !== row.version) return Effect.succeed(undefined)

  // Even a frozen publication needs a successful source check after deletion or app disable.
  return Effect.map(
    resolve(row.app, row.resourceId, row.actions, row.resourceType, row.live, document),
    (current) => current === undefined ? undefined : row.live ? current : row.snapshot ?? undefined
  )
})

// Counts a passphrase attempt before the hash runs, so parallel guesses cannot all start before the first one fails.
// Five free guesses, then a wait that doubles from 1 minute up to 1 day. A correct passphrase resets the count.
const claimAttempt = Effect.fnUntraced(function*(call: Call, row: Share) {
  const [claimed] = yield* call.tx.update(shares).set({
    failures: sql`${shares.failures} + 1`,
    retryAt: sql`case when ${shares.failures} < 4 then 0
      else ${call.now}::bigint + least(60000 * power(2, ${shares.failures} - 4), 86400000)::bigint end`
  }).where(and(eq(shares.id, row.id), lte(shares.retryAt, call.now))).returning({ id: shares.id })
  if (claimed) return

  // A locked share refuses before hashing, so waiting attempts cost nothing.
  const [locked] = yield* call.tx.select({ retryAt: shares.retryAt }).from(shares).where(eq(shares.id, row.id))
  const wait = (locked?.retryAt ?? call.now) - call.now

  return yield* new RateLimited({ retryAfter: Math.min(Math.max(Math.ceil(wait / 1000), 1), 3600) })
})

// Takes one use of the share and opens a session. Zero rows updated means another viewer took the last use, or the
// owner revoked or changed the share after it was read.
const grant = Effect.fnUntraced(function*(call: Call, row: Share, fingerprint: string) {
  const [claimed] = yield* call.tx.update(shares).set({ uses: sql`${shares.uses} + 1`, failures: 0, retryAt: 0 })
    .where(and(
      eq(shares.id, row.id),
      eq(shares.version, row.version),
      isNull(shares.revokedAt),
      gt(shares.expiresAt, call.now),
      or(isNull(shares.limit), lt(shares.uses, shares.limit))
    ))
    .returning({ id: shares.id })
  if (!claimed) return yield* new Missing()

  const session = opaqueToken()
  const expiresAt = Math.min(row.expiresAt, call.now + 15 * 60_000)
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
      ? { file: yield* Effect.orDie(decodeFile(fingerprint)) }
      : row.resourceType === "drop"
      ? { drop: true, dropId: row.id }
      : row.resourceType === "collection"
      ? { collectionId: row.resourceId }
      : {})
  } satisfies typeof ShareGrant.Type
})

/**
 * Redeems a share fragment for a 15-minute share session. The first transaction checks the fragment and counts a
 * passphrase attempt. The passphrase hash and a document read run outside any transaction. The second transaction
 * takes a use only if the share is still unrevoked, unexpired, unchanged and under its limit.
 *
 * A wrong passphrase records the denial and returns `{ denied: true }`. A locked share fails with `RateLimited`. Every
 * other refusal, including a share revoked or used up between the two transactions, fails with `Missing`, so a
 * fragment never reveals whether its share exists.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const redeemShare = Effect.fn("Sharing.redeem")(
  function*<E = never, R = never>(transact: Transact<E, R>, input: unknown) {
    if (!Schema.is(ShareRedeem)(input)) return yield* new Invalid()

    const parts = input.fragment.split(".")
    const shareId = parts[0]
    if (!Schema.is(id)(shareId)) return yield* new Missing()

    const { row, read } = yield* transact((call, resolve) =>
      Effect.gen(function*() {
        const row = yield* active(call, shareId)
        if (!row) return yield* new Missing()
        if (row.limit !== null && row.uses >= row.limit) {
          return yield* new Missing()
        }
        if (
          row.audience === "link"
            ? parts.length !== 2 || sha256Base64Url(parts[1]) !== row.tokenDigest
            : parts.length !== 1
        ) {
          return yield* new Missing()
        }

        if (row.passwordHash) yield* claimAttempt(call, row)

        return { row, read: yield* resource(row, resolve) }
      })
    )

    if (row.passwordHash) {
      const key = input.passphrase ? yield* hashPassword(input.passphrase, row.id) : undefined

      if (!key || !timingSafeEqual(key, Buffer.from(row.passwordHash, "hex"))) {
        yield* transact((call) => audit(call, "share.redeem", row.id, "deny"))

        return { denied: true as const }
      }
    }

    const fingerprint = yield* read
    if (fingerprint === undefined) return yield* new Missing()

    return yield* transact((call) => grant(call, row, fingerprint))
  }
)

/**
 * Resolves the viewer's session and checks that its share still permits access. An unknown or expired session, or
 * a share that no longer grants access, fails with `Unauthorized`: the share session is the caller's credential.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const sessionShare = Effect.fnUntraced(function*(call: Call, token: string) {
  const [session] = yield* call.tx.select().from(shareSessions)
    .where(and(eq(shareSessions.digest, sha256Base64Url(token)), gt(shareSessions.expiresAt, call.now)))
  if (!session) return yield* new Unauthorized()

  const row = yield* active(call, session.shareId)
  if (!row) return yield* new Unauthorized()

  return row
})

// Reads the session's share and its content. A document read runs after the transaction commits.
const opened = <E = never, R = never>(
  transact: Transact<E, R>,
  session: string,
  admit: (row: Share) => boolean
) =>
  Effect.flatMap(
    transact((call, resolve) =>
      Effect.gen(function*() {
        const row = yield* sessionShare(call, session)
        if (!admit(row)) return yield* new Forbidden()

        return { row, read: yield* resource(row, resolve) }
      })
    ),
    ({ row, read }) => Effect.map(read, (content) => ({ row, content }))
  )

const check = Effect.fnUntraced(function*<E = never, R = never>(transact: Transact<E, R>, session: string) {
  const { row, content } = yield* opened(transact, session, () => true)
  if (content === undefined) return yield* new Forbidden()

  if (row.resourceType === "file" && row.live) {
    return { valid: true as const, file: yield* Effect.orDie(decodeFile(content)) }
  }
  if (row.resourceType !== "document") return { valid: true as const }

  const view = yield* Effect.orDie(decodeDocument(content))
  return { valid: true as const, revision: view.revision }
})

const act = Effect.fnUntraced(
  function*<E = never, R = never>(transact: Transact<E, R>, input: typeof accessInput.Type) {
    const { row, content } = yield* opened(
      transact,
      input.session,
      (row) => row.actions.includes(input.action) && (row.resourceType === "text" || row.resourceType === "document")
    )
    if (content === undefined) return yield* new Forbidden()

    const viewed = input.action === "preview" || input.action === "download"

    if (row.resourceType === "document") {
      const view = yield* Effect.orDie(decodeDocument(content))
      if (viewed) return yield* transact((call) => Effect.as(audit(call, "share." + input.action, row.id), view))
      if (input.action !== "comment") return yield* new Forbidden()
      if (view.revision !== input.revision) return yield* new Conflict()
    } else if (input.action !== "upload") {
      if (viewed) yield* transact((call) => audit(call, "share." + input.action, row.id))
      return { content }
    }
    if (!input.content || (input.action === "comment" && !input.content.trim()) || input.content.includes("\0")) {
      return yield* new Invalid({ field: "content" })
    }
    const text = input.content

    return yield* transact((call) =>
      Effect.gen(function*() {
        // The lock keeps parallel uploads under the limit and refuses a share revoked since it was read.
        const [current] = yield* call.tx.select({ id: shares.id }).from(shares)
          .where(and(eq(shares.id, row.id), isNull(shares.revokedAt), gt(shares.expiresAt, call.now))).for("update")
        if (!current) return yield* new Unauthorized()

        const count = yield* call.tx.$count(shareUploads, eq(shareUploads.shareId, row.id))
        if (count >= 10) {
          return yield* new Forbidden()
        }

        const id = randomUUID()
        yield* call.tx.insert(shareUploads).values({
          id,
          shareId: row.id,
          content: text,
          revision: input.action === "comment" ? input.revision : null
        })
        yield* audit(call, "share." + input.action, row.id)
        return { id, uploaded: true as const }
      })
    )
  }
)

const access = Effect.fnUntraced(function*<E = never, R = never>(transact: Transact<E, R>, input: unknown) {
  if (Schema.is(checkInput)(input)) return yield* check(transact, input.session)
  if (!Schema.is(accessInput)(input)) return yield* new Invalid()

  return yield* act(transact, input)
})

/**
 * Checks, reads or adds to the share behind the share session `token`. A session that no longer resolves fails with
 * `Unauthorized`, and a share that refuses the action or whose source is gone with `Forbidden`. A document is read
 * from its app between two short transactions, so viewers of one share never wait on each other.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const accessShare = <E = never, R = never>(
  transact: Transact<E, R>,
  token: string,
  input: typeof ShareAccess.Type
) => access(transact, { ...input, session: token })

/**
 * Handles grant management, redemption and access to shared resources. Every step runs in the caller's transaction,
 * including document reads, so request paths call `createShare`, `redeemShare` and `accessShare` instead.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const sharing = Effect.fn("Sharing.dispatch")(
  function*(call: Call, op: string, input: unknown, resolve: Resolve) {
    const transact: Transact = (work) => work(call, resolve)

    switch (op) {
      case "share-create":
        return yield* createShare(transact, input)
      case "share-revoke":
        return yield* revokeShare(call, input)
      case "share-redeem":
        return yield* redeemShare(transact, input)
      case "share-access":
        return yield* access(transact, input)
      default:
        return yield* new Invalid({ field: "operation" })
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
