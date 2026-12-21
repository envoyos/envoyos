/**
 * HTTP server timeouts and process-wide admission limits.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer, Schema } from "effect"

const milliseconds = (maximum: number) => Schema.Int.check(Schema.isBetween({ minimum: 100, maximum }))

const make = Effect.gen(function*() {
  const requestTimeout = yield* Config.schema(milliseconds(600000), "HTTP_REQUEST_TIMEOUT_MS").pipe(
    Config.withDefault(15000)
  )
  const headersTimeout = yield* Config.schema(milliseconds(requestTimeout), "HTTP_HEADERS_TIMEOUT_MS").pipe(
    Config.withDefault(Math.min(10000, requestTimeout))
  )
  const idleTimeout = yield* Config.schema(milliseconds(600000), "HTTP_IDLE_TIMEOUT_MS").pipe(
    Config.withDefault(30000)
  )
  const drainTimeout = yield* Config.schema(milliseconds(600000), "HTTP_DRAIN_TIMEOUT_MS").pipe(
    Config.withDefault(5000)
  )
  const readyTimeout = yield* Config.schema(milliseconds(600000), "HTTP_READY_TIMEOUT_MS").pipe(
    Config.withDefault(1000)
  )

  const maxConcurrency = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 4096 })),
    "HTTP_MAX_CONCURRENCY"
  ).pipe(Config.withDefault(64))
  const bodyBudget = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1024 * 1024, maximum: 1024 * 1024 * 1024 })),
    "HTTP_BODY_BUDGET_BYTES"
  ).pipe(Config.withDefault(64 * 1024 * 1024))

  return { requestTimeout, headersTimeout, idleTimeout, drainTimeout, readyTimeout, maxConcurrency, bodyBudget }
})

/**
 * HTTP settings in milliseconds, plus the concurrent request limit and the byte budget for admitted request bodies.
 * The headers timeout never exceeds the request timeout.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class HttpSettings extends Context.Service<HttpSettings, Effect.Success<typeof make>>()(
  "@envoyos/server/HttpSettings"
) {
  static readonly layer = Layer.effect(HttpSettings, make)
}
