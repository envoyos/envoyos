/**
 * Owner-only telemetry reads and commands. Grafana has an independent bearer credential.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Telemetry from "@envoyos/protocol/Telemetry"
import { Forbidden, FreshSignInRequired, Invalid, Malformed, Reauthorize } from "@envoyos/sdk/Errors"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

import { ingressErrors, operationErrors, uuid } from "./Contract.ts"
import { OwnerSession, ServiceBearer } from "./Security.ts"

// Telemetry reads share the integration failure vocabulary, so a provider refusal reaches the owner as 403.
const error = [...operationErrors, Forbidden, Reauthorize, Malformed]

const params = { id: uuid }

const query = { since: Schema.optionalKey(Telemetry.window) }

const summary = <const Name extends typeof Telemetry.panel.Type>(name: Name) =>
  HttpApiEndpoint.get(name, `/system/telemetry/${name}`, { query, success: Telemetry.panelSummary, error })

const history = { success: Schema.Array(Telemetry.incident), error }

// Incident changes require a recent sign-in, which the incident registry checks.
const action = { params, success: Telemetry.incident, error: [...error, FreshSignInRequired] }

/**
 * Each query has a fixed destination and a bounded time range.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const telemetry = HttpApiGroup.make("telemetry").add(
  HttpApiEndpoint.get("delivery", "/system/telemetry/delivery", { query, success: Telemetry.delivery, error }),
  summary("overview"),
  summary("health"),
  summary("applications"),
  summary("infrastructure"),
  summary("database"),
  summary("cache"),
  summary("storage"),
  summary("workflows"),
  summary("events"),
  summary("integrations"),
  summary("ai"),
  summary("agents"),
  summary("mcp"),
  summary("errors"),
  summary("notifications"),
  summary("authentication"),
  summary("browser"),
  summary("telemetry"),
  HttpApiEndpoint.get("logs", "/system/telemetry/logs", {
    query: {
      ...query,
      app: Schema.optionalKey(Telemetry.application),
      level: Schema.optionalKey(Telemetry.level),
      trace: Schema.optionalKey(Telemetry.traceId)
    },
    success: Telemetry.records,
    error
  }),
  HttpApiEndpoint.get("traces", "/system/telemetry/traces", {
    query: { ...query, mode: Telemetry.search, app: Schema.optionalKey(Telemetry.application) },
    success: Telemetry.records,
    error
  }),
  HttpApiEndpoint.get("trace", "/system/telemetry/traces/:id", {
    params: { id: Telemetry.traceId },
    query,
    success: Telemetry.records,
    error
  }),
  HttpApiEndpoint.get("alerts", "/system/telemetry/alerts", history),
  HttpApiEndpoint.get("incidents", "/system/telemetry/incidents", history),
  HttpApiEndpoint.get("incident", "/system/telemetry/incidents/:id", { params, success: Telemetry.detail, error }),
  HttpApiEndpoint.post("acknowledge", "/system/telemetry/incidents/:id/acknowledge", action),
  HttpApiEndpoint.post("resolve", "/system/telemetry/incidents/:id/resolve", action),
  HttpApiEndpoint.post("note", "/system/telemetry/incidents/:id/notes", {
    ...action,
    payload: Schema.Struct({ body: Telemetry.note })
  }),
  HttpApiEndpoint.post("silence", "/system/telemetry/alerts/:id/silence", {
    ...action,
    payload: Schema.Struct({ minutes: Telemetry.silence })
  })
).middleware(OwnerSession)

/**
 * The Grafana alert webhook. It admits only the internal service host with the shared alert token.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const telemetryAlerts = HttpApiGroup.make("telemetryAlerts").add(
  HttpApiEndpoint.post("webhook", "/system/telemetry/webhook", {
    payload: Telemetry.alertNotification,
    success: Schema.Struct({ accepted: Schema.Int }),
    error: [...ingressErrors, Invalid]
  })
).middleware(ServiceBearer)
