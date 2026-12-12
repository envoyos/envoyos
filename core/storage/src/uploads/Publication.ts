/**
 * Publication of verified uploads and owner-scoped content reuse.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { denied } from "@envoyos/identity/Contract"
import { and, eq, isNull } from "drizzle-orm"
import { Clock, Config, Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { type Access, event } from "../Contract.ts"
import { lockQuota } from "./Quota.ts"
import { blobs, objects, type Upload, uploads } from "./Schema.ts"

const temporaryTtl = Config.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 365 * 86_400_000 })),
  "ENVOYOS_STORAGE_TEMPORARY_TTL_MS"
).pipe(Config.withDefault(86_400_000))

/**
 * Validates the previous object and determines the root and next version.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const ancestry = Effect.fnUntraced(function*(tx: Transaction, row: Upload, now: number) {
  const parentId = row.previousId ?? row.sourceId
  if (!parentId) return { rootId: row.objectId, version: 1 }

  const [parent] = yield* tx.select().from(objects).where(and(
    eq(objects.id, parentId),
    eq(objects.app, row.app),
    eq(objects.owner, row.owner),
    isNull(objects.deletedAt)
  )).for("update")
  if (!parent || (parent.expiresAt !== null && parent.expiresAt <= now)) return yield* denied

  if (row.sourceId) return { rootId: row.objectId, version: 1 }

  const [newer] = yield* tx.select({ id: objects.id }).from(objects).where(and(
    eq(objects.rootId, parent.rootId),
    eq(objects.version, parent.version + 1)
  ))
  if (newer) return yield* denied

  return { rootId: parent.rootId, version: parent.version + 1 }
})

/**
 * Publishes verified content under the caller's access and quota checks.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const publish = Effect.fnUntraced(function*(access: Access, row: Upload, key: string) {
  const db = yield* Database
  const {
    app,
    owner,
    bytes,
    sha256,
    objectId,
    location,
    name,
    mediaType,
    sourceId,
    previousId,
    variant,
    collectionId
  } = row

  return yield* db.transaction((tx) => Effect.gen(function*() {
    yield* lockQuota(tx, app, owner)

    const [current] = yield* tx.select().from(uploads).where(eq(uploads.id, row.id)).for("update")
    if (current.state === "completed") return

    const now = yield* Clock.currentTimeMillis
    if (current.state !== "pending" || current.candidateKey !== key || current.expiresAt <= now) return yield* denied

    yield* access.check(tx, "complete", bytes)
    const lineage = yield* ancestry(tx, row, now)
    const [existing] = yield* tx.select().from(blobs).where(and(
      eq(blobs.app, app),
      eq(blobs.owner, owner),
      eq(blobs.sha256, sha256),
      eq(blobs.bytes, bytes),
      isNull(blobs.deletedAt)
    )).for("update")

    const blobId = existing?.id ?? randomUUID()
    if (!existing) {
      yield* tx.insert(blobs).values({ id: blobId, app, owner, bytes, sha256, location, key, createdAt: now })
    }

    const expiresAt = row.temporary ? now + (yield* temporaryTtl) : null
    yield* tx.insert(objects).values({
      id: objectId,
      app,
      owner,
      blobId,
      bytes,
      sha256,
      name,
      mediaType,
      sourceId,
      previousId,
      variant,
      collectionId,
      ...lineage,
      createdAt: now,
      expiresAt
    })
    yield* tx.update(uploads).set({ state: "completed", candidateKey: existing ? key : null }).where(
      eq(uploads.id, row.id)
    )
    yield* event(tx, app, owner, "storage.object.created", objectId, now)
  }))
})
