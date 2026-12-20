/**
 * Operator history for one installation. No raw alert payloads or URLs are persisted.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, generatedId, oneOf } from "@envoyos/database/Columns"
import { environment } from "@envoyos/protocol/Integrations"
import { incident } from "@envoyos/protocol/Telemetry"
import { index, pgSchema, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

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
  id: generatedId(),
  environment: text().$type<typeof environment.Type>().notNull(),
  fingerprint: text().notNull(),
  rule: text().notNull(),
  app: text(),
  severity: text().$type<Incident["severity"]>().notNull(),
  started: epochMillis().notNull(),
  detected: epochMillis().notNull(),
  acknowledged: epochMillis(),
  resolved: epochMillis(),
  silencedUntil: epochMillis("silenced_until")
}, (row) => [
  uniqueIndex("incident_occurrence").on(row.environment, row.fingerprint, row.started),
  index("incident_recent").on(row.environment, row.started, row.id),
  index("incidents_resolved").on(row.resolved),
  oneOf("incidents_environment", row.environment, environment.literals),
  oneOf("incidents_severity", row.severity, incident.fields.severity.literals)
])

/**
 * Owner notes stay in the operator database and never become telemetry attributes.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const notes = telemetry.table("notes", {
  id: generatedId(),
  incident: uuid().notNull().references(() => incidents.id, { onDelete: "cascade" }),
  at: epochMillis().notNull(),
  body: text().notNull()
}, (row) => [index("incident_notes").on(row.incident, row.at)])
