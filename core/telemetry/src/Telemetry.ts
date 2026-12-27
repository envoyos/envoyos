/**
 * Install one scoped Effect tracer, structured logger and OTLP exporter per server process.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { platformVersion } from "@envoyos/protocol/Version"
import { Console, Effect, Layer, Logger, Metric, Predicate, References, Tracer } from "effect"
import { FetchHttpClient } from "effect/http"

import { attributes, failureCode, fields } from "./Attributes.ts"
import { polls } from "./Background.ts"
import { delivery } from "./export/Delivery.ts"
import { createHistory, LocalHistory } from "./Local.ts"
import { TelemetryConfig } from "./TelemetryConfig.ts"
import { waterfall } from "./tracing/Waterfall.ts"

// Errors and class instances can carry private text in their own fields. Only plain records pass.
const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  Predicate.isObject(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value))

const severity = { Trace: 1, Debug: 5, Info: 9, Warn: 13, Error: 17, Fatal: 21, All: 1, None: 0 }

/**
 * Scheduler task names. They name each task's span and its `<name> failed` log, which may leave the server.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PollOperation = typeof polls[number]

// Console reads only the operation attribute because provider log bodies can contain private text.
const messages: ReadonlyMap<string, string> = new Map([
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
  ["Event delivery failed", "Events.deliver"],
  ["Event acknowledgement failed", "Events.acknowledge"],
  ["Automation step failed", "Automations.step"],
  ["Operational panel read failed", "Operations.panel"],
  ["A system read failed", "Mcp.system"],
  ["installed-service-failure", "installed-service-failure"],
  ["kit-claim-release-failed", "kit-claim-release-failed"],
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
  ["Telegram reply failed", "Telegram.reply"],
  ["Telegram command failed", "Telegram.command"],
  ["Telegram message failed", "Telegram.message"],
  ["Telegram response failed", "Telegram.respond"],
  ["Notification channel is not configured", "Notifications.configure"],
  ["Telemetry panel unavailable", "Telemetry.panel"],
  ["Setting override is unreadable", "Settings.read"],
  ["AI availability check failed", "AI.availability"],
  ["AI usage settlement failed", "AI.settle"],
  ["Model price catalog read fell back", "AI.catalog"],
  ["Model price catalog refresh failed, keeping the last prices", "AI.prices"],
  ["Brand asset failed", "Branding.asset"],
  ["Overview source unavailable", "Overview.read"],
  ["Overview readings unavailable", "Overview.trends"],
  ["Reference resolution fell back", "References.resolve"],
  ["Shared document resolution fell back", "Documents.resolve"],
  ["Restore file check fell back", "Restore.check"],
  ["Restore file review fell back", "Restore.review"],
  ["Could not record the cancelled invocation", "Mcp.cancel"],
  ["MCP admission failed", "Mcp.admit"],
  ["MCP authorization failed", "Mcp.authorize"],
  ["MCP content preparation failed", "Mcp.content"],
  ["MCP session bookkeeping failed", "Mcp.session"],
  ["MCP token exchange failed", "Mcp.token"],
  ["Could not release the credential refresh lease", "Integrations.refresh"],
  ["Sync page failed", "Integrations.sync"],
  ["Could not release the search delivery lease", "Search.deliver"],
  ["External search query failed", "Search.query"],
  ["External search sync failed", "Search.sync"],
  ["Search command failed", "Search.command"],
  ["Search embedding unavailable, using lexical search", "Search.embed"],
  ["Skipped an invalid search record", "Search.record"],
  ["Skipped an event delivery", "Events.deliver"],
  ["Native reservation release failed", "Storage.reserve"],
  ["Storage quota counter drifted", "Storage.quota"],
  ["Could not write the application wake marker", "Applications.wake"],
  ["Parked worker claim failed", "Workers.claim"],
  ["Tool flow step will retry", "ToolFlows.step"],
  ["Schedule failed to start", "Schedules.tick"],
  ["admission-unavailable", "admission-unavailable"],
  ["catalog-read-failure", "catalog-read-failure"],
  ["deny-audit-failure", "deny-audit-failure"],
  ["Setup link unavailable", "Setup.link"],
  ["Setup values could not be sealed", "Setup.stage"]
])

/**
 * Whether `message` is a registered log message. The logger exports any other message as `runtime`, which drops
 * its meaning in Console and the collector.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isLogMessage = (message: string) => messages.has(message)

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
 * Default to local structured output. Export only when the operator configures a collector. The layer also provides
 * the `TelemetryConfig` it read.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const telemetry = (config: { revision: string; role: string }) =>
  Layer.unwrap(Effect.gen(function*() {
    const settings = yield* TelemetryConfig
    const { endpoint, environment } = settings
    const levels = settings.logs
    const history = createHistory(settings.historySize)
    const sample = settings.traceSample
    const slowMs = settings.slowQueryMs
    const resource = {
      "service.name": "workspace-server",
      "service.version": platformVersion,
      "deployment.environment.name": environment,
      revision: config.revision,
      role: config.role
    }

    const destination = endpoint ? yield* delivery(settings, resource) : undefined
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
  })).pipe(Layer.provide(FetchHttpClient.layer), Layer.provideMerge(TelemetryConfig.layer))
