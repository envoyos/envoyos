import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { Plans } from "./Plans.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const PlanHandlers = HttpApiBuilder.group(
  TideApi,
  "plan",
  Effect.fn(function*(handlers) {
    const plans = yield* Plans

    return handlers.handleAll({
      week: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* plans.week(user.id, query.account, query.start)
      }),
      timing: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* plans.timing(user.id, query)
      })
    })
  })
)
