/**
 * Deployment-level log sinks and HTTP request summaries.
 * @since 0.1.0
 */
import { Config, Effect, Schema } from "effect"

/** @internal */
export const logPolicy = Effect.gen(function*() {
  const levels = { INFO: 9, WARN: 13, ERROR: 17, FATAL: 21, OFF: 25 }
  const threshold = Schema.Literals(["INFO", "WARN", "ERROR", "FATAL", "OFF"])
  const stdout = yield* Config.schema(threshold, "LOG_LEVEL").pipe(Config.withDefault("INFO"))
  const output = yield* Config.schema(threshold, "TELEMETRY_LOG_LEVEL").pipe(Config.withDefault(stdout))
  return { stdout: levels[stdout], output: levels[output] }
})

/** @internal */
export const httpLogMode = Effect.gen(function*() {
  const environment = yield* Config.String("ENVIRONMENT").pipe(Config.withDefault("development"))
  return yield* Config.Literals(["all", "slow-or-failed", "failures", "off"], "HTTP_LOG_MODE").pipe(
    Config.withDefault(environment === "production" ? "slow-or-failed" : "all")
  )
})

/**
 * Select summaries independently of metrics, trace sampling and exception reports.
 * @category configuration
 * @stability unstable
 * @since 0.1.0
 */
export const httpLog = Effect.gen(function*() {
  const mode = yield* httpLogMode
  const slowMs = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 600000 })),
    "HTTP_SLOW_MS"
  ).pipe(Config.withDefault(1000))

  return (status: number, durationMs: number) => {
    if (mode === "off") return Effect.void
    if (status >= 500) return Effect.logError("http")
    if (status >= 400 || (mode !== "failures" && durationMs >= slowMs)) return Effect.logWarning("http")
    return mode === "all" ? Effect.logInfo("http") : Effect.void
  }
})
