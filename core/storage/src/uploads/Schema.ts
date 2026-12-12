import { sql } from "drizzle-orm"
import {
  bigint,
  boolean,
  foreignKey,
  index,
  integer,
  pgSchema,
  primaryKey,
  text,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core"

export const storage = pgSchema("storage")

const scope = () => ({ app: text().notNull(), owner: text().notNull() })
const content = () => ({
  bytes: bigint({ mode: "number" }).notNull(),
  sha256: text().notNull()
})

const descriptors = () => ({
  name: text().notNull(),
  mediaType: text("media_type").notNull(),
  previousId: uuid("previous_id"),
  sourceId: uuid("source_id"),
  variant: text(),
  collectionId: uuid("collection_id")
})

export const quotas = storage.table("quotas", {
  ...scope(),
  limitBytes: bigint("limit_bytes", { mode: "number" }).notNull()
}, (r) => [primaryKey({ columns: [r.app, r.owner] })])

export const blobs = storage.table("blobs", {
  id: uuid().primaryKey(),
  ...scope(),
  ...content(),
  location: text().notNull(),
  key: text().notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  reclaimedAt: bigint("reclaimed_at", { mode: "number" }),
  deletedAt: bigint("deleted_at", { mode: "number" })
}, (r) => [
  uniqueIndex("blob_content").on(r.app, r.owner, r.sha256, r.bytes).where(sql`${r.deletedAt} is null`),
  uniqueIndex("blob_location").on(r.location, r.key)
])

export const objects = storage.table("objects", {
  id: uuid().primaryKey(),
  ...scope(),
  ...content(),
  ...descriptors(),
  blobId: uuid("blob_id").notNull().references(() => blobs.id),
  rootId: uuid("root_id").notNull(),
  version: integer().notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  expiresAt: bigint("expires_at", { mode: "number" }),
  deletedAt: bigint("deleted_at", { mode: "number" })
}, (r) => [
  foreignKey({ columns: [r.sourceId], foreignColumns: [r.id] }),
  foreignKey({ columns: [r.previousId], foreignColumns: [r.id] }),
  uniqueIndex("object_version").on(r.rootId, r.version),
  index("object_usage").on(r.app, r.owner, r.deletedAt),
  index("object_blob").on(r.blobId),
  index("object_derivatives").on(r.sourceId, r.variant),
  index("object_collection").on(r.collectionId)
])

export const uploads = storage.table("uploads", {
  id: uuid().primaryKey(),
  ...scope(),
  ...content(),
  ...descriptors(),
  objectId: uuid("object_id").notNull().unique(),
  principal: text().notNull(),
  dropId: uuid("drop_id"),
  keyDigest: text("key_digest").notNull(),
  requestDigest: text("request_digest").notNull(),
  temporary: boolean().notNull(),
  location: text().notNull(),
  key: text().notNull(),
  providerId: text("provider_id"),
  candidateKey: text("candidate_key"),
  partSize: integer("part_size").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
  state: text({ enum: ["pending", "completed", "failed", "expired", "aborted"] }).notNull(),
  cleanedAt: bigint("cleaned_at", { mode: "number" })
}, (r) => [
  uniqueIndex("upload_retry").on(r.app, r.owner, r.principal, r.keyDigest),
  index("upload_expiry").on(r.state, r.expiresAt),
  index("upload_drop").on(r.dropId, r.state),
  uniqueIndex("upload_location").on(r.location, r.key),
  index("upload_candidate").on(r.candidateKey)
])

export const uploadParts = storage.table("upload_parts", {
  uploadId: uuid("upload_id").notNull().references(() => uploads.id, { onDelete: "cascade" }),
  number: integer().notNull(),
  etag: text().notNull(),
  bytes: integer().notNull()
}, (r) => [primaryKey({ columns: [r.uploadId, r.number] })])

export type Upload = typeof uploads.$inferSelect
