/**
 * The resolver and transaction contracts every share operation runs through, and the checks that decide whether a
 * stored share still grants access to its current resource.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { outside } from "@envoyos/database/Isolation"
import { guestActive } from "@envoyos/identity/access/index"
import { CurrentActor, RequestContext, type RequestServices } from "@envoyos/identity/Contract"
import { DocumentDescriptor, DocumentView, type ShareAction, SharedFile } from "@envoyos/protocol/Sharing"
import { Malformed } from "@envoyos/sdk/Errors"
import { ShareId } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, isNull } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect, Schema } from "effect"
import { argon2 } from "node:crypto"

import { shares } from "../Schema.ts"

/**
 * A stored share row.
 * @internal
 */
export type Share = typeof shares.$inferSelect

/**
 * Decodes the JSON file view a storage resolver returns.
 * @internal
 */
export const decodeFile = Schema.decodeUnknownEffect(Schema.fromJsonString(SharedFile))

/**
 * Decodes the JSON document view an app returns and refuses unknown fields.
 * @internal
 */
export const decodeDocument = Schema.decodeUnknownEffect(Schema.fromJsonString(DocumentView), {
  onExcessProperty: "error"
})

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
 * Runs `work` in its own short transaction for the current request, with a resolver bound to that transaction, and
 * provides the transaction, the caller and the request context to it. Creation, redemption and access call it once to
 * read and decide and again to write. Document reads and passphrase hashes run between the calls, so no transaction
 * or share lock waits on them.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Transact<E = never, R = never> = <A, E2, R2>(
  work: (resolve: Resolve) => Effect.Effect<A, E2, R2>
) => Effect.Effect<A, E | E2, R | Exclude<R2, RequestServices>>

/**
 * How long a share session lasts without use, and the most it can last after redemption. Each access slides the
 * session by `sessionIdle`, never past `sessionLifetime` from redemption or the share's own expiry.
 *
 * @internal
 */
export const sessionIdle = 15 * 60_000

/** @internal */
export const sessionLifetime = 12 * 60 * 60_000

/**
 * Derives the 32-byte Argon2id hash of a share passphrase outside any database transaction.
 * @internal
 */
export const hashPassword = (message: string, nonce: string) =>
  Effect.callback<Buffer>((resume) => {
    argon2("argon2id", { message, nonce, tagLength: 32, memory: 19456, passes: 2, parallelism: 1 }, (error, key) => {
      resume(error ? Effect.die(error) : Effect.succeed(key))
    })
  }).pipe(outside("share.derive"))

/**
 * The share that still grants access, or `undefined`. Each caller names its own refusal. It takes no row lock: a
 * write that depends on the share fences its own update.
 *
 * @internal
 */
export const active = Effect.fnUntraced(function*(id: string) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now, installed, apps } = yield* RequestContext

  if (!Schema.is(ShareId)(id)) return undefined

  const [row] = yield* tx.select().from(shares)
    .where(and(eq(shares.id, id), isNull(shares.revokedAt), gt(shares.expiresAt, now)))
  if (!row) return undefined

  if (row.installationRevision !== null) {
    const client = installed?.find((entry) => entry.id === row.app)
    const capability = row.resourceType === "document" ? "sharing.documents" : "storage.objects.share"

    if (
      !client || client.restoring || client.revision !== row.installationRevision || !client.grants.includes(capability)
    ) return undefined
  } else if (!apps.includes(row.app)) return undefined

  if (row.audience === "guest") {
    if (actor?.kind !== "guest" || actor.id !== row.guestId || !(yield* guestActive(actor.id))) {
      return undefined
    }
  }

  return row
})

/**
 * Builds the document descriptor a share grants, from the stored row or the creation request.
 * @internal
 */
export const describe = (row: {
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

/**
 * Binds grants to the exact renderer contract. An incompatible change requires a new owner review.
 *
 * @internal
 */
export const documentVersion = (descriptor: typeof DocumentDescriptor.Type, snapshot: string | null) =>
  sha256Base64Url(JSON.stringify([descriptor, snapshot]))

/**
 * Reads a stored resource in the caller's transaction. A document is read from its app, so this returns that read
 * for the caller to run after commit. The read yields `undefined` once the source is gone or no longer matches what
 * the owner shared.
 *
 * @internal
 */
export const resource = Effect.fnUntraced(function*(row: Share, resolve: Resolve) {
  if (row.resourceType !== "document") {
    const current = yield* resolve(row.app, row.resourceId, row.actions, row.resourceType, row.live)
    const matches = current !== undefined && (row.live || sha256Base64Url(current) === row.version)

    return Effect.succeed(matches ? current : undefined)
  }

  // A stored row decoded when it was created, so a failure here means the row was changed outside this module.
  const document = yield* describe(row).pipe(Effect.mapError(() => new Malformed()))
  if (documentVersion(document, row.snapshot) !== row.version) return Effect.succeed(undefined)

  // Even a frozen publication needs a successful source check after deletion or app disable.
  return Effect.map(
    resolve(row.app, row.resourceId, row.actions, row.resourceType, row.live, document),
    (current) => current === undefined ? undefined : row.live ? current : row.snapshot ?? undefined
  )
})
