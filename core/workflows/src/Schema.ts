/**
 * Application-owned workflow persistence independent of the execution engine.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { epochMillis, generatedId, oneOf } from "@envoyos/database/Columns"
import { invitations } from "@envoyos/identity/access/Schema"
import { vault } from "@envoyos/identity/Schema"
import { bindings } from "@envoyos/integrations/Schema"
import type { Principal } from "@envoyos/protocol/Identity"
import { SaveFlow } from "@envoyos/protocol/Integrations"
import { JobStatus, workerPolicy } from "@envoyos/protocol/Workflows"
import type { BindingId, OwnerId, RunId } from "@envoyos/sdk/Identifiers"
import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  unique,
  uuid
} from "drizzle-orm/pg-core"

/**
 * PostgreSQL namespace for operator-visible execution state.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const workflowSchema = pgSchema("workflows")

/**
 * Final states that release capacity and prevent resumption.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const terminal: Array<typeof JobStatus.Type> = ["completed", "failed", "cancelled", "timed_out"]

/**
 * Every other state: the run still holds capacity or may resume. Tick queries filter with this list, inlined as
 * literals, so the planner can use the `runs_active` partial index.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const nonTerminal: Array<typeof JobStatus.Type> = JobStatus.literals.filter((status) =>
  !terminal.includes(status)
)

const finished = sql.raw(terminal.map((status) => `'${status}'`).join(", "))

/**
 * Where a run executes: the owner's private workspace or a guest's demo workspace.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const runEnvironments = ["private", "demo"] as const

/**
 * How an attempt ended: the run status it left behind, or a paired machine's reason for giving the lease back.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const attemptOutcomes = [...JobStatus.literals, "expired", "mismatch", "unavailable"] as const

/**
 * The owner's answer to an approval request.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const approvalDecisions = ["approve", "reject"] as const

/**
 * How a journaled step may be replayed.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const stepModes = ["safe", "external", "deduplicated", "delay"] as const

/**
 * The lifecycle of a journaled step.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const stepStates = ["started", "completed", "delayed", "retryable", "uncertain", "cancelled", "refused"] as const

/**
 * The lifecycle of one tool flow run. `pending` and `running` mirror the integration execution of the current step.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const toolRunStatuses = ["ready", "pending", "running", "completed", "failed"] as const

/**
 * Run state and the unique replay key per application, principal and job.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const runs = workflowSchema.table("runs", {
  installationRevision: integer("installation_revision"),
  restoreGeneration: integer("restore_generation").default(1).notNull(),
  journaled: boolean().default(false).notNull(),
  originatingSpan: text("originating_span"),
  id: generatedId<RunId>(),
  app: text().notNull(),
  job: text().notNull(),
  version: integer().notNull().default(1),
  principal: text().notNull().$type<Principal>(),
  environment: text({ enum: runEnvironments }).notNull().default("private"),
  // Invitations are revoked, never deleted, so the column needs no index. Clearing the grant would turn a guest run
  // into an owner run.
  grant: uuid().references(() => invitations.id),
  // A cleared binding or credential fails authorization, because `bindingRevision` stays pinned.
  binding: uuid().$type<BindingId>().references(() => bindings.id, { onDelete: "set null" }),
  // The application credential setting lets a report's `bindingId` name a vault credential in place of a slot binding.
  credential: uuid().$type<BindingId>().references(() => vault.id, { onDelete: "set null" }),
  bindingRevision: integer("binding_revision"),
  // No foreign key: a report names an app-owned resource and an image job names a storage object.
  target: uuid(),
  key: text().notNull(),
  digest: text().notNull(),
  input: jsonb().notNull(),
  parent: uuid().$type<RunId>().references((): AnyPgColumn => runs.id, { onDelete: "set null" }),
  status: text().$type<typeof JobStatus.Type>().notNull(),
  priority: integer().notNull().default(2),
  generation: integer().notNull().default(1),
  failures: integer().notNull().default(0),
  created: epochMillis().notNull(),
  updated: epochMillis().notNull(),
  deadline: epochMillis().notNull(),
  due: epochMillis().notNull(),
  dispatched: text(),
  progress: integer().notNull().default(0),
  sequence: integer().notNull().default(0),
  checkpoint: jsonb(),
  output: jsonb(),
  failure: text(),
  // The reason an installed job gave for failing on purpose, at most 1 KiB, shown to the caller.
  failureMessage: text("failure_message")
}, (r) => [
  unique().on(r.app, r.principal, r.job, r.key),
  index("runs_ready").on(r.status, r.due),
  index("runs_scope").on(r.app, r.created),
  index("runs_parent").on(r.parent),
  index("runs_binding").on(r.binding),
  index("runs_credential").on(r.credential),
  index("runs_active").on(r.app, r.status, r.due).where(sql`${r.status} NOT IN (${finished})`),
  index("runs_finished").on(r.updated).where(sql`${r.status} IN (${finished})`),
  // Home's recent runs read the newest runs of every app, scanning this backward.
  index("runs_recent").on(r.updated, r.id),
  // Console counts each event link's deliveries from the runs its events started.
  index("runs_event_proof").on(r.app, r.status).where(sql`${r.checkpoint}->>'_tag' = 'EventProof'`),
  oneOf("runs_environment", r.environment, runEnvironments),
  oneOf("runs_status", r.status, JobStatus.literals)
])

/**
 * Persisted run snapshot with millisecond timestamps.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Run = typeof runs.$inferSelect

/**
 * One worker lease and outcome per execution generation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const attempts = workflowSchema.table("attempts", {
  run: uuid().notNull().references(() => runs.id, { onDelete: "cascade" }).$type<RunId>(),
  generation: integer().notNull(),
  machine: text().notNull(),
  started: epochMillis().notNull(),
  finished: epochMillis(),
  outcome: text({ enum: attemptOutcomes }),
  lease: epochMillis()
}, (r) => [
  primaryKey({ columns: [r.run, r.generation] }),
  index("attempts_open_lease").on(r.lease).where(sql`${r.finished} IS NULL`),
  index("attempts_open_machine").on(r.machine).where(sql`${r.finished} IS NULL`),
  oneOf("attempts_outcome", r.outcome, attemptOutcomes)
])

/**
 * Decisions bound to an action digest and approver. `expires` is the decision deadline.
 * Execution never reads it: an approved run is bounded by its own deadline.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const approvals = workflowSchema.table("approvals", {
  id: generatedId(),
  run: uuid().notNull().references(() => runs.id, { onDelete: "cascade" }).$type<RunId>(),
  generation: integer().notNull(),
  digest: text().notNull(),
  approver: text().notNull(),
  expires: epochMillis().notNull(),
  decision: text({ enum: approvalDecisions }),
  decided: epochMillis()
}, (r) => [
  unique().on(r.run, r.generation),
  // Home lists the approvals still waiting for an approver.
  index("approvals_open").on(r.approver, r.expires).where(sql`${r.decision} IS NULL`),
  oneOf("approvals_decision", r.decision, approvalDecisions)
])

/**
 * Ordered progress and compensation records for each run.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const history = workflowSchema.table("history", {
  run: uuid().notNull().references(() => runs.id, { onDelete: "cascade" }).$type<RunId>(),
  sequence: integer().notNull(),
  at: epochMillis().notNull(),
  actor: text().notNull(),
  state: text().$type<typeof JobStatus.Type>().notNull(),
  detail: text().notNull(),
  progress: integer().notNull()
}, (r) => [primaryKey({ columns: [r.run, r.sequence] }), oneOf("history_state", r.state, JobStatus.literals)])

/**
 * Draft publication and withdrawal markers keyed by run.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const reports = workflowSchema.table("reports", {
  run: uuid().notNull().references(() => runs.id, { onDelete: "cascade" }).$type<RunId>().primaryKey(),
  // No foreign key: the resource belongs to the app that submitted the report.
  resource: uuid().notNull(),
  published: epochMillis(),
  compensated: epochMillis()
})

/**
 * Operator-owned limits shared by all workers for an installation.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const policies = workflowSchema.table("worker_policies", {
  app: uuid().primaryKey().references(() => installations.id, { onDelete: "cascade" }),
  state: text({ enum: workerPolicy.state.literals }).notNull(),
  concurrency: integer().notNull(),
  capacity: integer().notNull(),
  startMinute: integer("start_minute").notNull(),
  endMinute: integer("end_minute").notNull(),
  timezone: text().notNull(),
  revision: integer().notNull()
}, (r) => [oneOf("worker_policies_state", r.state, workerPolicy.state.literals)])

/**
 * A run pins its installation, definition and restore generation. Keep only bounded results here.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const steps = workflowSchema.table("steps", {
  run: uuid().notNull().references(() => runs.id, { onDelete: "cascade" }).$type<RunId>(),
  name: text().notNull(),
  mode: text({ enum: stepModes }).notNull(),
  digest: text().notNull(),
  generation: integer().notNull(),
  attempts: integer().notNull(),
  state: text({ enum: stepStates }).notNull(),
  due: epochMillis(),
  updated: epochMillis().notNull(),
  result: jsonb()
}, (s) => [
  primaryKey({ columns: [s.run, s.name] }),
  oneOf("steps_mode", s.mode, stepModes),
  oneOf("steps_state", s.state, stepStates)
])

/**
 * The owner can withdraw background access without touching the app binding.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const toolFlows = workflowSchema.table("tool_flows", {
  id: uuid().primaryKey(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  name: text().notNull(),
  credential: uuid().notNull().references(() => vault.id),
  steps: jsonb().$type<ReadonlyArray<{ app: string; operation: string; account: string; target: string }>>().notNull(),
  trigger: jsonb().$type<typeof SaveFlow.Type.trigger>().notNull(),
  onFailure: text("on_failure", { enum: SaveFlow.fields.onFailure.literals }).notNull(),
  enabled: boolean().notNull(),
  since: epochMillis().notNull(),
  // Every event that occurred at or before this has started a run. Retention may prune those runs afterwards.
  cursor: epochMillis().notNull(),
  nextAt: epochMillis("next_at")
}, (r) => [
  index("tool_flows_credential").on(r.credential),
  oneOf("tool_flows_on_failure", r.onFailure, SaveFlow.fields.onFailure.literals)
])

/**
 * One receipt per step. A unique trigger prevents duplicate delivery.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const toolRuns = workflowSchema.table("tool_runs", {
  id: generatedId(),
  flow: uuid().notNull().references(() => toolFlows.id, { onDelete: "cascade" }),
  key: text().notNull(),
  step: integer().notNull().default(0),
  status: text({ enum: toolRunStatuses }).notNull().default("ready"),
  reason: text(),
  // No foreign key: PostgreSQL cannot reference array elements. Each entry is an integration execution.
  receipts: uuid().array().notNull().default([]),
  updated: epochMillis().notNull()
}, (r) => [
  unique().on(r.flow, r.key),
  index("tool_runs_ready").on(r.status, r.updated),
  oneOf("tool_runs_status", r.status, toolRunStatuses)
])
