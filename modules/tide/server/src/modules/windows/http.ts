import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { ReplyWindows } from "./ReplyWindows.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const WindowsHandlers = HttpApiBuilder.group(
  TideApi,
  "windows",
  Effect.fn(function*(handlers) {
    const windows = yield* ReplyWindows

    return handlers.handleAll({
      list: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* windows.list(user.id, query)
      })
    })
  })
)
