import { bigint, index, text, uuid } from "drizzle-orm/pg-core"

import { blobs, storage } from "../uploads/Schema.ts"

export const events = storage.table("events", {
  id: uuid().primaryKey(),
  app: text().notNull(),
  owner: text().notNull(),
  kind: text().notNull(),
  target: text().notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  publishedAt: bigint("published_at", { mode: "number" })
}, (r) => [index("storage_dispatch").on(r.publishedAt, r.createdAt)])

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
