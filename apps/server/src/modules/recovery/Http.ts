/**
 * Read checkpoint history under the system owner session.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { recovery } from "@envoyos/api/Recovery"
import { externalReports } from "@envoyos/recovery/External"
import * as Health from "@envoyos/recovery/Health"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"

const failure = Failure.declare(Failure.recovery)

/**
 * Do not grant restore or storage credentials to the API server.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const recoveryRoutes = () => {
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(recovery),
    "recovery",
    (handlers) =>
      handlers.handleAll({
        status: Effect.fnUntraced(function*() {
          const health = yield* Health.summary

          return { ...health, ...yield* externalReports }
        }, failure),
        points: () => Health.list.pipe(failure),
        point: ({ params }) => Health.inspect(params.id).pipe(failure)
      })
  )

  return { group: recovery, layer }
}
