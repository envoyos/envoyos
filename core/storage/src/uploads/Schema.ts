/**
 * File versions, physical blobs, upload reservations and quotas.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { byteCount, durationMillis, epochMillis, oneOf } from "@envoyos/database/Columns"
import type { ObjectId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { Job } from "@envoyos/sdk/Processing"
import { sql } from "drizzle-orm"
import { boolean, foreignKey, index, integer, pgSchema, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

/**
 * PostgreSQL namespace for file metadata, upload reservations and maintenance records.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const storage = pgSchema("storage")

/**
 * The lifecycle of an upload reservation. Only `pending` and `completed` hold the idempotency key.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const uploadStates = ["pending", "completed", "failed", "expired", "aborted"] as const

/**
 * The lifecycle of a processing job. `retry` waits for the next attempt, `rejected` is final.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const processingStates = ["running", "completed", "retry", "rejected"] as const

const scope = () => ({ app: text().notNull(), owner: uuid().notNull().$type<PrincipalId>() })
const content = () => ({
  bytes: byteCount().notNull(),
  sha256: text().notNull()
})

const descriptors = () => ({
  name: text().notNull(),
  mediaType: text("media_type").notNull(),
  previousId: uuid("previous_id").$type<ObjectId>(),
  sourceId: uuid("source_id").$type<ObjectId>(),
  variant: text(),
  // No foreign key: the ID is derived from the installation and resource kind. A `collections` row exists only
  // when the app configures limits for it.
  collectionId: uuid("collection_id")
})

/**
 * Byte limit and stored bytes per app and owner. A `null` limit means the configured default, `STORAGE_QUOTA_BYTES`.
 * The `storage.track_object_usage` and `storage.track_native_usage` triggers keep `storedBytes` equal to the bytes of
 * objects not deleted plus native objects whose write finished, on every path that writes them, restore included.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const quotas = storage.table("quotas", {
  ...scope(),
  limitBytes: byteCount("limit_bytes"),
  storedBytes: byteCount("stored_bytes").notNull().default(0)
}, (r) => [primaryKey({ columns: [r.app, r.owner] })])

/**
 * Physical copies shared by objects with matching content within an owner and app.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const blobs = storage.table("blobs", {
  id: uuid().primaryKey(),
  ...scope(),
  ...content(),
  location: text().notNull(),
  key: text().notNull(),
  createdAt: epochMillis("created_at").notNull(),
  reclaimedAt: epochMillis("reclaimed_at"),
  deletedAt: epochMillis("deleted_at")
}, (r) => [
  uniqueIndex("blob_content").on(r.app, r.owner, r.sha256, r.bytes).where(sql`${r.deletedAt} is null`),
  uniqueIndex("blob_location").on(r.location, r.key),
  // Serve `storage.reclaimBlobs` and the blob half of `storage.purgeRows`.
  index("blob_reclaim").on(r.deletedAt).where(sql`${r.reclaimedAt} is null and ${r.deletedAt} is not null`),
  index("blob_purge").on(r.reclaimedAt).where(sql`${r.reclaimedAt} is not null`)
])

/**
 * Logical files, versions and derivatives referencing stored blobs.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const objects = storage.table("objects", {
  id: uuid().primaryKey().$type<ObjectId>(),
  ...scope(),
  ...content(),
  ...descriptors(),
  blobId: uuid("blob_id").notNull().references(() => blobs.id),
  rootId: uuid("root_id").notNull().$type<ObjectId>(),
  version: integer().notNull(),
  createdAt: epochMillis("created_at").notNull(),
  expiresAt: epochMillis("expires_at"),
  deletedAt: epochMillis("deleted_at")
}, (r) => [
  foreignKey({ columns: [r.sourceId], foreignColumns: [r.id] }).onDelete("cascade"),
  // Purging an old version keeps the later versions valid.
  foreignKey({ columns: [r.previousId], foreignColumns: [r.id] }).onDelete("set null"),
  index("objects_previous_id").on(r.previousId),
  uniqueIndex("object_version").on(r.rootId, r.version),
  index("object_usage").on(r.app, r.owner, r.deletedAt),
  // Serves expired temporaries: their deletion and their exclusion from quota usage.
  index("object_expiry").on(r.expiresAt).where(sql`${r.deletedAt} is null and ${r.expiresAt} is not null`),
  // Serves the file half of `storage.purgeRows`.
  index("object_purge").on(r.deletedAt).where(sql`${r.deletedAt} is not null`),
  index("object_blob").on(r.blobId),
  index("object_derivatives").on(r.sourceId, r.variant),
  index("object_collection").on(r.collectionId),
  // Serves `storage.objects.list`, which pages a collection by `(created_at desc, id)`.
  index("object_page").on(r.collectionId, r.createdAt.desc(), r.id).where(sql`${r.deletedAt} is null`)
])

/**
 * Resumable upload reservations and their publication or cleanup state.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const uploads = storage.table("uploads", {
  id: uuid().primaryKey(),
  ...scope(),
  ...content(),
  // No foreign keys on the descriptors: publication checks the previous version and the source.
  ...descriptors(),
  // No foreign key: the ID is allocated before publication creates the object.
  objectId: uuid("object_id").notNull().unique().$type<ObjectId>(),
  principal: text().notNull(),
  // No foreign key: the drop share belongs to sharing, which storage does not depend on.
  dropId: uuid("drop_id"),
  keyDigest: text("key_digest").notNull(),
  requestDigest: text("request_digest").notNull(),
  temporary: boolean().notNull(),
  location: text().notNull(),
  key: text().notNull(),
  providerId: text("provider_id"),
  candidateKey: text("candidate_key"),
  partSize: byteCount("part_size").notNull(),
  createdAt: epochMillis("created_at").notNull(),
  expiresAt: epochMillis("expires_at").notNull(),
  state: text({ enum: uploadStates }).notNull(),
  cleanedAt: epochMillis("cleaned_at")
}, (r) => [
  // A terminal failure releases the key, so a client can retry with it.
  uniqueIndex("upload_retry").on(r.app, r.owner, r.principal, r.keyDigest).where(
    sql`${r.state} in ('pending', 'completed')`
  ),
  index("upload_expiry").on(r.state, r.expiresAt),
  // Serves `storage.expireUploads`: pending uploads and terminal uploads whose provider cleanup has not finished.
  index("upload_cleanup").on(r.expiresAt).where(sql`${r.cleanedAt} is null`),
  // Serves the reservation sum in quota usage, which reads only pending uploads.
  index("upload_held").on(r.app, r.owner).where(sql`${r.state} = 'pending'`),
  index("upload_drop").on(r.dropId, r.state),
  uniqueIndex("upload_location").on(r.location, r.key),
  index("upload_candidate").on(r.candidateKey),
  oneOf("uploads_state", r.state, uploadStates)
])

/**
 * A persisted reservation with the information needed to resume or clean up an upload.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Upload = typeof uploads.$inferSelect

/**
 * The lifecycle of a native object. `pending` holds its bytes as reserved while the provider write runs, and
 * `deleting` still counts as stored until the provider removal finishes.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const nativeStates = ["pending", "live", "deleting"] as const

/**
 * Native product keys share the same byte limit as managed uploads. `revision` changes on every reservation and
 * removal, so a provider call that finishes late cannot settle a newer state. `reservedAt` is the start of the latest
 * reservation, so a `pending` row left by a crashed write can be found and released.
 *
 * @category schemas
 * @stability experimental
 * @since 0.0.1
 */
export const nativeObjects = storage.table("native_objects", {
  ...scope(),
  key: text().notNull(),
  bytes: byteCount().notNull(),
  state: text({ enum: nativeStates }).notNull().default("live"),
  revision: uuid().notNull().defaultRandom(),
  reservedAt: epochMillis("reserved_at").notNull()
}, (r) => [
  primaryKey({ columns: [r.app, r.owner, r.key] }),
  index("native_pending").on(r.reservedAt).where(sql`${r.state} = 'pending'`),
  oneOf("native_objects_state", r.state, nativeStates)
])

/**
 * Limits on the collection shared by an installation's resource kind.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const collections = storage.table("collections", {
  ...scope(),
  id: uuid().notNull(),
  mediaTypes: text("media_types").array().notNull(),
  limitBytes: byteCount("limit_bytes").notNull(),
  retentionMs: durationMillis("retention_ms").notNull()
}, (row) => [primaryKey({ columns: [row.app, row.owner, row.id] })])

/**
 * Immutable input identity and last attempt for each idempotent processing job.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const processingJobs = storage.table("processing_jobs", {
  ...scope(),
  id: uuid().defaultRandom().primaryKey(),
  objectId: uuid("object_id").notNull().$type<ObjectId>().references(() => objects.id, { onDelete: "cascade" }),
  version: integer().notNull(),
  kind: text({ enum: Job.fields.kind.literals }).notNull(),
  // Open set: the adapter name that served the job.
  implementation: text().notNull(),
  units: byteCount().notNull(),
  consent: boolean().notNull(),
  attempts: integer().notNull().default(1),
  state: text({ enum: processingStates }).notNull(),
  output: text(),
  updatedAt: epochMillis("updated_at").notNull()
}, (row) => [
  uniqueIndex("processing_input").on(row.objectId, row.kind, row.implementation),
  oneOf("processing_jobs_kind", row.kind, Job.fields.kind.literals),
  oneOf("processing_jobs_state", row.state, processingStates)
])

/**
 * One-use tokens that hand a file from one installation to another for the same owner. Only the SHA-256 of the token
 * is kept. `app` is the sender and `recipient` the only installation that may adopt the file. Object versions are
 * immutable, so `objectId` pins the exact bytes handed over.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const handoffs = storage.table("handoffs", {
  digest: text().primaryKey(),
  ...scope(),
  objectId: uuid("object_id").notNull().$type<ObjectId>().references(() => objects.id, { onDelete: "cascade" }),
  recipient: text().notNull(),
  // Set when the owner picked the recipient for this intent in Home, which stands in for a link between the apps.
  intent: uuid(),
  createdAt: epochMillis("created_at").notNull(),
  expiresAt: epochMillis("expires_at").notNull(),
  usedAt: epochMillis("used_at")
}, (row) => [
  // Serves `storage.handoffs`, the retention target that deletes expired tokens.
  index("handoff_expiry").on(row.expiresAt),
  index("handoff_object").on(row.objectId),
  // An intent is sent once, with at most one file, and its recipient adopts that file by the intent.
  uniqueIndex("handoff_intent").on(row.intent)
])
