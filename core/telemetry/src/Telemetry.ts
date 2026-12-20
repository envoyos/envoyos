/**
 * Install one scoped Effect tracer, structured logger and OTLP exporter per server process.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { serviceDefaults, ServiceSettings } from "@envoyos/protocol/HostProviders"
import { platformVersion } from "@envoyos/protocol/Version"
import { Config, Console, Effect, Layer, Logger, Metric, Predicate, References, Schema, Tracer } from "effect"
import { FetchHttpClient } from "effect/http"

import { attributes, failureCode, fields } from "./Attributes.ts"
import { delivery } from "./export/Delivery.ts"
import { logPolicy } from "./LogPolicy.ts"
import { createHistory, LocalHistory } from "./operations/Local.ts"
import { provider } from "./Provider.ts"
import { waterfall } from "./tracing/Waterfall.ts"

const enabledUrl = Schema.String.check(Schema.isPattern(/^https?:\/\/[A-Za-z0-9.-]+(?::[0-9]{1,5})?$/))

// Errors and class instances can carry private text in their own fields. Only plain records pass.
const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  Predicate.isObject(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value))

const severity = { Trace: 1, Debug: 5, Info: 9, Warn: 13, Error: 17, Fatal: 21, All: 1, None: 0 }

const polls = [
  "Workflows.expire",
  "Workflows.recoverInstalled",
  "Workflows.recover",
  "Workflows.sweep",
  "Workflows.schedules",
  "Workflows.deliver",
  "Agents.expire",
  "Agents.dispatch",
  "Agents.join",
  "Agents.claim",
  "Events.search",
  "Events.searchRebuild",
  "Events.live",
  "Events.webhooks",
  "Events.inbox",
  "Automations.tick",
  "ToolFlows.tick",
  "Storage.move",
  "Search.publish",
  "Search.embed",
  "Search.retire",
  "Integrations.sync",
  "Webhooks.poll",
  "Notifications.poll",
  "Retention.run",
  "Memory.expire",
  "Integrations.recover",
  "Integrations.health",
  "Telemetry.collect",
  "Recovery.health",
  "Recovery.reports"
] as const

/**
 * Scheduler task names. They name each task's span and its `<name> failed` log, which may leave the server.
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type PollOperation = typeof polls[number]

// Console reads only the operation attribute because provider log bodies can contain private text.
const messages = new Map<string, string>([
  ...polls.map((name) => [name + " failed", name] as const),
  ["http", "http"],
  ["application measurement", "Applications.measure"],
  ["draining", "draining"],
  ["ready", "ready"],
  ["request-failure", "request-failure"],
  ["database-write-failed", "database-write-failed"],
  ["identity-command-failed", "identity-command-failed"],
  ["Agent step failed", "Agents.step"],
  ["Agent trigger deferred", "Agents.trigger"],
  ["Workflow dispatch failed", "Workflows.dispatch"],
  ["Workload heartbeat failed", "Workloads.heartbeat"],
  ["Workload outcome write failed", "Workloads.outcome"],
  ["Event delivery failed", "Events.deliver"],
  ["Notification delivery failed", "Notifications.deliver"],
  ["Schedule submission failed", "Schedules.submit"],
  ["Wakeups unavailable. Retrying LISTEN.", "Wakeups.listen"],
  ["Notification channel unavailable", "Notifications.deliver"],
  ["Runner registered", "Workers.register"],
  ["workflow attempt", "Workflows.attempt"],
  ["Storage copy abort failed", "Storage.abortCopy"],
  ["Storage quota exceeded", "Storage.quota"],
  ["Storage verification interrupted", "Uploads.complete"],
  ["live authorization unavailable", "Live.authorize"],
  ["live transport unavailable", "Live.transport"],
  ["Search provider unavailable, using PostgreSQL", "Search.query"],
  ["Tool cancellation could not be confirmed", "Mcp.cancel"],
  ["Account health check unavailable", "Accounts.probe"],
  ["Telegram webhook registration failed", "Telegram.register"],
  ["Telegram adapter unavailable", "Telegram.adapter"],
  ["Telegram command menu unavailable", "Telegram.menu"],
  ["Telegram: polling for updates", "Telegram.poll"],
  ["Telegram polling unavailable", "Telegram.poll"],
  ["Telegram confirmation failed", "Telegram.confirm"],
  ["Telegram reply failed", "Telegram.reply"]
])

/**
 * Record route templates and status classes without caller identifiers.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const observeHttp = (app: string, operation: string, status: number, ms: number) => {
  const labels = { app, operation, status: Math.floor(status / 100) + "xx" }

  return Effect.all([
    Metric.update(
      Metric.withAttributes(Metric.counter("platform_http_requests_total", { incremental: true }), labels),
      1
    ),
    Metric.update(
      Metric.withAttributes(
        Metric.histogram("platform_http_duration_seconds", {
          boundaries: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60]
        }),
        labels
      ),
      ms / 1000
    )
  ], { discard: true })
}

/**
 * Default to local structured output. Export only when the operator configures a collector.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const telemetry = (config: { revision: string; role: string }) =>
  Layer.unwrap(Effect.gen(function*() {
    const mode = yield* provider
    const collector = Config.schema(enabledUrl, "TELEMETRY_ENDPOINT")
    const endpoint = mode === "local" ? "" : yield* collector
    const levels = yield* logPolicy
    const capacity = yield* Config.schema(
      ServiceSettings.fields.historySize,
      "TELEMETRY_HISTORY_SIZE"
    ).pipe(Config.withDefault(serviceDefaults.historySize))
    const history = createHistory(capacity)
    const sample = yield* Config.schema(
      Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
      "TRACE_SAMPLE"
    ).pipe(Config.withDefault(0.25))
    const slowMs = yield* Config.schema(
      Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 60000 })),
      "SLOW_QUERY_MS"
    ).pipe(Config.withDefault(100))
    const environment = yield* Config.String("ENVIRONMENT").pipe(Config.withDefault("development"))
    const resource = {
      "service.name": "workspace-server",
      "service.version": platformVersion,
      "deployment.environment.name": environment,
      revision: config.revision,
      role: config.role
    }

    const destination = endpoint ? yield* delivery(endpoint, resource) : undefined
    const context = yield* Effect.context<never>()
    const tracer = waterfall({
      service: config.role,
      sample,
      slowMs,
      ...(!endpoint ? { retain: history.span } : {}),
      emit: (span) => destination?.span(span),
      observe(operation, elapsed, outcome) {
        Metric.withAttributes(Metric.counter("platform_operations_total", { incremental: true }), {
          operation,
          outcome
        }).updateUnsafe(1, context)
        Metric.withAttributes(
          Metric.histogram("platform_operation_duration_seconds", {
            boundaries: [0.001, 0.005, 0.025, 0.1, 0.5, 1, 5, 30, 60]
          }),
          { operation }
        ).updateUnsafe(elapsed / 1000, context)
      }
    })

    const logger = Logger.make<unknown, void>(({ message, fiber, logLevel, date, cause }) => {
      const priority = severity[logLevel]
      if (priority < levels.stdout && priority < levels.output) return

      const [first, ...rest]: ReadonlyArray<unknown> = Array.isArray(message) ? message : [message]
      const operation = typeof first === "string" ? messages.get(first) : undefined
      const text = operation ? first : "runtime"

      // Extra arguments reach the log only as plain records, and only through the field allowlist.
      const records = rest.filter(isPlainRecord)
      const metadata = fields([
        ...Object.entries(fiber.getRef(References.CurrentLogAnnotations)),
        ...records.flatMap((record) => Object.entries(record))
      ])
      metadata.operation ??= operation ?? "runtime"
      metadata.service = config.role

      if (!operation || records.length < rest.length) {
        Metric.counter("platform_telemetry_redacted_messages_total", { incremental: true }).updateUnsafe(1, context)
      }

      const span = fiber.cache.span

      if (cause.reasons.length) metadata.reason = failureCode(cause)

      const traceId = span?.traceId
      const spanId = span?.spanId
      const entry = {
        timestamp: date.toISOString(),
        level: logLevel,
        message: text,
        ...resource,
        ...metadata,
        traceId,
        spanId
      }

      if (priority >= levels.stdout) fiber.getRef(Console.Console).log(JSON.stringify(entry))
      if (priority < levels.output) return
      if (!endpoint) {
        history.log({
          ...metadata,
          at: date.getTime(),
          outcome: logLevel,
          trace: traceId,
          span: spanId
        }, priority)
      }
      destination?.log({
        timeUnixNano: String(BigInt(date.getTime()) * BigInt(1000000)),
        severityText: logLevel,
        severityNumber: priority,
        body: { stringValue: text },
        attributes: attributes(metadata),
        traceId,
        spanId
      })
    })

    const signals = Layer.merge(Layer.succeed(Tracer.Tracer, tracer), Logger.layer([logger]))

    return Layer.merge(signals, Layer.succeed(LocalHistory, history))
  })).pipe(Layer.provide(FetchHttpClient.layer))
