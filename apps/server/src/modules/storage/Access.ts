/**
 * Current authorization for storage reads and uploads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { listActive } from "@envoyos/applications/Registry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { denied } from "@envoyos/identity/Contract"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { appCookie, resolve } from "@envoyos/identity/Sessions"
import { sessionShare } from "@envoyos/sharing/Shares"
import type { Access } from "@envoyos/storage/Contract"
import { fingerprint, lookup } from "@envoyos/storage/Objects"
import { heldReservation } from "@envoyos/storage/uploads/Quota"
import { objects, uploads } from "@envoyos/storage/uploads/Schema"
import { and, count, desc, eq, isNull, or, sum } from "drizzle-orm"
import { Clock, Effect } from "effect"
import type { HttpServerRequest } from "effect/http"

import { appSession, context } from "../identity/BrowserSession.ts"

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
type Request = HttpServerRequest.HttpServerRequest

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
      id = head.id
    }
    const row = yield* lookup(tx, { app, owner: account.id }, id, now)
    return row ? fingerprint(row) : undefined
  }
)

/**
 * Resolves access and supplies a fresh authorization check for the requested operation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const authorize = Effect.fnUntraced(
  function*(
    request: Request,
    apps: ReadonlyArray<string>,
    app: string | undefined,
    action: "upload" | "preview" | "download" | "manage" | "collection",
    target?: string
  ) {
    const db = yield* Database
    const resolveScope = Effect.fnUntraced(function*(tx: Transaction) {
      const call = yield* context(tx, request, apps)
      if (app) {
        const { actor } = yield* appSession(call, request, app)
        if (actor.kind !== "owner") return yield* denied
        return { app, owner: actor.id, principal: actor.id, grant: undefined }
      }

      if (action === "manage" || request.method === "POST" && request.headers.origin !== call.origin) {
        return yield* denied
      }
      const token = request.headers["x-share"] ?? request.cookies[grantCookie]
      if (!token) return yield* denied
      const session = yield* resolve(call, request.cookies[appCookie("share")], "share", request.headers.host)
      const grant = yield* sessionShare({ ...call, actor: session?.actor, installed: yield* listActive(call) }, token)
      const [account] = yield* tx.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))
      if (!account) return yield* denied
      const scope = { app: grant.app, owner: account.id }
      if (action === "collection") {
        if (grant.resourceType !== "collection" || grant.resourceId !== target) return yield* denied
      } else if (!grant.actions.includes(action)) return yield* denied
      else if (action === "upload") {
        const uploader = request.cookies[dropCookie]
        if (!uploader || grant.resourceType !== "drop" || !request.headers["x-share"]) return yield* denied
        return { ...scope, grant, principal: sha256Base64Url(grant.id + ":" + uploader) }
      } else {
        if (!target) return yield* denied
        const file = yield* lookup(tx, scope, target, call.now)
        if (!file) return yield* denied
        if (
          grant.resourceType === "collection"
            ? file.collectionId !== grant.resourceId
            : grant.resourceType !== "file" ||
              (grant.live
                ? (yield* resourceVersion(tx, grant.app, grant.resourceId, "file", call.now, true)) !==
                  fingerprint(file)
                : target !== grant.resourceId || sha256Base64Url(fingerprint(file)) !== grant.version)
        ) return yield* denied
      }
      return { ...scope, grant, principal: grant.id }
    })

    const initial = yield* db.transaction(resolveScope)
    const check: Access["check"] = Effect.fnUntraced(function*(tx, mode, bytes) {
      const current = yield* resolveScope(tx)
      if (current.principal !== initial.principal || current.owner !== initial.owner || current.app !== initial.app) {
        return yield* denied
      }
      const grant = current.grant
      if (grant?.resourceType === "drop" && mode === "reserve") {
        const now = yield* Clock.currentTimeMillis
        const [totals] = yield* tx.select({ files: count(), bytes: sum(uploads.bytes) }).from(uploads).where(
          and(eq(uploads.dropId, grant.id), or(eq(uploads.state, "completed"), heldReservation(now)))
        )
        if (totals.files >= grant.maxFiles || Number(totals.bytes) + bytes > grant.maxBytes) return yield* denied
      }
    })
    return {
      app: initial.app,
      owner: initial.owner,
      principal: initial.principal,
      check,
      ...(initial.grant?.resourceType === "drop" ? { dropId: initial.grant.id } : {})
    } satisfies Access
  }
)
