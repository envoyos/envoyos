/**
 * Read-only verification of a restored database against its managed external files.
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, eq, gt, isNotNull, isNull, ne, or } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { StorageProvider } from "../provider/StorageProvider.ts"
import { blobs, objects } from "../uploads/Schema.ts"

class VerificationError extends Schema.TaggedError<VerificationError>()("VerificationError", {
  reason: Schema.Literals(["Metadata", "Missing", "Unavailable", "Invalid", "Denied", "Length", "Checksum"]),
  blob: Schema.String
}) {}

/**
 * Stream each physical blob once. Run before enabling writers on a restored installation.
 * @category operations
 * @stability unstable
 * @since 0.0.1
 */
export const verifyFiles = Effect.fn("Storage.verifyFiles")(function*(app?: string) {
  const db = yield* Database
  const provider = yield* StorageProvider
  const [broken] = yield* db.select({ blob: objects.blobId }).from(objects).leftJoin(
    blobs,
    eq(blobs.id, objects.blobId)
  ).where(and(
    app ? eq(objects.app, app) : undefined,
    isNull(objects.deletedAt),
    or(
      isNull(blobs.id),
      isNotNull(blobs.deletedAt),
      isNotNull(blobs.reclaimedAt),
      ne(blobs.owner, objects.owner),
      ne(blobs.app, objects.app),
      ne(blobs.sha256, objects.sha256),
      ne(blobs.bytes, objects.bytes)
    )
  )).limit(1)
  if (broken) return yield* new VerificationError({ reason: "Metadata", blob: broken.blob })
  let cursor: string | undefined
  let verified = 0
  let bytes = 0
  while (true) {
    const batch = yield* db.select().from(blobs).where(and(
      app ? eq(blobs.app, app) : undefined,
      isNull(blobs.deletedAt),
      cursor ? gt(blobs.id, cursor) : undefined
    )).orderBy(blobs.id).limit(128)
    for (const row of batch) {
      const blob = row.id
      if (row.reclaimedAt !== null) return yield* new VerificationError({ reason: "Metadata", blob })
      const result = yield* provider.verify(row.location, row.key).pipe(
        // A read never reports `Exists`. Keep the verification vocabulary closed anyway.
        Effect.mapError((error) =>
          new VerificationError({ reason: error.reason === "Exists" ? "Unavailable" : error.reason, blob })
        )
      )
      if (result.size !== row.bytes) return yield* new VerificationError({ reason: "Length", blob })
      if (result.sha256 !== row.sha256) return yield* new VerificationError({ reason: "Checksum", blob })
      verified++
      bytes += result.size
      cursor = blob
    }
    if (batch.length < 128) return { verified, bytes }
  }
})
