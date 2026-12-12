import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { Cycles } from "./Cycles.ts"

/** Cycles listed when no limit is asked. */
const DEFAULT_LIMIT = 20

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const CyclesHandlers = HttpApiBuilder.group(
  TideApi,
  "cycles",
  Effect.fn(function*(handlers) {
    const cycles = yield* Cycles

    return handlers.handleAll({
      list: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* cycles.list(user.id, query.limit ?? DEFAULT_LIMIT)
      })
    })
  })
)
