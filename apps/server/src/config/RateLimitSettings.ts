/**
 * Request admission budgets and the client identity they count against.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer, Option, Schema } from "effect"

/**
 * Request classes with their own per-minute budget, each set by `RATE_LIMIT_<CLASS>_RPM`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const rateLimitBuckets = [
  "worker",
  "security",
  "bootstrap",
  "read",
  "write",
  "docs",
  "webhooks",
  "mcp",
  "oauth",
  "installed",
  "telemetry"
] as const

const perMinute = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000000 }))

const make = Effect.gen(function*() {
  const client = yield* Config.Literals(["peer", "forwarded", "cloudflare"], "RATE_LIMIT_CLIENT").pipe(
    Config.withDefault("peer")
  )
  const provider = yield* Config.Literals(["memory", "valkey", "postgres"], "RATE_LIMIT_PROVIDER").pipe(
    Config.withDefault("memory")
  )

  const limits: Partial<Record<typeof rateLimitBuckets[number], number>> = {}
  for (const bucket of rateLimitBuckets) {
    const limit = yield* Config.option(Config.schema(perMinute, "RATE_LIMIT_" + bucket.toUpperCase() + "_RPM"))

    if (Option.isSome(limit)) limits[bucket] = limit.value
  }

  return { client, provider, limits }
})

/**
 * Which address identifies a client, which store counts requests, and the per-minute budgets the operator set. A
 * class without a configured budget keeps the server default.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class RateLimitSettings extends Context.Service<RateLimitSettings, Effect.Success<typeof make>>()(
  "@envoyos/server/RateLimitSettings"
) {
  static readonly layer = Layer.effect(RateLimitSettings, make)
}
