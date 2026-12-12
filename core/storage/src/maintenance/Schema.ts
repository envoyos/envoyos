/**
 * Storage migration checkpoints and rollback records.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { bigint, index, text, uuid } from "drizzle-orm/pg-core"

import { blobs, storage } from "../uploads/Schema.ts"

/**
 * Object lifecycle changes recorded with their owner and app.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const events = storage.table("events", {
  id: uuid().primaryKey(),
  app: text().notNull(),
  owner: text().notNull(),
  kind: text().notNull(),
  target: text().notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  publishedAt: bigint("published_at", { mode: "number" })
}, (r) => [index("storage_dispatch").on(r.publishedAt, r.createdAt)])

/**
 * Source and destination copies tracked across migration and rollback.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const moves = storage.table("moves", {
  id: uuid().primaryKey(),
  blobId: uuid("blob_id").notNull().references(() => blobs.id),
  source: text().notNull(),
  sourceKey: text("source_key").notNull(),
  destination: text().notNull(),
  destinationKey: text("destination_key").notNull(),
  state: text({ enum: ["copying", "switched", "rolledBack", "closed"] }).notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  retainUntil: bigint("retain_until", { mode: "number" })
}, (r) => [index("move_blob").on(r.blobId, r.state)])

/**
 * Delay physical reclamation during an object checkpoint. A crashed copy loses its pin at expiry.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const pins = storage.table("recovery_pins", {
  id: uuid().primaryKey(),
  expiresAt: bigint("expires_at", { mode: "number" }).notNull()
})
