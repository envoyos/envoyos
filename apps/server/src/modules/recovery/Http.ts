/**
 * Read backup reports under the system owner session.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { recovery } from "@envoyos/api/Recovery"
import { externalReports } from "@envoyos/recovery/External"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import * as RecoveryFailure from "./Failure.ts"

const failure = Failure.declare(RecoveryFailure.recovery)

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
        status: () => externalReports.pipe(failure)
      })
  )

  return { group: recovery, layer }
}
