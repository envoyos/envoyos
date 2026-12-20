/**
 * Storage migration checkpoints and rollback records.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, oneOf } from "@envoyos/database/Columns"
import type { PrincipalId } from "@envoyos/sdk/Identifiers"
import { index, text, uuid } from "drizzle-orm/pg-core"

import { blobs, storage } from "../uploads/Schema.ts"

/**
 * The lifecycle of a blob move. `rolledBack` keeps the unused destination copy until a new move supersedes it.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const moveStates = ["copying", "switched", "rolledBack", "closed"] as const

/**
 * Where new file bytes are placed.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const placementDestinations = ["local", "primary"] as const

/**
 * The state of a placement change.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const placementStates = ["moving", "failed", "ready"] as const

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
  owner: text().notNull().$type<PrincipalId>(),
  // Open set: event names such as `storage.upload.<state>` grow with the storage API.
  kind: text().notNull(),
  target: text().notNull(),
  createdAt: epochMillis("created_at").notNull(),
  publishedAt: epochMillis("published_at")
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
  blobId: uuid("blob_id").notNull().references(() => blobs.id, { onDelete: "cascade" }),
  // Open sets: location names come from the configured storage provider.
  source: text().notNull(),
  sourceKey: text("source_key").notNull(),
  destination: text().notNull(),
  destinationKey: text("destination_key").notNull(),
  state: text({ enum: moveStates }).notNull(),
  createdAt: epochMillis("created_at").notNull(),
  retainUntil: epochMillis("retain_until")
}, (r) => [index("move_blob").on(r.blobId, r.state), oneOf("moves_state", r.state, moveStates)])

/**
 * Delay physical reclamation during an object checkpoint. A crashed copy loses its pin at expiry.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const pins = storage.table("recovery_pins", {
  id: uuid().primaryKey(),
  expiresAt: epochMillis("expires_at").notNull()
})

/** @internal */
export const placement = storage.table("placement", {
  id: text().primaryKey(),
  destination: text({ enum: placementDestinations }).notNull(),
  state: text({ enum: placementStates }).notNull(),
  revision: uuid().notNull(),
  blockedUntil: epochMillis("blocked_until"),
  reason: text()
}, (r) => [
  oneOf("placement_destination", r.destination, placementDestinations),
  oneOf("placement_state", r.state, placementStates)
])
