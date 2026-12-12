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
  text
} from "drizzle-orm/pg-core"

export const searchSchema = pgSchema("search")
const key = () => ({
  app: text().notNull(),
  kind: text().notNull(),
  id: text().notNull()
})

export const documents = searchSchema.table("documents", {
  ...key(),
  owner: text().notNull(),
  revision: bigint({ mode: "number" }).notNull(),
  title: text().notNull(),
  body: text().notNull(),
  digest: text().notNull(),
  deleted: boolean().notNull(),
  indexedAt: bigint("indexed_at", { mode: "number" }).notNull()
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

export const embeddings = searchSchema.table("embeddings", {
  ...key(),
  model: text().notNull(),
  dimension: integer().notNull(),
  digest: text().notNull(),
  embedding: vector().notNull()
}, (r) => [
  primaryKey({ columns: [r.model, r.app, r.kind, r.id] }),
  foreignKey({ columns: [r.app, r.kind, r.id], foreignColumns: [documents.app, documents.kind, documents.id] })
    .onDelete("cascade")
])

export const state = searchSchema.table("state", {
  id: integer().primaryKey(),
  active: text().notNull(),
  generation: bigint({ mode: "number" }).notNull()
})

export const rebuilds = searchSchema.table("rebuilds", {
  model: text().primaryKey(),
  registry: text().notNull(),
  provider: integer().notNull(),
  cursor: text(),
  phase: text({ enum: ["running", "failed", "complete"] }).notNull(),
  processed: integer().notNull(),
  failed: integer().notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull()
})
