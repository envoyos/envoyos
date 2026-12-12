import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { Mentions } from "./Mentions.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MentionsHandlers = HttpApiBuilder.group(
  TideApi,
  "mentions",
  Effect.fn(function*(handlers) {
    const mentions = yield* Mentions

    return handlers.handleAll({
      mentions: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* mentions.mentions(user.id, { ...query, unanswered: query.unanswered === "true" })
      }),
      notifications: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* mentions.notifications(user.id, query)
      })
    })
  })
)
