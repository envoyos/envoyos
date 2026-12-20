/**
 * Bounded operator queries and incident history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { traceId } from "./BrowserTelemetry.ts"

export { traceId }

const uuid = Uuid

const time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

const optionalTime = Schema.NullOr(time)

const rule = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9 ._:-]{0,127}$/))

const severity = Schema.Literals(["critical", "high", "warning", "info"])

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
  scope: Schema.Literals(["installation", "prometheus", "process", "axiom"]),
  from: time,
  to: time,
  freshness: Schema.Literals(["current", "stale", "unavailable"]),
  collectedAt: optionalTime,
  values: Schema.Record(Schema.String, Schema.Number),
  dashboard: Schema.String
})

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
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const records = Schema.Struct({
  source: Schema.Literals(["loki", "tempo", "axiom", "local"]),
  from: time,
  to: time,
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
 * An alert occurrence is identified by fingerprint and start time.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const incident = Schema.Struct({
  id: uuid,
  rule,
  app: Schema.NullOr(application),
  severity,
  started: time,
  detected: time,
  acknowledged: optionalTime,
  resolved: optionalTime,
  silencedUntil: optionalTime
})

/**
 * Operator notes never become log or trace attributes.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const note = Schema.NonEmptyString.check(Schema.isMaxLength(2000))

/**
 * Acknowledgement and resolution are independent, irreversible milestones.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const detail = Schema.Struct({
  incident,
  notes: Schema.Array(Schema.Struct({ id: uuid, at: time, body: note }))
})

/**
 * Only these fields are retained from a Grafana webhook.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const alertNotification = Schema.Struct({
  alerts: Schema.Array(Schema.Struct({
    fingerprint: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,128}$/)),
    status: Schema.Literals(["firing", "resolved"]),
    labels: Schema.Struct({
      alertname: rule,
      severity: Schema.optionalKey(severity),
      app: Schema.optionalKey(application)
    }),
    startsAt: Schema.String.check(Schema.isMaxLength(64)),
    endsAt: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(64)))
  })).check(Schema.isBetweenLength(1, 100))
})

/**
 * An alert can be muted in Console for at most a day.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const silence = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1440 }))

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
  provider: Schema.Literals(["local", "axiom", "grafana"]),
  errors: Schema.Literals(["internal", "axiom", "sentry"]),
  since: time,
  counts: Schema.Record(Schema.String, Schema.Number),
  faults: records.fields.rows
})
