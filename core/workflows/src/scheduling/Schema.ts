/**
 * Persisted recurrence definitions and execution claims.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { durationMillis, epochMillis, oneOf } from "@envoyos/database/Columns"
import type { Principal } from "@envoyos/protocol/Identity"
import type { InstallationId, RunId } from "@envoyos/sdk/Identifiers"
import { TimerStatus } from "@envoyos/sdk/Jobs"
import { boolean, index, integer, jsonb, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

import { runs, workflowSchema } from "../Schema.ts"
import type { Rule } from "./Recurrence.ts"

/**
 * Revisioned rules and their next due instants in milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const schedules = workflowSchema.table(
  "schedules",
  {
    id: uuid().primaryKey(),
    installationRevision: integer("installation_revision"),
    stableKey: text("stable_key"),
    jobVersion: integer("job_version"),
    declared: boolean().notNull().default(false),
    expiresAfterMs: durationMillis("expires_after_ms"),
    lastSkippedAt: epochMillis("last_skipped_at"),
    skipReason: text("skip_reason"),
    owner: text().notNull().$type<Principal>(),
    app: text().notNull(),
    job: text().notNull(),
    input: jsonb().notNull(),
    rule: jsonb().$type<Rule>().notNull(),
    misfire: text({ enum: TimerStatus.fields.misfire.literals }).notNull(),
    catchUpLimit: integer("catch_up_limit").notNull(),
    allowOverlap: boolean("allow_overlap").notNull(),
    nextAt: epochMillis("next_at"),
    paused: boolean().notNull().default(false),
    deleted: boolean().notNull().default(false),
    revision: integer().notNull().default(1)
  },
  (
    row
  ) => [
    uniqueIndex("schedule_key").on(row.app, row.owner, row.declared, row.stableKey),
    index("schedules_due").on(row.paused, row.deleted, row.nextAt),
    oneOf("schedules_misfire", row.misfire, TimerStatus.fields.misfire.literals)
  ]
)

/**
 * Unique manual or scheduled occurrences linked to durable runs.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const occurrences = workflowSchema.table("occurrences", {
  schedule: uuid().notNull().references(() => schedules.id),
  key: text().notNull(),
  revision: integer().notNull(),
  scheduledAt: epochMillis("scheduled_at"),
  submittedAt: epochMillis("submitted_at").notNull(),
  run: uuid().notNull().$type<RunId>().references(() => runs.id, { onDelete: "cascade" })
}, (row) => [
  primaryKey({ columns: [row.schedule, row.key] }),
  uniqueIndex("occurrence_instant").on(row.schedule, row.revision, row.scheduledAt),
  index("occurrence_history").on(row.schedule, row.submittedAt),
  index("occurrences_run").on(row.run)
])

/**
 * Installation changes awaiting signed schedule reconciliation.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const scheduleChanges = workflowSchema.table("schedule_changes", {
  // No foreign key: a trigger records a deleted installation here so reconciliation removes its schedules.
  app: uuid().primaryKey().$type<InstallationId>()
})
