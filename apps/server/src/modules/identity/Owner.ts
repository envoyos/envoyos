/**
 * Handlers for the owner's ceremonies on Home: replacing recovery codes and reviewing a pairing. `OwnerSession` admits
 * the owner and `FreshSignIn` guards new recovery codes, so a refusal here is never a lost session.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityOwner } from "@envoyos/api/Identity"
import { withInstalled } from "@envoyos/applications/Registry"
import { reviewPairing } from "@envoyos/identity/access/Devices"
import { replaceRecoveryCodes } from "@envoyos/identity/passkeys/index"
import {
  Conflict,
  Forbidden,
  FreshSignInRequired,
  Invalid,
  Missing,
  PayloadTooLarge,
  RateLimited,
  Unauthorized,
  Unavailable
} from "@envoyos/sdk/Errors"
import type { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { transact } from "../../platform/http/Request.ts"
import { declareOnly } from "./HomeSession.ts"

const declared = declareOnly(
  Invalid,
  Missing,
  Conflict,
  PayloadTooLarge,
  RateLimited,
  Unavailable,
  Forbidden,
  Unauthorized
)
const codesDeclared = declareOnly(
  Invalid,
  Missing,
  Conflict,
  PayloadTooLarge,
  RateLimited,
  Unavailable,
  Forbidden,
  Unauthorized,
  FreshSignInRequired
)

/**
 * Serves the owner's ceremonies on Home.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const ownerCeremonyRoutes = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)
  const installed = <A, E, R>(work: Effect.Effect<A, E, R>) => transact(apps, withInstalled(work))

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(identityOwner),
    "identityOwner",
    (handlers) =>
      handlers.handleAll({
        codes: () => transact(apps, replaceRecoveryCodes()).pipe(codesDeclared),
        inspect: ({ payload }) => installed(reviewPairing(payload, false)).pipe(declared),
        approve: ({ payload }) => installed(reviewPairing(payload, true)).pipe(declared)
      })
  )

  return { group: identityOwner, layer }
}
