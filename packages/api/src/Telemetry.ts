/**
 * Owner-only telemetry reads and commands.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Telemetry from "@envoyos/protocol/Telemetry"
import { Forbidden, Malformed, Reauthorize } from "@envoyos/sdk/Errors"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { OwnerSession } from "./Security.ts"

// Telemetry reads share the integration failure vocabulary, so a provider refusal reaches the owner as 403.
const error = [...operationErrors, Forbidden, Reauthorize, Malformed]

const query = { since: Schema.optionalKey(Telemetry.window) }

const summary = <const Name extends typeof Telemetry.panel.Type>(name: Name) =>
  HttpApiEndpoint.get(name, `/system/telemetry/${name}`, { query, success: Telemetry.panelSummary, error })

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
  HttpApiEndpoint.get("readings", "/system/telemetry/readings", {
    query: { ...query, panels: Telemetry.panels },
    success: Telemetry.readings,
    error
  }).annotate(OpenApi.Summary, "Read several panel summaries in one request"),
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
  }).annotate(OpenApi.Summary, "Read the spans of one trace")
).middleware(OwnerSession)
