import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { MorningBrief } from "./MorningBrief.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const BriefHandlers = HttpApiBuilder.group(
  TideApi,
  "brief",
  Effect.fn(function*(handlers) {
    const brief = yield* MorningBrief

    return handlers.handleAll({
      get: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* brief.facts(user.id, query.account, query.day)
      })
    })
  })
)
