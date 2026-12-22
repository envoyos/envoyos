/**
 * Server implementations of the authentication middleware declared in `@envoyos/api/Security`. Each one checks its
 * credential before the endpoint decodes params or reads the body. The implementations live in `security/` by
 * credential; this module composes them.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Public } from "@envoyos/api/Security"
import { Layer } from "effect"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { deviceBearer, workerBearer } from "./security/Bearers.ts"
import { identityGate } from "./security/IdentityGate.ts"
import { signedRelay } from "./security/Relay.ts"
import { freshSignIn, memberSession, ownerSession } from "./security/Sessions.ts"
import { shareGrant } from "./security/Shares.ts"

/**
 * Admits every caller.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const publicAccess = Layer.succeed(Public, (httpEffect) => httpEffect)

/**
 * Every middleware implementation, for the API role to provide once.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)

  return Layer.mergeAll(
    ownerSession(apps),
    memberSession(apps),
    freshSignIn,
    shareGrant(config),
    workerBearer,
    deviceBearer,
    signedRelay,
    identityGate(config),
    publicAccess
  )
}
