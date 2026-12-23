/**
 * Revisioned documents, deletion markers, links between records, embedding models and their queued and stored vectors.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, oneOf } from "@envoyos/database/Columns"
import { EmbeddingDimension } from "@envoyos/protocol/ai/Profiles"
import { sql } from "drizzle-orm"
import {
  bigint,
  boolean,
  check,
  customType,
  foreignKey,
  index,
  integer,
  pgSchema,
  primaryKey,
  text,
  unique,
  uniqueIndex,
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
  // Set when the app lost a search grant or changed its resources, so the row is blank and its external copy must go.
  // A projection of the same revision clears it.
  withdrawn: boolean().notNull().default(false),
  deliveredTo: text("delivered_to"),
  indexedAt: epochMillis("indexed_at").notNull()
}, (r) => [
  primaryKey({ columns: [r.app, r.kind, r.id] }),
  index("search_scope").on(r.owner, r.app, r.kind),
  index("search_terms").using("gin", sql`to_tsvector('english', ${r.title} || ' ' || ${r.body})`),
  index("search_title").using("gin", sql`${r.title} gin_trgm_ops`)
])

/**
 * The links of each document's current revision, from its source `(app, kind, id)` to a target reference. `target_app`
 * is the target's manifest id, so a link survives the target's reinstall. A write replaces a document's rows under its
 * revision guard, and a deletion marker keeps none.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const links = searchSchema.table("links", {
  ...key(),
  relation: text().notNull(),
  targetApp: text("target_app").notNull(),
  targetKind: text("target_kind").notNull(),
  targetId: text("target_id").notNull(),
  owner: text().notNull()
}, (r) => [
  primaryKey({ columns: [r.app, r.kind, r.id, r.relation, r.targetApp, r.targetKind, r.targetId, r.owner] }),
  index("links_target").on(r.targetApp, r.targetKind, r.targetId, r.owner),
  foreignKey({ columns: [r.app, r.kind, r.id], foreignColumns: [documents.app, documents.kind, documents.id] })
    .onDelete("cascade")
])

/**
 * Vector sizes search can index, from Core AI's `embeddingDimension`. Each size has its own partial HNSW index, so a new size needs a new index.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const dimensions = EmbeddingDimension.literals

/**
 * Who registered an embedding model: platform search, or a knowledge index keyed by its configuration digest.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const modelPurposes = ["search", "knowledge"] as const

/**
 * Lifecycle of an embedding model. A `building` model receives vectors, the `active` one answers queries, and a
 * `retiring` one keeps its vectors until it is removed.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const modelStates = ["building", "active", "retiring"] as const

/**
 * Privacy classes an embedding model may be registered under: every Core AI class, because a knowledge index may
 * pin any of them.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const modelPrivacy = ["public", "internal", "confidential", "private", "restricted"] as const

/**
 * Embedding models with their resolved profile, vector size and lifecycle state. At most one search model is
 * `active` and at most one is `building`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const models = searchSchema.table("models", {
  // "<provider>/<model>/<dimension>" for search, or the knowledge configuration digest.
  key: text().primaryKey(),
  purpose: text({ enum: modelPurposes }).notNull(),
  profile: text().notNull(),
  // Open: Core AI owns the provider list.
  provider: text().notNull(),
  model: text().notNull(),
  dimension: integer().notNull(),
  privacy: text({ enum: modelPrivacy }).notNull(),
  state: text({ enum: modelStates }).notNull(),
  created: epochMillis().notNull(),
  activated: epochMillis()
}, (r) => [
  unique("models_key_dimension").on(r.key, r.dimension),
  oneOf("models_purpose", r.purpose, modelPurposes),
  oneOf("models_privacy", r.privacy, modelPrivacy),
  oneOf("models_state", r.state, modelStates),
  check("models_dimension", sql`${r.dimension} IN (${sql.raw(dimensions.join(", "))})`),
  uniqueIndex("models_one_active").on(r.purpose).where(sql`${r.purpose} = 'search' AND ${r.state} = 'active'`),
  uniqueIndex("models_one_building").on(r.purpose).where(sql`${r.purpose} = 'search' AND ${r.state} = 'building'`)
])

// Untyped, so models of every size share one table. The dimension CHECK makes each typed cast below total.
const vector = customType<{ data: Array<number>; driverData: string }>({
  dataType: () => "vector",
  toDriver: (values) => JSON.stringify(values),
  fromDriver: (value) => JSON.parse(value)
})

/**
 * Model-specific vectors tied to a document's input digest. Each supported size has a partial HNSW index named
 * `embeddings_hnsw_<size>` over the embedding cast to `vector(<size>)`, so a query must filter on `dimension` and
 * cast both sides to use it.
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
  index("embeddings_model_dimension").on(r.model, r.dimension),
  foreignKey({ columns: [r.app, r.kind, r.id], foreignColumns: [documents.app, documents.kind, documents.id] })
    .onDelete("cascade"),
  foreignKey({
    name: "embeddings_model",
    columns: [r.model, r.dimension],
    foreignColumns: [models.key, models.dimension]
  })
    .onDelete("cascade"),
  check("embeddings_dimension", sql`vector_dims(${r.embedding}) = ${r.dimension}`),
  ...dimensions.map((size) =>
    index("embeddings_hnsw_" + size).using("hnsw", sql.raw(`(embedding::vector(${size})) vector_cosine_ops`))
      .where(sql.raw(`dimension = ${size}`))
  )
])

/**
 * Search cache generations per app. A changed document bumps its own app, so a write never empties another app's
 * cached searches. A model activation bumps every app.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const generations = searchSchema.table("generations", {
  app: text().primaryKey(),
  generation: bigint({ mode: "number" }).default(0).notNull()
})

/**
 * Documents waiting for a vector from one model. A row is deleted once its digest is embedded, so the table stays
 * small. A row at 5 attempts stays as a visible failure.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const embeddingQueue = searchSchema.table("embedding_queue", {
  model: text().notNull().references(() => models.key, { onDelete: "cascade" }),
  ...key(),
  digest: text().notNull(),
  due: epochMillis().notNull(),
  attempts: integer().default(0).notNull(),
  reason: text()
}, (r) => [
  primaryKey({ columns: [r.model, r.app, r.kind, r.id] }),
  index("embedding_queue_app_kind_id").on(r.app, r.kind, r.id),
  index("embedding_queue_due").on(r.model, r.due).where(sql`${r.attempts} < 5`),
  foreignKey({ columns: [r.app, r.kind, r.id], foreignColumns: [documents.app, documents.kind, documents.id] })
    .onDelete("cascade")
])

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
 * Progress of the projection rebuild.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const rebuildPhases = ["running", "failed", "complete"] as const

/**
 * The one projection rebuild checkpoint, with a provider registry digest for safe resumption. Its ID is always 1.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const rebuilds = searchSchema.table("rebuilds", {
  id: integer().primaryKey(),
  registry: text().notNull(),
  provider: integer().notNull(),
  cursor: text(),
  phase: text({ enum: rebuildPhases }).notNull(),
  processed: integer().notNull(),
  failed: integer().notNull(),
  updatedAt: epochMillis("updated_at").notNull()
}, (r) => [oneOf("rebuilds_phase", r.phase, rebuildPhases)])
