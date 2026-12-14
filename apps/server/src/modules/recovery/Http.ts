/**
 * Read checkpoint history under the system owner session.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { recovery } from "@envoyos/api/Recovery"
import { denied, Unauthorized } from "@envoyos/identity/Contract"
import { externalReports } from "@envoyos/recovery/External"
import * as Health from "@envoyos/recovery/Health"
import { RecoveryError } from "@envoyos/recovery/RecoveryPoint"
import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { session } from "../identity/BrowserSession.ts"

/**
 * Do not grant restore or storage credentials to the API server.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const recoveryRoutes = (apps: ReadonlyArray<string>) => {
  const owner = <A, E, R>(work: Effect.Effect<A, E, R>) =>
    session(apps, "system", (call) => call.actor?.kind === "owner" ? Effect.void : denied).pipe(
      Effect.andThen(work),
      Effect.catch((error) => {
        if (error instanceof Unauthorized) {
          return Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag: "Unauthorized" }, { status: 401 }))
        }
        if (error instanceof RecoveryError) {
          return Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag: "Missing" }, { status: 404 }))
        }

        return Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag: "Unavailable" }, { status: 503 }))
      })
    )

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(recovery),
    "recovery",
    (handlers) =>
      handlers.handleAll({
        status: () => owner(Effect.gen(function*() {
          const health = yield* Health.summary
          return { ...health, ...yield* externalReports }
        })),
        points: () => owner(Health.list),
        point: ({ params }) => owner(Health.inspect(params.id))
      })
  )

  return { group: recovery, layer }
}
