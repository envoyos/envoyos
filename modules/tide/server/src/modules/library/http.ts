import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { Library } from "./Library.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const LibraryHandlers = HttpApiBuilder.group(
  TideApi,
  "library",
  Effect.fn(function*(handlers) {
    const library = yield* Library

    return handlers.handleAll({
      search: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* library.search(user.id, query)
      }),
      get: Effect.fn(function*({ params }) {
        const user = yield* requireScope("read")
        return yield* library.get(user.id, params.id)
      }),
      thread: Effect.fn(function*({ params }) {
        const user = yield* requireScope("read")
        return yield* library.thread(user.id, params.id)
      }),
      feed: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* library.feed(user.id, query)
      }),
      trending: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* library.trending(user.id, query)
      }),
      saved: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* library.saved(user.id, query)
      })
    })
  })
)
