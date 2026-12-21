/**
 * Bounded operator queries.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema, SchemaGetter } from "effect"

import { traceId } from "./BrowserTelemetry.ts"

export { traceId }

const uuid = Uuid

const time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

const optionalTime = Schema.NullOr(time)

/**
 * Names of fixed dashboard panels. No expression language is exposed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const panel = Schema.Literals([
  "overview",
  "health",
  "applications",
  "infrastructure",
  "database",
  "cache",
  "storage",
  "workflows",
  "events",
  "integrations",
  "ai",
  "agents",
  "mcp",
  "errors",
  "notifications",
  "authentication",
  "browser",
  "telemetry"
])

/**
 * A panel may retain data after a source stops reporting.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const panelSummary = Schema.Struct({
  panel,
  scope: Schema.Literals(["installation", "process", "axiom"]),
  from: time,
  to: time,
  freshness: Schema.Literals(["current", "stale", "unavailable"]),
  collectedAt: optionalTime,
  values: Schema.Record(Schema.String, Schema.Number)
})

/**
 * Up to eight distinct panels, written as a comma list in the query string.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const panels = Schema.String.pipe(
  Schema.decodeTo(Schema.Array(Schema.String), {
    decode: SchemaGetter.split(),
    encode: SchemaGetter.transform((list) => list.join(","))
  }),
  Schema.decodeTo(
    Schema.NonEmptyArray(panel).check(Schema.isUnique(), Schema.isMaxLength(8)),
    { decode: SchemaGetter.passthrough({ strict: false }), encode: SchemaGetter.passthrough({ strict: false }) }
  )
)

/**
 * Summaries keyed by the requested panel. A panel whose read failed or ran out of time is only `unavailable`, so
 * one slow source never fails the whole response.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const readings = Schema.Record(
  panel,
  Schema.optionalKey(Schema.Union([panelSummary, Schema.Struct({ freshness: Schema.Literal("unavailable") })]))
)

/**
 * Bounded selectors shared by server and operator commands.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const window = Schema.Literals(["5m", "15m", "1h", "6h", "24h"])

/**
 * Application selectors cannot inject query expressions.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const application = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,62}$/))

/**
 * Error class, operation and span identifiers are safe for display. Raw bodies stay in the provider.
 *
 * Providers cap each read (100 logs or traces, 500 spans of one trace). `truncated` is true when the window held more,
 * so a screen can say it shows the newest rows instead of a total.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const records = Schema.Struct({
  source: Schema.Literals(["axiom", "local"]),
  from: time,
  to: time,
  truncated: Schema.Boolean,
  rows: Schema.Array(Schema.Struct({
    at: Schema.Number.check(Schema.isGreaterThanOrEqualTo(0)),
    app: Schema.NullOr(application),
    operation: Schema.String,
    trace: Schema.NullOr(traceId),
    span: Schema.NullOr(Schema.String),
    parent: Schema.NullOr(Schema.String),
    requestId: Schema.optionalKey(uuid),
    operationId: Schema.optionalKey(uuid),
    runId: Schema.optionalKey(uuid),
    eventId: Schema.optionalKey(uuid),
    deliveryId: Schema.optionalKey(uuid),
    workerId: Schema.optionalKey(uuid),
    decisionId: Schema.optionalKey(uuid),
    installationId: Schema.optionalKey(uuid),
    attemptId: Schema.optionalKey(uuid),
    reason: Schema.optionalKey(Schema.String),
    service: Schema.optionalKey(Schema.String),
    provider: Schema.optionalKey(Schema.String),
    attempt: Schema.optionalKey(Schema.Number),
    measuredMs: Schema.optionalKey(Schema.Number),
    durationMs: Schema.NullOr(Schema.Number),
    outcome: Schema.String,
    database: Schema.NullOr(
      Schema.Struct({ count: Schema.Int, totalMs: Schema.Number, maxMs: Schema.Number, failed: Schema.Int })
    )
  }))
})

/**
 * Fixed trace searches prevent arbitrary backend queries.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const search = Schema.Literals(["all", "slow", "failures"])

/**
 * The smallest accepted log severity.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const level = Schema.Literals(["error", "warning", "info"])

/**
 * Accepted and lost exports are process counters. Internal errors are bounded to the selected window.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const delivery = Schema.Struct({
  provider: Schema.Literals(["local", "axiom"]),
  errors: Schema.Literals(["internal", "axiom", "sentry"]),
  since: time,
  counts: Schema.Record(Schema.String, Schema.Number),
  faults: records.fields.rows
})
