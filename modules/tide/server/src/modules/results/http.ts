import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { HealthDaily } from "../health/HealthDaily.ts"
import { Tags } from "../tags/Tags.ts"
import { Progress } from "./Progress.ts"
import { Results } from "./Results.ts"
import { WhatWorks } from "./WhatWorks.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ResultsHandlers = HttpApiBuilder.group(
  TideApi,
  "results",
  Effect.fn(function*(handlers) {
    const results = yield* Results
    const works = yield* WhatWorks
    const tags = yield* Tags
    const progress = yield* Progress
    const health = yield* HealthDaily

    return handlers.handleAll({
      posts: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* results.posts(user.id, query)
      }),
      post: Effect.fn(function*({ params }) {
        const user = yield* requireScope("read")
        return yield* results.post(user.id, params.id)
      }),
      patterns: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* results.patterns(user.id, query)
      }),
      audience: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* results.audience(user.id, query)
      }),
      growth: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* results.growth(user.id, query)
      }),
      byTag: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* works.byTag(user.id, { account: query.account, days: Number(query.days ?? "28") })
      }),
      sources: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* works.sources(user.id, { account: query.account, days: Number(query.days ?? "28") })
      }),
      tags: Effect.fn(function*({ params, payload }) {
        const user = yield* requireScope("write")
        return yield* tags.correct(user.id, params.id, payload)
      }),
      progress: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* progress.list(user.id, query)
      }),
      health: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* health.list(user.id, { account: query.account, days: query.days ?? 28 })
      }),
      healthToday: Effect.fn(function*() {
        const user = yield* requireScope("read")
        return yield* health.today(user.id)
      }),
      bestTimes: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* works.bestTimes(user.id, query)
      })
    })
  })
)
