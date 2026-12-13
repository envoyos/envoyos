import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireSession } from "../auth/Authentication.ts"
import { Spend } from "./Spend.ts"

/**
 * Settings → AI and Home's meter: the models' status and caps, and spend by day and role, for signed-in sessions.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const AiHandlers = HttpApiBuilder.group(
  TideApi,
  "models",
  Effect.fn(function*(handlers) {
    const spend = yield* Spend

    return handlers.handleAll({
      status: Effect.fn(function*() {
        const { user } = yield* requireSession
        return yield* spend.status(user.id)
      }),
      spend: Effect.fn(function*({ query }) {
        const { user } = yield* requireSession
        return yield* spend.history(user.id, query.days ?? 30)
      })
    })
  })
)
