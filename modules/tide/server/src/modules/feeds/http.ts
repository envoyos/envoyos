import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { Feeds } from "./Feeds.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const FeedsHandlers = HttpApiBuilder.group(
  TideApi,
  "feeds",
  Effect.fn(function*(handlers) {
    const feeds = yield* Feeds

    return handlers.handleAll({
      mix: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* feeds.mix(user.id, query)
      }),
      trends: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* feeds.trends(user.id, query)
      }),
      recommendations: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* feeds.recommendations(user.id, query)
      }),
      niche: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* feeds.niche(user.id, query.account)
      })
    })
  })
)
