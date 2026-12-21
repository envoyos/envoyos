/**
 * Current authorization for storage reads and uploads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentGrant } from "@envoyos/api/Security"
import { withInstalled } from "@envoyos/applications/Registry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { appCookie, resolve } from "@envoyos/identity/Sessions"
import { Forbidden, Missing, QuotaExceeded, Unauthorized } from "@envoyos/sdk/Errors"
import { ObjectId } from "@envoyos/sdk/Identifiers"
import { sessionShare } from "@envoyos/sharing/shares/Access"
import type { Access } from "@envoyos/storage/Contract"
import { fingerprint, lookup } from "@envoyos/storage/Objects"
import { heldReservation } from "@envoyos/storage/uploads/Quota"
import { objects, uploads } from "@envoyos/storage/uploads/Schema"
import { and, count, desc, eq, isNull, or, sum } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"
import { HttpServerRequest } from "effect/http"

import { context, currentOwner } from "../../platform/http/Request.ts"
import { verifiedSession } from "../identity/BrowserSession.ts"

/**
 * Cookie identifying a redeemed resource grant.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const grantCookie = "__Host-resource"

/**
 * Cookie identifying a drop uploader.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const dropCookie = "__Host-uploader"

/**
 * Returns the current file fingerprint or the collection or drop ID for a grant.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const resourceVersion = Effect.fnUntraced(
  function*(tx: Transaction, app: string, id: string, type: string, now: number, live = false) {
    if (type === "drop" || type === "collection") return id
    if (!Schema.is(ObjectId)(id)) return undefined
    let object = id
    const [account] = yield* tx.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))
    if (!account) return undefined
    if (live) {
      const [anchor] = yield* tx.select({ root: objects.rootId }).from(objects).where(
        and(eq(objects.id, id), eq(objects.app, app), eq(objects.owner, account.id))
      )
      if (!anchor) return undefined
      // Never resurrect an older version after deleting the head.
      const [head] = yield* tx.select({ id: objects.id }).from(objects).where(
        and(eq(objects.rootId, anchor.root), eq(objects.app, app), eq(objects.owner, account.id))
      ).orderBy(desc(objects.version)).limit(1)
      if (!head) return undefined
      object = head.id
    }
    const row = yield* lookup(tx, { app, owner: account.id }, object, now)
    return row ? fingerprint(row) : undefined
  }
)

/**
 * The storage scope of the owner that `OwnerSession` admitted. Each check resolves the session again inside the
 * caller's transaction, so a session revoked during a long upload stops it before anything commits.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ownerAccess = Effect.fnUntraced(function*(apps: ReadonlyArray<string>, app: string) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const actor = yield* currentOwner

  const check: Access["check"] = Effect.fnUntraced(function*(tx) {
    const inRequest = yield* context(tx, request, apps)
    const current = yield* inRequest(verifiedSession(request, app))
    if (current.actor.id !== actor.id || current.actor.kind !== "owner") return yield* new Unauthorized()
  })

  return { app, owner: actor.id, principal: actor.id, check } satisfies Access
})

/**
 * The storage scope that the redeemed share in `CurrentGrant` allows for `action`, checked again in every
 * transaction. An object or collection outside the grant answers `Missing`, so a share never reveals what else
 * exists. An action the grant does not include answers `Forbidden`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const shareAccess = Effect.fnUntraced(
  function*(
    apps: ReadonlyArray<string>,
    action: "upload" | "preview" | "download" | "collection",
    target?: string
  ) {
    const db = yield* Database
    const request = yield* HttpServerRequest.HttpServerRequest
    const { token } = yield* CurrentGrant

    const resolveScope = Effect.fnUntraced(function*(tx: Transaction) {
      const inRequest = yield* context(tx, request, apps)
      const session = yield* inRequest(resolve(request.cookies[appCookie("share")], "share", request.headers.host))
      const grant = yield* inRequest(
        withInstalled(sessionShare(Redacted.value(token))).pipe(Effect.provideService(CurrentActor, session?.actor))
      )
      const now = yield* inRequest(RequestContext.useSync((current) => current.now))
      const [account] = yield* tx.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))
      if (!account) return yield* new Missing()

      const scope = { app: grant.app, owner: account.id }
      if (action === "collection") {
        if (grant.resourceType !== "collection" || grant.resourceId !== target) return yield* new Missing()

        return { ...scope, grant, principal: grant.id }
      }

      if (!grant.actions.includes(action)) return yield* new Forbidden()

      if (action === "upload") {
        const uploader = request.cookies[dropCookie]
        if (!uploader || grant.resourceType !== "drop" || !request.headers["x-share"]) return yield* new Forbidden()

        return { ...scope, grant, principal: sha256Base64Url(grant.id + ":" + uploader) }
      }

      const file = Schema.is(ObjectId)(target) ? yield* lookup(tx, scope, target, now) : undefined
      if (!file) return yield* new Missing()

      const covered = grant.resourceType === "collection"
        ? file.collectionId === grant.resourceId
        : grant.resourceType === "file" &&
          (grant.live
            ? (yield* resourceVersion(tx, grant.app, grant.resourceId, "file", now, true)) === fingerprint(file)
            : target === grant.resourceId && sha256Base64Url(fingerprint(file)) === grant.version)
      if (!covered) return yield* new Missing()

      return { ...scope, grant, principal: grant.id }
    })

    const initial = yield* db.transaction(resolveScope)
    const check: Access["check"] = Effect.fnUntraced(function*(tx, mode, bytes) {
      const current = yield* resolveScope(tx)
      if (current.principal !== initial.principal || current.owner !== initial.owner || current.app !== initial.app) {
        return yield* new Forbidden()
      }

      const grant = current.grant
      if (grant.resourceType === "drop" && mode === "reserve") {
        const now = yield* Clock.currentTimeMillis
        const [totals] = yield* tx.select({ files: count(), bytes: sum(uploads.bytes) }).from(uploads).where(
          and(eq(uploads.dropId, grant.id), or(eq(uploads.state, "completed"), heldReservation(now)))
        )
        if (totals.files >= grant.maxFiles || Number(totals.bytes) + bytes > grant.maxBytes) {
          return yield* new QuotaExceeded()
        }
      }
    })

    return {
      app: initial.app,
      owner: initial.owner,
      principal: initial.principal,
      check,
      ...(initial.grant.resourceType === "drop" ? { dropId: initial.grant.id } : {})
    } satisfies Access
  }
)
