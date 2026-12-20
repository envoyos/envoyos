/**
 * Revisioned documents, deletion markers and model-specific embeddings.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, oneOf } from "@envoyos/database/Columns"
import { sql } from "drizzle-orm"
import {
  bigint,
  boolean,
  customType,
  foreignKey,
  index,
  integer,
  pgSchema,
  primaryKey,
  text,
  uuid
} from "drizzle-orm/pg-core"

/**
 * PostgreSQL namespace for the rebuildable search index.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const searchSchema = pgSchema("search")
const key = () => ({
  app: text().notNull(),
  // Open: each app names its own resource kinds.
  kind: text().notNull(),
  id: text().notNull()
})

/**
 * Searchable revisions and deletion markers keyed by application, resource kind and ID.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const documents = searchSchema.table("documents", {
  ...key(),
  // The record's principal: the owner or a guest. They live in different tables, so no foreign key.
  owner: text().notNull(),
  revision: bigint({ mode: "number" }).notNull(),
  title: text().notNull(),
  body: text().notNull(),
  localPath: text("local_path"),
  semantic: boolean().default(true).notNull(),
  digest: text().notNull(),
  deleted: boolean().notNull(),
  deliveredTo: text("delivered_to"),
  indexedAt: epochMillis("indexed_at").notNull()
}, (r) => [
  primaryKey({ columns: [r.app, r.kind, r.id] }),
  index("search_scope").on(r.owner, r.app, r.kind),
  index("search_terms").using("gin", sql`to_tsvector('english', ${r.title} || ' ' || ${r.body})`),
  index("search_title").using("gin", sql`${r.title} gin_trgm_ops`)
])

// Models can coexist while a new dimension is backfilled.
const vector = customType<{ data: Array<number>; driverData: string }>({
  dataType: () => "vector",
  toDriver: (values) => JSON.stringify(values),
  fromDriver: (value) => JSON.parse(value)
})

/**
 * Model-specific vectors tied to a document's input digest.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const embeddings = searchSchema.table("embeddings", {
  ...key(),
  model: text().notNull(),
  dimension: integer().notNull(),
  digest: text().notNull(),
  embedding: vector().notNull()
}, (r) => [
  primaryKey({ columns: [r.model, r.app, r.kind, r.id] }),
  index("embeddings_app_kind_id").on(r.app, r.kind, r.id),
  foreignKey({ columns: [r.app, r.kind, r.id], foreignColumns: [documents.app, documents.kind, documents.id] })
    .onDelete("cascade")
])

/**
 * The active model and generation shared by all search providers.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const state = searchSchema.table("state", {
  id: integer().primaryKey(),
  active: text().notNull(),
  generation: bigint({ mode: "number" }).notNull()
})

/**
 * The one row that serializes external index publishers. A publisher holds it until `until`, in Unix milliseconds,
 * while it sends a batch with no transaction open. It releases the row when the batch settles, and an expired row
 * passes to the next publisher.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const deliveryLease = searchSchema.table("delivery_lease", {
  id: integer().primaryKey(),
  holder: uuid().notNull(),
  until: epochMillis().notNull()
})

/**
 * Progress of one model's rebuild.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const rebuildPhases = ["running", "failed", "complete"] as const

/**
 * Per-model checkpoints with a provider registry digest for safe resumption.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const rebuilds = searchSchema.table("rebuilds", {
  model: text().primaryKey(),
  registry: text().notNull(),
  provider: integer().notNull(),
  cursor: text(),
  phase: text({ enum: rebuildPhases }).notNull(),
  processed: integer().notNull(),
  failed: integer().notNull(),
  updatedAt: epochMillis("updated_at").notNull()
}, (r) => [oneOf("rebuilds_phase", r.phase, rebuildPhases)])
