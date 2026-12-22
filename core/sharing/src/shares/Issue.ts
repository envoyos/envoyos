/**
 * Owner publication and revocation of share grants.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { CurrentTransaction } from "@envoyos/database/Database"
import { guestActive } from "@envoyos/identity/access/index"
import { audit, CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { ShareOptions, ShareTarget } from "@envoyos/protocol/Sharing"
import {
  Conflict,
  Forbidden,
  FreshSignInRequired,
  Invalid,
  Malformed,
  Missing,
  Unauthorized
} from "@envoyos/sdk/Errors"
import { ShareId } from "@envoyos/sdk/Identifiers"
import { and, eq, isNull } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { shares } from "../Schema.ts"
import { decodeDocument, describe, documentVersion, hashPassword, type Transact } from "./Resolution.ts"

/**
 * Creates an owner's share of a resource after validating its options against the request. Only a verified backend
 * can supply an installation binding in `source`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const createShare = Effect.fnUntraced(
  function*<E = never, R = never>(transact: Transact<E, R>, input: unknown, source?: {
    installationRevision: number
    resourceName: string
    revision?: string
  }) {
    const plan = yield* transact((resolve) =>
      Effect.gen(function*() {
        const actor = yield* CurrentActor
        const { apps, now } = yield* RequestContext

        if (!actor) return yield* new Unauthorized()
        if (actor.kind !== "owner") {
          return yield* new Forbidden()
        }
        if (!Schema.is(ShareOptions)(input)) return yield* new Invalid()

        const { app, resourceId, audience, actions, expiresAt, limit, passphrase, guestId } = input

        if (!apps.includes(app)) return yield* new Missing()
        if (expiresAt <= now) return yield* new Invalid({ field: "expiresAt" })
        if (new Set(actions).size !== actions.length) return yield* new Invalid({ field: "actions" })
        if (audience === "public" && !input.confirm) return yield* new Invalid({ field: "confirm" })
        if (audience === "public" && !actor.fresh) return yield* new FreshSignInRequired()
        if (audience !== "link" && passphrase !== undefined) return yield* new Invalid({ field: "passphrase" })
        if ((audience === "guest") !== (guestId !== undefined)) return yield* new Invalid({ field: "guestId" })
        if (guestId && !(yield* guestActive(guestId))) return yield* new Missing()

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
      const view = yield* decodeDocument(message).pipe(Effect.mapError(() => new Malformed()))
      if (view.revision !== descriptor.revision) return yield* new Conflict()
    }

    const id = ShareId.make(randomUUID())
    const token = options.audience === "link" ? opaqueToken() : undefined
    const passwordHash = options.passphrase ? (yield* hashPassword(options.passphrase, id)).toString("hex") : null
    const snapshot = descriptor && !options.live ? message : null

    return yield* transact(() =>
      Effect.gen(function*() {
        const tx = yield* CurrentTransaction
        const { now } = yield* RequestContext
        yield* tx.insert(shares).values({
          id,
          createdAt: now,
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
        yield* audit(options.audience === "public" ? "share.publish" : "share.create", id)

        if (options.indexPublic) yield* audit("share.index", id)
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
export const revokeShare = Effect.fnUntraced(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()
  if (!Schema.is(ShareTarget)(input)) return yield* new Invalid()

  const [revoked] = yield* tx.update(shares).set({
    revokedAt: now,
    snapshot: null,
    tokenDigest: null,
    passwordHash: null
  })
    .where(and(eq(shares.id, input.id), isNull(shares.revokedAt))).returning({ audience: shares.audience })
  if (!revoked) return yield* new Missing()

  yield* audit(revoked.audience === "public" ? "share.unpublish" : "share.revoke", input.id)
  return { id: input.id, revoked: true }
})
