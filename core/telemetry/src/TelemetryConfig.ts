/**
 * Telemetry settings for export, logging, tracing, error reports and hosted reads, read once when the layer builds.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { serviceDefaults, ServiceSettings } from "@envoyos/protocol/HostProviders"
import { Config, Context, Effect, Layer, Option, type Redacted, Schema } from "effect"

/**
 * Restrict names to valid dataset identifiers before URL or APL interpolation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const dataset = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{1,128}$/))

/**
 * Only Axiom edge deployments can receive the selected token.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const domain = Schema.Literals(["us-east-1.aws.edge.axiom.co", "eu-central-1.aws.edge.axiom.co"])

const threshold = Schema.Literals(["INFO", "WARN", "ERROR", "FATAL", "OFF"])

const levels = { INFO: 9, WARN: 13, ERROR: 17, FATAL: 21, OFF: 25 }

const bounded = (minimum: number, maximum: number) => Schema.Int.check(Schema.isBetween({ minimum, maximum }))

const optional = <A>(config: Config.Config<A>) => Config.option(config).pipe(Config.map(Option.getOrUndefined))

/**
 * Telemetry settings:
 * - `provider` is `TELEMETRY_PROVIDER`, and `endpoint` the `TELEMETRY_ENDPOINT` collector it requires. The local
 *   provider exports nothing, so its endpoint is empty.
 * - `logs` holds the `LOG_LEVEL` and `TELEMETRY_LOG_LEVEL` severity thresholds for stdout and export.
 * - `http` is `HTTP_LOG_MODE` and `HTTP_SLOW_MS`, the request summary policy.
 * - `errors` is `ERROR_PROVIDER` with the destination it requires: `ERROR_DSN` for Sentry, or `AXIOM_DOMAIN`,
 *   `AXIOM_ERRORS` and `AXIOM_ERROR_TOKEN` for Axiom. `ERROR_MAPS` locates private source maps.
 * - `direct` is set when `AXIOM_DIRECT_TOKEN` is set and the endpoint is the Axiom domain. Exports then name their
 *   `AXIOM_LOGS`, `AXIOM_TRACES` and `AXIOM_METRICS` datasets.
 * - `axiom` is the hosted read path: `AXIOM_READ_TOKEN`, `AXIOM_DOMAIN`, `AXIOM_LOGS` and `AXIOM_TRACES`. Each is
 *   optional, and a read without them is unavailable.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class TelemetryConfig extends Context.Service<TelemetryConfig, {
  readonly provider: "local" | "axiom"
  readonly endpoint: string
  readonly environment: string
  readonly logs: { readonly stdout: number; readonly output: number }
  readonly http: { readonly mode: "all" | "slow-or-failed" | "failures" | "off"; readonly slowMs: number }
  readonly historySize: number
  readonly traceSample: number
  readonly slowQueryMs: number
  readonly export: {
    readonly batchSize: number
    readonly flushMs: number
    readonly metricsMs: number
    readonly perMinute: number
  }
  readonly direct:
    | {
      readonly token: Redacted.Redacted<string>
      readonly logs: string
      readonly traces: string
      readonly metrics: string
    }
    | undefined
  readonly errors:
    | { readonly provider: "internal" }
    | { readonly provider: "sentry"; readonly dsn: Redacted.Redacted<string> }
    | {
      readonly provider: "axiom"
      readonly domain: string
      readonly dataset: string
      readonly token: Redacted.Redacted<string>
    }
  readonly errorMaps: string
  readonly axiom: {
    readonly readToken: Redacted.Redacted<string> | undefined
    readonly domain: string | undefined
    readonly logs: string | undefined
    readonly traces: string | undefined
  }
}>()("@envoyos/telemetry/TelemetryConfig") {
  static readonly layer = Layer.effect(
    TelemetryConfig,
    Effect.gen(function*() {
      const provider = yield* Config.schema(Schema.Literals(["local", "axiom"]), "TELEMETRY_PROVIDER").pipe(
        Config.withDefault("local")
      )
      const endpoint = provider === "local"
        ? ""
        : yield* Config.schema(
          Schema.String.check(Schema.isPattern(/^https?:\/\/[A-Za-z0-9.-]+(?::[0-9]{1,5})?$/)),
          "TELEMETRY_ENDPOINT"
        )
      const environment = yield* Config.String("ENVIRONMENT").pipe(Config.withDefault("development"))

      const stdout = yield* Config.schema(threshold, "LOG_LEVEL").pipe(Config.withDefault("INFO"))
      const output = yield* Config.schema(threshold, "TELEMETRY_LOG_LEVEL").pipe(Config.withDefault(stdout))
      const mode = yield* Config.Literals(["all", "slow-or-failed", "failures", "off"], "HTTP_LOG_MODE").pipe(
        Config.withDefault(environment === "production" ? "slow-or-failed" : "all")
      )
      const slowMs = yield* Config.schema(bounded(1, 600000), "HTTP_SLOW_MS").pipe(Config.withDefault(1000))

      const historySize = yield* Config.schema(ServiceSettings.fields.historySize, "TELEMETRY_HISTORY_SIZE").pipe(
        Config.withDefault(serviceDefaults.historySize)
      )
      const traceSample = yield* Config.schema(
        Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
        "TRACE_SAMPLE"
      ).pipe(Config.withDefault(0.25))
      const slowQueryMs = yield* Config.schema(bounded(0, 60000), "SLOW_QUERY_MS").pipe(Config.withDefault(100))

      const batchSize = yield* Config.schema(bounded(1, 4096), "TELEMETRY_BATCH_SIZE").pipe(Config.withDefault(512))
      const flushMs = yield* Config.schema(bounded(100, 60000), "TELEMETRY_FLUSH_MS").pipe(Config.withDefault(1000))
      const metricsMs = yield* Config.schema(bounded(1000, 600000), "TELEMETRY_METRICS_MS").pipe(
        Config.withDefault(15000)
      )
      const perMinute = yield* Config.schema(ServiceSettings.fields.exportPerMinute, "TELEMETRY_EXPORT_PER_MINUTE")
        .pipe(Config.withDefault(serviceDefaults.exportPerMinute))

      const directToken = yield* optional(Config.Redacted("AXIOM_DIRECT_TOKEN"))
      const direct =
        directToken !== undefined && endpoint === "https://" + (yield* Config.schema(domain, "AXIOM_DOMAIN"))
          ? {
            token: directToken,
            logs: yield* Config.schema(dataset, "AXIOM_LOGS"),
            traces: yield* Config.schema(dataset, "AXIOM_TRACES"),
            metrics: yield* Config.schema(dataset, "AXIOM_METRICS")
          }
          : undefined

      const errorProvider = yield* Config.schema(Schema.Literals(["internal", "sentry", "axiom"]), "ERROR_PROVIDER")
        .pipe(Config.withDefault("internal"))
      const errors = errorProvider === "internal"
        ? { provider: errorProvider }
        : errorProvider === "sentry"
        ? { provider: errorProvider, dsn: yield* Config.Redacted("ERROR_DSN") }
        : {
          provider: errorProvider,
          domain: yield* Config.schema(domain, "AXIOM_DOMAIN"),
          dataset: yield* Config.schema(dataset, "AXIOM_ERRORS"),
          token: yield* Config.Redacted("AXIOM_ERROR_TOKEN")
        }
      const errorMaps = yield* Config.String("ERROR_MAPS").pipe(Config.withDefault("dist/telemetry-maps"))

      const axiom = {
        readToken: yield* optional(Config.Redacted("AXIOM_READ_TOKEN")),
        domain: yield* optional(Config.schema(domain, "AXIOM_DOMAIN")),
        logs: yield* optional(Config.schema(dataset, "AXIOM_LOGS")),
        traces: yield* optional(Config.schema(dataset, "AXIOM_TRACES"))
      }

      return {
        provider,
        endpoint,
        environment,
        logs: { stdout: levels[stdout], output: levels[output] },
        http: { mode, slowMs },
        historySize,
        traceSample,
        slowQueryMs,
        export: { batchSize, flushMs, metricsMs, perMinute },
        direct,
        errors,
        errorMaps,
        axiom
      }
    })
  )
}
