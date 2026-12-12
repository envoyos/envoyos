import { TideApi } from "@envoyos/tide-domain/Api"
import { ExperimentDetail } from "@envoyos/tide-domain/api/ExperimentsApi"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { Experiments } from "./Experiments.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ExperimentsHandlers = HttpApiBuilder.group(
  TideApi,
  "experiments",
  Effect.fn(function*(handlers) {
    const experiments = yield* Experiments

    return handlers.handleAll({
      list: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* experiments.list(user.id, query)
      }),
      get: Effect.fn(function*({ params }) {
        const user = yield* requireScope("read")
        return new ExperimentDetail(yield* experiments.get(user.id, params.id))
      }),
      abandon: Effect.fn(function*({ params }) {
        const user = yield* requireScope("write")
        return yield* experiments.abandon(user.id, params.id)
      })
    })
  })
)
