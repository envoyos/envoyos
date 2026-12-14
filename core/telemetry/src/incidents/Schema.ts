/**
 * Operator history for one installation. No raw alert payloads or URLs are persisted.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { incident } from "@envoyos/protocol/Telemetry"
import { bigint, index, pgSchema, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

type Incident = typeof incident.Type

/**
 * Operational state remains independent of log and trace retention.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const telemetry = pgSchema("telemetry")

/**
 * One occurrence per fingerprint and firing time. Resolution is terminal for this occurrence.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const incidents = telemetry.table("incidents", {
  id: uuid().primaryKey().defaultRandom(),
  environment: text().notNull(),
  fingerprint: text().notNull(),
  rule: text().notNull(),
  app: text(),
  severity: text().$type<Incident["severity"]>().notNull(),
  started: bigint("started", { mode: "number" }).notNull(),
  detected: bigint("detected", { mode: "number" }).notNull(),
  acknowledged: bigint("acknowledged", { mode: "number" }),
  resolved: bigint("resolved", { mode: "number" }),
  silencedUntil: bigint("silenced_until", { mode: "number" })
}, (row) => [
  uniqueIndex("incident_occurrence").on(row.environment, row.fingerprint, row.started),
  index("incident_recent").on(row.environment, row.started, row.id)
])

/**
 * Owner notes stay in the operator database and never become telemetry attributes.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const notes = telemetry.table("notes", {
  id: uuid().primaryKey().defaultRandom(),
  incident: uuid().notNull().references(() => incidents.id, { onDelete: "cascade" }),
  at: bigint("at", { mode: "number" }).notNull(),
  body: text().notNull()
}, (row) => [index("incident_notes").on(row.incident, row.at)])
