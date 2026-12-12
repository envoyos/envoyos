/**
 * Application-owned workflow persistence independent of the execution engine.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { runStatus } from "@envoyos/protocol/Workflows"
import { bigint, index, integer, jsonb, pgSchema, primaryKey, text, unique, uuid } from "drizzle-orm/pg-core"

/**
 * PostgreSQL namespace for operator-visible execution state.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const workflowSchema = pgSchema("workflows")
const time = () => bigint({ mode: "number" })

/**
 * Run state and the unique replay key per application, principal and job.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const runs = workflowSchema.table("runs", {
  originatingSpan: text("originating_span"),
  id: uuid().primaryKey().defaultRandom(),
  app: text().notNull(),
  job: text().notNull(),
  version: integer().notNull().default(1),
  principal: text().notNull(),
  environment: text().notNull().default("private"),
  grant: uuid(),
  binding: uuid(),
  bindingRevision: time(),
  target: uuid(),
  key: text().notNull(),
  digest: text().notNull(),
  input: jsonb().notNull(),
  parent: uuid(),
  status: text().$type<typeof runStatus.Type>().notNull(),
  priority: integer().notNull().default(2),
  generation: integer().notNull().default(1),
  failures: integer().notNull().default(0),
  created: time().notNull(),
  updated: time().notNull(),
  deadline: time().notNull(),
  due: time().notNull(),
  dispatched: text(),
  progress: integer().notNull().default(0),
  sequence: integer().notNull().default(0),
  checkpoint: jsonb(),
  output: jsonb(),
  failure: text()
}, (r) => [
  unique().on(r.app, r.principal, r.job, r.key),
  index("runs_ready").on(r.status, r.due),
  index("runs_scope").on(r.app, r.created)
])

/**
 * Persisted run snapshot with millisecond timestamps.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Run = typeof runs.$inferSelect
const runId = () => uuid().notNull().references(() => runs.id, { onDelete: "cascade" })

/**
 * One worker lease and outcome per execution generation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const attempts = workflowSchema.table("attempts", {
  run: runId(),
  generation: integer().notNull(),
  machine: text().notNull(),
  started: time().notNull(),
  finished: time(),
  outcome: text(),
  lease: time()
}, (r) => [primaryKey({ columns: [r.run, r.generation] })])

/**
 * Expiring decisions bound to an action digest and approver.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const approvals = workflowSchema.table("approvals", {
  id: uuid().primaryKey().defaultRandom(),
  run: runId(),
  generation: integer().notNull(),
  digest: text().notNull(),
  approver: text().notNull(),
  expires: time().notNull(),
  decision: text(),
  decided: time()
}, (r) => [unique().on(r.run, r.generation)])

/**
 * Ordered progress and compensation records for each run.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const history = workflowSchema.table("history", {
  run: runId(),
  sequence: integer().notNull(),
  at: time().notNull(),
  actor: text().notNull(),
  state: text().$type<typeof runStatus.Type>().notNull(),
  detail: text().notNull(),
  progress: integer().notNull()
}, (r) => [primaryKey({ columns: [r.run, r.sequence] })])

/**
 * Draft publication and withdrawal markers keyed by run.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const reports = workflowSchema.table("reports", {
  run: runId().primaryKey(),
  resource: uuid().notNull(),
  published: time(),
  compensated: time()
})
