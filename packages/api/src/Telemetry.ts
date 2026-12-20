/**
 * Owner-only telemetry reads and commands. Grafana has an independent bearer credential.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Telemetry from "@envoyos/protocol/Telemetry"
import { Forbidden, FreshSignInRequired, Invalid, Malformed, Reauthorize } from "@envoyos/sdk/Errors"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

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
  HttpApiEndpoint.get("delivery", "/system/telemetry/delivery", { query, success: Telemetry.delivery, error }).annotate(
    OpenApi.Summary,
    "Read telemetry destinations and recent delivery faults"
  ),
  summary("overview").annotate(OpenApi.Summary, "Summarize the system overview"),
  summary("health").annotate(OpenApi.Summary, "Summarize service health"),
  summary("applications").annotate(OpenApi.Summary, "Summarize application telemetry"),
  summary("infrastructure").annotate(OpenApi.Summary, "Summarize host and infrastructure metrics"),
  summary("database").annotate(OpenApi.Summary, "Summarize database metrics"),
  summary("cache").annotate(OpenApi.Summary, "Summarize cache metrics"),
  summary("storage").annotate(OpenApi.Summary, "Summarize storage metrics"),
  summary("workflows").annotate(OpenApi.Summary, "Summarize workflow runs"),
  summary("events").annotate(OpenApi.Summary, "Summarize event delivery"),
  summary("integrations").annotate(OpenApi.Summary, "Summarize integration calls"),
  summary("ai").annotate(OpenApi.Summary, "Summarize AI model usage"),
  summary("agents").annotate(OpenApi.Summary, "Summarize agent runs"),
  summary("mcp").annotate(OpenApi.Summary, "Summarize MCP traffic"),
  summary("errors").annotate(OpenApi.Summary, "Summarize recent errors"),
  summary("notifications").annotate(OpenApi.Summary, "Summarize notification delivery"),
  summary("authentication").annotate(OpenApi.Summary, "Summarize sign-in and session activity"),
  summary("browser").annotate(OpenApi.Summary, "Summarize browser performance and errors"),
  summary("telemetry").annotate(OpenApi.Summary, "Summarize the telemetry pipeline"),
  HttpApiEndpoint.get("logs", "/system/telemetry/logs", {
    query: {
      ...query,
      app: Schema.optionalKey(Telemetry.application),
      level: Schema.optionalKey(Telemetry.level),
      trace: Schema.optionalKey(Telemetry.traceId)
    },
    success: Telemetry.records,
    error
  }).annotate(OpenApi.Summary, "Search logs by app, level or trace"),
  HttpApiEndpoint.get("traces", "/system/telemetry/traces", {
    query: { ...query, mode: Telemetry.search, app: Schema.optionalKey(Telemetry.application) },
    success: Telemetry.records,
    error
  }).annotate(OpenApi.Summary, "Search traces by app"),
  HttpApiEndpoint.get("trace", "/system/telemetry/traces/:id", {
    params: { id: Telemetry.traceId },
    query,
    success: Telemetry.records,
    error
  }).annotate(OpenApi.Summary, "Read the spans of one trace"),
  HttpApiEndpoint.get("alerts", "/system/telemetry/alerts", history).annotate(OpenApi.Summary, "List recent alerts"),
  HttpApiEndpoint.get("incidents", "/system/telemetry/incidents", history).annotate(
    OpenApi.Summary,
    "List recent incidents"
  ),
  HttpApiEndpoint.get("incident", "/system/telemetry/incidents/:id", { params, success: Telemetry.detail, error })
    .annotate(OpenApi.Summary, "Read one incident in detail"),
  HttpApiEndpoint.post("acknowledge", "/system/telemetry/incidents/:id/acknowledge", action).annotate(
    OpenApi.Summary,
    "Acknowledge one incident"
  ),
  HttpApiEndpoint.post("resolve", "/system/telemetry/incidents/:id/resolve", action).annotate(
    OpenApi.Summary,
    "Resolve one incident"
  ),
  HttpApiEndpoint.post("note", "/system/telemetry/incidents/:id/notes", {
    ...action,
    payload: Schema.Struct({ body: Telemetry.note })
  }).annotate(OpenApi.Summary, "Add a note to an incident"),
  HttpApiEndpoint.post("silence", "/system/telemetry/alerts/:id/silence", {
    ...action,
    payload: Schema.Struct({ minutes: Telemetry.silence })
  }).annotate(OpenApi.Summary, "Silence an alert for a number of minutes")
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
  }).annotate(OpenApi.Summary, "Receive a Grafana alert notification")
).middleware(ServiceBearer)
