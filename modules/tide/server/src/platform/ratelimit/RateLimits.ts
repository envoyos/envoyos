// Rate limits by class, as fixed windows through Effect's `RateLimiter`. Its store is in process (`ROLE=all` serves
// every request); a deployment that splits `api` across processes swaps it for Valkey's (`layerStoreRedis`), as
// bluechip does. A request past its class's limit is refused with `429` and `Retry-After`. If the store fails, reads
// go through (with a warning) and everything else is refused.
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as RateLimiter from "effect/persistence/RateLimiter"
import * as Schema from "effect/Schema"
import { Callers } from "../http/Caller.ts"

/**
 * A rate class: what a request is, for its limit.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const RateClass = Schema.Literals(["pair", "read", "write", "ingest", "mcp"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RateClass = typeof RateClass.Type

/**
 * Each class's limit per subject per window, and what the subject is.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const LIMITS: Readonly<
  Record<
    RateClass,
    { readonly limit: number; readonly window: "1 minute" | "1 hour"; readonly by: "address" | "caller" }
  >
> = {
  // Redeeming a pairing code: a code is 40 bits and lives 10 minutes, so guessing gets nowhere at 10 an hour.
  pair: { limit: 10, window: "1 hour", by: "address" },
  read: { limit: 300, window: "1 minute", by: "caller" },
  write: { limit: 60, window: "1 minute", by: "caller" },
  // The extension uploads a batch every few seconds while someone scrolls quickly.
  ingest: { limit: 120, window: "1 minute", by: "caller" },
  // An agent's tool calls over MCP, per device: generous for one agent, a stop for one stuck in a loop.
  mcp: { limit: 120, window: "1 minute", by: "caller" }
}

/**
 * Restrict pairing by address and all authenticated work by caller.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const classOf = (method: string, path: string): RateClass | undefined => {
  if (!path.startsWith("/tide/")) return undefined
  const route = path.slice("/tide".length)
  if (route === "/devices/pair") return "pair"
  if (route === "/ingest") return "ingest"
  if (method === "GET" || method === "HEAD") return "read"
  return "write"
}

/**
 * A request past its class's limit, or one refused because the limits can't be checked.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class RateLimited extends Schema.TaggedError<RateLimited>("@envoyos/tide-server/RateLimits/RateLimited")(
  "RateLimited",
  { class: RateClass, retryAfterSeconds: Schema.Int, unavailable: Schema.Boolean }
) {}

/**
 * Consumes one of `subject`'s requests of `rateClass`: fails `RateLimited` past the limit, and when the store can't
 * be reached for anything but reads.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const consume = Effect.fnUntraced(function*(rateClass: RateClass, subject: string) {
  const limiter = yield* RateLimiter.RateLimiter
  const limit = LIMITS[rateClass]
  return yield* limiter.consume({
    key: `${rateClass}:${subject}`,
    limit: limit.limit,
    window: limit.window,
    algorithm: "fixed-window"
  }).pipe(
    Effect.asVoid,
    Effect.catchTag("RateLimiterError", (error) => {
      if (error.reason._tag === "RateLimitExceeded") {
        return Effect.fail(
          new RateLimited({
            class: rateClass,
            retryAfterSeconds: Math.max(1, Math.ceil(Duration.toSeconds(error.reason.retryAfter))),
            unavailable: false
          })
        )
      }
      return rateClass === "read"
        ? Effect.logWarning("Rate limits unavailable: a read went through unlimited", error)
        : Effect.fail(new RateLimited({ class: rateClass, retryAfterSeconds: 60, unavailable: true }))
    })
  )
})

/**
 * The limiter, on a store in this process.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const RateLimiterLive = RateLimiter.layer.pipe(Layer.provide(RateLimiter.layerStoreMemory))

/**
 * The API's limits, per request, before anything else runs.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const RateLimitMiddleware = HttpRouter.middleware<{ provides: Callers }>()(
  Effect.gen(function*() {
    const callers = yield* Callers
    const limiter = yield* RateLimiter.RateLimiter

    return (httpEffect) =>
      Effect.gen(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest
        const rateClass = classOf(request.method, new URL(request.url, "http://local").pathname)
        if (rateClass === undefined) return yield* httpEffect

        // A made-up cookie or token is no caller: a request without a live one is limited by its address.
        const caller = LIMITS[rateClass].by === "address" ? callers.claimed(request) : yield* callers.verified(request)
        const subject = LIMITS[rateClass].by === "address"
          ? caller.address
          : caller.device ?? caller.session ?? caller.address
        return yield* consume(rateClass, subject).pipe(
          Effect.provideService(RateLimiter.RateLimiter, limiter),
          Effect.andThen(httpEffect),
          Effect.catchTag("RateLimited", (refused) =>
            Effect.succeed(HttpServerResponse.jsonUnsafe(
              {
                _tag: "RateLimited",
                class: refused.class,
                message: refused.unavailable ? "Try again in a minute." : "Too many requests: try again shortly."
              },
              { status: 429, headers: { "retry-after": String(refused.retryAfterSeconds) } }
            )))
        )
      }).pipe(Effect.provideService(Callers, callers))
  })
).layer
