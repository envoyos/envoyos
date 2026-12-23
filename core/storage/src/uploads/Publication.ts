/**
 * Publication of verified uploads and owner-scoped content reuse.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { blocked } from "@envoyos/database/Capabilities"
import { Database, type Transaction } from "@envoyos/database/Database"
import { Conflict, Forbidden, Missing } from "@envoyos/sdk/Errors"
import { ObjectId, type PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, eq, isNull } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { type Access, UploadError } from "../Contract.ts"
import { StorageProvider } from "../provider/StorageProvider.ts"
import { StorageConfig } from "../StorageConfig.ts"
import { checkCollection } from "./Collections.ts"
import { fits, lockQuota } from "./Quota.ts"
import { blobs, objects, type Upload, uploads } from "./Schema.ts"

/**
 * Validates the previous object and determines the root and next version. A missing or expired parent answers
 * `Missing`. A parent that already has a newer version answers `Conflict`.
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
  if (!parent || (parent.expiresAt !== null && parent.expiresAt <= now)) return yield* new Missing()

  if (row.sourceId) return { rootId: row.objectId, version: 1 }

  const [newer] = yield* tx.select({ id: objects.id }).from(objects).where(and(
    eq(objects.rootId, parent.rootId),
    eq(objects.version, parent.version + 1)
  ))
  if (newer) return yield* new Conflict()

  return { rootId: parent.rootId, version: parent.version + 1 }
})

/**
 * Owner-only output of a configured upload processor.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Derivative = {
  readonly variant: "auto-preview" | "auto-ocr"
  readonly body: Uint8Array
}

type File = Pick<
  Upload,
  "objectId" | "bytes" | "sha256" | "name" | "mediaType" | "sourceId" | "previousId" | "variant" | "collectionId"
>

/**
 * The live blob of `app` and `owner` that already holds this content, locked `FOR UPDATE`, or a new blob at
 * `location` and `key`. `reused` is true when the content was already stored, so the caller removes its own copy.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const blobFor = Effect.fnUntraced(function*(
  tx: Transaction,
  blob: {
    readonly app: string
    readonly owner: PrincipalId
    readonly bytes: number
    readonly sha256: string
    readonly location: string
    readonly key: string
    readonly now: number
  }
) {
  const { app, owner, bytes, sha256, location, key, now } = blob

  const [existing] = yield* tx.select({ id: blobs.id }).from(blobs).where(and(
    eq(blobs.app, app),
    eq(blobs.owner, owner),
    eq(blobs.sha256, sha256),
    eq(blobs.bytes, bytes),
    isNull(blobs.deletedAt)
  )).for("update")
  if (existing) return { id: existing.id, reused: true }

  const id = randomUUID()
  yield* tx.insert(blobs).values({ id, app, owner, bytes, sha256, location, key, createdAt: now })

  return { id, reused: false }
})

/**
 * Publish the original and derived files atomically. The existing orphan sweep
 * handles interruptions and uncertain commits after staging the physical bytes.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const publish = Effect.fnUntraced(
  function*(access: Access, row: Upload, key: string, outputs: ReadonlyArray<Derivative>) {
    const db = yield* Database
    const provider = yield* StorageProvider
    const { app, owner, location } = row

    const staged = yield* Effect.forEach(outputs, ({ variant, body }) => Effect.gen(function*() {
      const preview = variant === "auto-preview"
      const path = app + "/objects/" + randomUUID()
      const sha256 = sha256Hex(body)
      yield* provider.put(location, path, body)
      const verified = yield* provider.verify(location, path)
      if (verified.size !== body.length || verified.sha256 !== sha256) {
        return yield* new UploadError({ reason: "Integrity" })
      }

      return {
        path,
        objectId: ObjectId.make(randomUUID()),
        bytes: body.length,
        sha256,
        name: row.name.slice(0, 240) + (preview ? ".preview.png" : ".ocr.txt"),
        mediaType: preview ? "image/png" : "text/plain",
        sourceId: row.objectId,
        previousId: null,
        variant,
        collectionId: null
      }
    }))

    const unused = yield* db.transaction((tx) => Effect.gen(function*() {
      const limit = yield* lockQuota(tx, app, owner)
      if (yield* blocked(tx, "storage", [app])) return yield* new Forbidden()
      const [current] = yield* tx.select().from(uploads).where(eq(uploads.id, row.id)).for("update")
      if (current.state === "completed") return staged.map((file) => file.path)

      const now = yield* Clock.currentTimeMillis
      if (current.state !== "pending" || current.candidateKey !== key || current.expiresAt <= now) {
        return yield* new Conflict()
      }

      yield* access.check(tx, "complete", row.bytes)
      const lineage = yield* ancestry(tx, row, now)
      if (staged.length) {
        const additional = staged.reduce((sum, file) => sum + file.bytes, 0)
        if (!(yield* fits(tx, app, owner, limit, additional))) {
          return yield* new UploadError({ reason: "QuotaExceeded" })
        }
      }

      const retention = yield* checkCollection(tx, row, row.mediaType, 0)
      const lifetime = Math.min(row.temporary ? (yield* StorageConfig).temporaryTtlMs : Infinity, retention || Infinity)
      const expiresAt = Number.isFinite(lifetime) ? now + lifetime : null
      const insert = Effect.fnUntraced(function*(file: File, path: string, version: typeof lineage) {
        const { bytes, sha256, objectId, name, mediaType, sourceId, previousId, variant, collectionId } = file
        const { id: blobId, reused } = yield* blobFor(tx, { app, owner, bytes, sha256, location, key: path, now })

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
          ...version,
          createdAt: now,
          expiresAt
        })

        return reused
      })

      const reused = yield* insert(row, key, lineage)
      const duplicates: Array<string> = []
      for (const file of staged) {
        if (yield* insert(file, file.path, { rootId: file.objectId, version: 1 })) duplicates.push(file.path)
      }

      yield* tx.update(uploads).set({ state: "completed", candidateKey: reused ? key : null }).where(
        eq(uploads.id, row.id)
      )

      return duplicates
    })).pipe(
      Effect.tapErrorTag(
        ["UploadError", "Unauthorized"],
        () => Effect.forEach(staged, ({ path }) => provider.remove(location, path), { discard: true })
      )
    )

    yield* Effect.forEach(unused, (path) => provider.remove(location, path), { discard: true })
  }
)
