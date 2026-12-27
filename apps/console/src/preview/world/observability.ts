/**
 * The observability slice: telemetry readings, panel summaries, logs, traces with their spans, and the delivery of
 * telemetry to its destination. Logs, spans and tool requests that share a `previewTraceId` index name one trace.
 * @stability unstable
 * @since 0.0.1
 */
import type { Panel, PanelSummary, Records } from "@envoyos/protocol/Telemetry"

import type { Cast } from "../cast.ts"
import { previewId, previewTraceId } from "../ids.ts"

/**
 * One log line, span or fault row as the telemetry endpoints answer it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Row = typeof Records.Type["rows"][number]

/**
 * How fresh the telemetry sources are. `empty` is an install that has reported nothing yet.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Freshness = "current" | "stale" | "empty"

/**
 * How telemetry reaches its destination. `degraded` drops some logs; `failing` loses most exports.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Delivery = "healthy" | "degraded" | "failing"

/**
 * The observability slice. `readings` holds the overview cards' summaries; `summaries` one summary per panel the
 * metrics, errors and app pages read. Logs and spans are newest first.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ObservabilitySlice {
  readonly readings: ReadonlyArray<typeof PanelSummary.Type>
  readonly summaries: ReadonlyArray<typeof PanelSummary.Type>
  readonly logs: ReadonlyArray<Row>
  readonly spans: ReadonlyArray<Row>
  readonly faults: ReadonlyArray<Row>
  readonly freshness: Freshness
  readonly delivery: Delivery
  /** The provider the installation exports to. `local` keeps everything on the server. */
  readonly provider: "local" | "axiom"
}

const second = 1000
const minute = 60 * second
const hour = 60 * minute

// The overview cards' headline values in a household that has run for a while, under the server's gauge names.
const overview = [
  ["health", { p95_ms: 84 }],
  ["infrastructure", { resident_memory_bytes: 3_972_844_748 }],
  ["database", { database_size_bytes: 13_228_575, database_connections: 8, database_connection_limit: 100 }],
  ["workflows", { waiting: 1 }],
  ["storage", { storage_bytes: 13_314_398_618 }],
  ["errors", { requests: 3 }]
] as const

// What each panel's endpoint reports, using the value names the server's gauges and process counters emit. `traffic` is zero on a
// fresh install, which has served nothing yet.
const panelValues = (
  scale: number,
  traffic: number,
  apps: ReadonlyArray<string>
): Record<typeof Panel.Type, Record<string, number>> => ({
  overview: { requests: 1240 * traffic, server_errors: 3 * traffic, ...traffic > 0 && { p95_seconds: .084 } },
  health: { p95_ms: 84, uptime_seconds: 864_000, heartbeat_age_seconds: 4 },
  // The server counts each app's requests under the app's own name.
  applications: Object.fromEntries(
    apps.flatMap((app, index) => [
      [app + ".requests", Math.round(420 * traffic / (index + 1))],
      [app + ".errors", app === "tide" ? 3 * traffic : 0]
    ])
  ),
  infrastructure: { cpu_seconds: 412, resident_memory_bytes: 3_972_844_748, heap_used_bytes: 612_368_384 },
  database: {
    database_size_bytes: 13_228_575 * scale,
    database_connections: 8,
    database_connection_limit: 100,
    database_pool_utilization_percent: 12.5,
    database_waiting_locks: 0,
    database_migrations_applied: 42,
    database_runtime_owned_tables: 118
  },
  cache: { platform_cache_requests_total: 8400 * traffic, hit_percent: 93.4 },
  storage: { storage_bytes: 13_314_398_618 * scale, storage_objects: 18_420 * scale },
  workflows: {
    workflows_queued: traffic > 0 ? 1 : 0,
    workflows_oldest_seconds: traffic > 0 ? 12 : 0,
    installed_jobs_running: traffic > 0 ? 2 : 0,
    installed_jobs_capacity: 6,
    machines_slots: 8,
    machines_busy: traffic > 0 ? 5 : 0,
    machines_stale: 0,
    machines_utilization_percent: traffic > 0 ? 62.5 : 0,
    waiting_approval: traffic > 0 ? 1 : 0,
    waiting_capacity: 0,
    waiting_children: 0
  },
  events: { events_pending: 2, events_oldest_seconds: 6 },
  integrations: { integrations_reauthorize: 1, credentials_expiring: 0 },
  ai: {
    ai_input_tokens: 182_400 * traffic,
    ai_output_tokens: 61_900 * traffic,
    ai_cached_tokens: 40_200 * traffic,
    ai_spend_microdollars: 1_284_000 * traffic,
    ai_reserved_microdollars: 18_000,
    ai_budget_percent: 5.1
  },
  agents: { agents_active: 1 },
  mcp: { mcp_clients: 1 },
  errors: { errors_reported: 3 * traffic, server_errors: 3 * traffic },
  notifications: { notifications_pending: 1 },
  authentication: { requests: 64 * traffic, server_errors: 0 },
  browser: { platform_browser_events_total: 320 * traffic, platform_browser_duration_ms: 412 },
  telemetry: { platform_telemetry_exported_total: 9200 * traffic, platform_telemetry_dropped_total: 0 }
})

// A span tree: operation, parent index, start offset and duration in milliseconds. The first is the root.
type Timing = readonly [operation: string, parent: number | null, offset: number, durationMs: number]

// An account sync: the provider call times out once and retries, so the trace holds one failed span.
const sync: ReadonlyArray<Timing> = [
  ["Sync account", null, 0, 1260],
  ["Bindings.resolve", 0, 1, 14],
  ["Read account", 0, 16, 28],
  ["Google.fetchMessages", 0, 48, 1120],
  ["Events.publish", 0, 1180, 42],
  ["PostgreSQL SELECT", 1, 3, 9.24],
  ["PostgreSQL SELECT", 2, 17, 12],
  ["PostgreSQL SELECT", 2, 30, 4],
  ["PostgreSQL SELECT", 2, 35, 3],
  ["Credentials.use", 3, 50, 31.6],
  ["PostgreSQL SELECT", 9, 52, 16.8],
  ["Google.listThreads", 3, 84, 427.5],
  ["Google.getThread", 3, 520, 233.25],
  ["Google.getThread", 3, 525, 589.78],
  ["Google.getThread", 3, 532, 426.9],
  ["Messages.parse", 3, 1119, 42.67],
  ["Messages.normalize", 15, 1120, 22.1],
  ["Messages.classify", 15, 1143, 17.04],
  ["PostgreSQL INSERT", 4, 1182, 14.82],
  ["PostgreSQL UPDATE", 4, 1198, 11.01],
  ["Events.dispatch", 0, 1224, 31.65],
  ["PostgreSQL SELECT", 20, 1225, 9.17]
]

// A page load: the request, its session check and two reads.
const request: ReadonlyArray<Timing> = [
  ["GET /system/runs", null, 0, 46],
  ["Session.verify", 0, 1, 3.2],
  ["PostgreSQL SELECT", 1, 1.5, 1.4],
  ["Runs.list", 0, 5, 38],
  ["PostgreSQL SELECT", 3, 6, 21.6],
  ["PostgreSQL SELECT", 3, 28, 9.8]
]

// Indexing documents: the worker claims a job, embeds a batch and writes it.
const index: ReadonlyArray<Timing> = [
  ["Index documents", null, 0, 2840],
  ["Jobs.claim", 0, 0, 12],
  ["PostgreSQL UPDATE", 1, 1, 6.4],
  ["Files.read", 0, 14, 380],
  ["Search.embed", 0, 396, 2210],
  ["Search.write", 0, 2610, 214],
  ["PostgreSQL INSERT", 5, 2612, 188.5]
]

// A digest that cannot be delivered: the mail provider refuses it.
const digest: ReadonlyArray<Timing> = [
  ["Deliver digest", null, 0, 640],
  ["Notifications.render", 0, 2, 48],
  ["Email.send", 0, 52, 584],
  ["PostgreSQL UPDATE", 0, 638, 2]
]

interface Template {
  readonly timings: ReadonlyArray<Timing>
  readonly app: string
  /** The span that fails, if any, with what the provider reported. */
  readonly failed?: { readonly span: number; readonly reason: string; readonly provider: string }
}

const templates: ReadonlyArray<Template> = [
  { timings: sync, app: "tide", failed: { span: 3, reason: "Timeout", provider: "google" } },
  { timings: request, app: "system" },
  { timings: index, app: "drive" },
  { timings: request, app: "photos" },
  { timings: digest, app: "journal", failed: { span: 2, reason: "Rejected by provider", provider: "email" } }
]

// The `index`th of `count` records back in time: newest first, densest in the last hour, the oldest six hours back.
const ageOf = (index: number, count: number) => 20 * second + Math.round(6 * hour * (index / count) ** 2)

// The apps a scenario can attribute telemetry to: `system` and every installed app.
const appsOf = (cast: Cast) => ["system", ...cast.platform.apps.map((app) => app.slug)]

// A query's counters, or the sum over the queries a span issued itself, as the server reports them on that span.
const databaseOf = (timings: ReadonlyArray<Timing>, span: number) => {
  const [operation, , , durationMs] = timings[span]
  if (operation.startsWith("PostgreSQL")) return { count: 1, totalMs: durationMs, maxMs: durationMs, failed: 0 }

  const queries = timings.filter(([child, parent]) => parent === span && child.startsWith("PostgreSQL"))
  if (queries.length === 0) return null

  return {
    count: queries.length,
    totalMs: queries.reduce((total, [, , , ms]) => total + ms, 0),
    maxMs: Math.max(...queries.map(([, , , ms]) => ms)),
    failed: 0
  }
}

/**
 * Every span of trace `index`, built from its template. A query span and each span that issued queries carry the
 * database counters.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const traceSpans = (index: number, start: number, app: string): ReadonlyArray<Row> => {
  const template = templates[index % templates.length]
  const trace = previewTraceId(index)
  const requestId = previewId("log", 50_000 + index)

  return template.timings.map(([operation, parent, offset, durationMs], span) => {
    const failure = template.failed?.span === span ? template.failed : undefined
    const database = databaseOf(template.timings, span)

    return {
      at: start + offset,
      app,
      operation,
      trace,
      span: trace.slice(16) + span.toString(16).padStart(2, "0"),
      parent: parent === null ? null : trace.slice(16) + parent.toString(16).padStart(2, "0"),
      requestId,
      service: operation === "Events.dispatch" ? "scheduler" : "server",
      ...failure ? { provider: failure.provider, reason: failure.reason, attempt: 2 } : {},
      durationMs,
      outcome: failure ? "failed" : "completed",
      database
    }
  })
}

const levels = ["info", "info", "info", "warning", "info", "error"] as const

const messages = [
  "Run completed",
  "Account synced",
  "Thumbnail generated",
  "Provider slow to answer, retrying",
  "Index updated",
  "Authorization expired"
] as const

/**
 * Log line `index` at `at`, attributed to `app`. Two of every three lines belong to a trace, in turn from the newest,
 * so a trace's lines come from neighbouring apps.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const logLine = (index: number, at: number, app: string, traces: number): Row => ({
  at,
  app,
  operation: messages[index % messages.length],
  trace: traces > 0 && index % 3 ? previewTraceId(Math.floor(index / 3) % traces) : null,
  span: null,
  parent: null,
  requestId: previewId("log", index),
  durationMs: null,
  outcome: levels[index % levels.length],
  database: null
})

// How many traces and log lines each scenario keeps. Heavy holds more than one read returns, so reads truncate.
const volume = { fresh: [0, 0], setup: [4, 12], household: [20, 60], heavy: [240, 600] } as const

/**
 * Build the observability slice from the cast and the tab's `now`. A fresh install reports its own host readings but no app traffic.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const observability = (cast: Cast, now: number): ObservabilitySlice => {
  const apps = appsOf(cast)
  const [traces, lines] = volume[cast.scenario]
  const scale = cast.scenario === "heavy" ? 12 : 1
  const roots = Array.from({ length: traces }, (_, index) => {
    const template = templates[index % templates.length]
    // The household's own apps take their template's traces; heavy spreads the rest over every app.
    const app = apps.includes(template.app) ? template.app : apps[index % apps.length]

    return traceSpans(index, now - ageOf(index, traces), app)
  })

  return {
    // A fresh install still reports its own host, database and workers, so every scenario has readings.
    readings: overview.map(([panel, values]) => ({
      panel,
      scope: "installation",
      from: now - hour,
      to: now,
      freshness: "current",
      collectedAt: now - 15 * second,
      values
    })),
    summaries: Object.entries(panelValues(scale, cast.scenario === "fresh" ? 0 : scale, apps)).map((
      [panel, values]
    ) => ({
      panel: panel as typeof Panel.Type,
      scope: "installation",
      from: now - hour,
      to: now,
      freshness: "current",
      collectedAt: now - 15 * second,
      values
    })),
    logs: Array.from(
      { length: lines },
      (_, index) => logLine(index, now - ageOf(index, lines), apps[index % apps.length], traces)
    ),
    spans: roots.flat(),
    faults: traces === 0 ? [] : [{
      ...logLine(5, now - 2 * minute, apps.includes("tide") ? "tide" : "system", traces),
      operation: "Sync account",
      reason: "Authorization expired",
      trace: previewTraceId(0),
      outcome: "error"
    }],
    freshness: "current",
    delivery: "healthy",
    provider: cast.scenario === "setup" ? "local" : "axiom"
  }
}
