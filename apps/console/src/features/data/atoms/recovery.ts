/**
 * Backup reports, and the credentials a restore left suspended.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { ResumableService } from "@envoyos/protocol/Recovery"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * The backup service's receipts as one flat record of readings, which `recoveryReports` groups per repository.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const recoveryStatusAtom = EnvoyosApiClient.query("recovery", "status", {
  reactivityKeys: queryKeys.recovery.list,
  timeToLive: "1 minute"
})

/**
 * The services with credentials a restore suspended and no other way back, with how many records each holds. Empty
 * once every service is resumed.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const suspendedCredentialsAtom = EnvoyosApiClient.query("recovery", "suspended", {
  reactivityKeys: queryKeys.recovery.list,
  timeToLive: "1 minute"
})

/**
 * Resume every suspended credential of one service. `count` is the number the owner reviewed: the server fails
 * `Conflict` when it changed and `Missing` when none remain, and changes nothing in either case. Needs a fresh sign-in.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const resumeCredentials = Atom.family((service: typeof ResumableService.Type) =>
  EnvoyosApiClient.runtime.fn<number>()(
    Effect.fnUntraced(function*(count) {
      const client = yield* EnvoyosApiClient

      return yield* client.recovery.resume({ payload: { service, count } }).pipe(
        endpointWrite(queryKeys.recovery.invalidate)
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
