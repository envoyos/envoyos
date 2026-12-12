import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { Directory } from "./Directory.ts"
import { PeopleLists } from "./PeopleLists.ts"
import { PeopleStats } from "./PeopleStats.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const PeopleHandlers = HttpApiBuilder.group(
  TideApi,
  "people",
  Effect.fn(function*(handlers) {
    const directory = yield* Directory
    const lists = yield* PeopleLists
    const stats = yield* PeopleStats

    return handlers.handleAll({
      waiting: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* stats.waiting(user.id, query)
      }),
      done: Effect.fn(function*({ params, payload }) {
        const user = yield* requireScope("write")
        yield* stats.done(user.id, payload.account, params.xUserId)
      }),
      search: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* directory.search(user.id, query)
      }),
      get: Effect.fn(function*({ params }) {
        const user = yield* requireScope("read")
        return yield* directory.get(user.id, params.handle)
      }),
      history: Effect.fn(function*({ params, query }) {
        const user = yield* requireScope("read")
        return yield* directory.history(user.id, params.handle, query)
      }),
      list: Effect.fn(function*({ params, query }) {
        const user = yield* requireScope("read")
        return yield* lists.list(user.id, params.list, query)
      })
    })
  })
)
