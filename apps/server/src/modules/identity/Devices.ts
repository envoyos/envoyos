/**
 * Handlers for pairing delegated clients and for the paired terminal's snapshots.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityDevice } from "@envoyos/api/Identity"
import { CurrentDevice } from "@envoyos/api/Security"
import { pair, poll } from "@envoyos/identity/access/Devices"
import {
  Conflict,
  Forbidden,
  Invalid,
  Missing,
  PayloadTooLarge,
  RateLimited,
  Unauthorized,
  Unavailable
} from "@envoyos/sdk/Errors"
import { Effect, Redacted } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { declareOnly, homeTransaction, refusedAs } from "./HomeSession.ts"
import { terminal } from "./Terminal.ts"

const declared = declareOnly(Invalid, Missing, Conflict, PayloadTooLarge, RateLimited, Unavailable, Forbidden)
const deviceDeclared = declareOnly(
  Invalid,
  Missing,
  Conflict,
  PayloadTooLarge,
  RateLimited,
  Unavailable,
  Forbidden,
  Unauthorized
)

/**
 * Serves pairing and the terminal. A pairing started from a signed-in guest's browser is refused.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const deviceRoutes = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(identityDevice),
    "identityDevice",
    (handlers) =>
      handlers.handleAll({
        pair: ({ payload }) =>
          homeTransaction(apps, (call) => pair(call, payload)).pipe(refusedAs(() => new Forbidden()), declared),
        poll: ({ payload }) =>
          homeTransaction(apps, (call) => poll(call, payload)).pipe(refusedAs(() => new Forbidden()), declared),
        terminal: ({ payload }) =>
          Effect.flatMap(
            CurrentDevice,
            ({ token }) =>
              homeTransaction(
                apps,
                (call) =>
                  terminal(call, "Bearer " + Redacted.value(token), payload.command, config.apps, payload.options)
              )
          ).pipe(
            deviceDeclared
          )
      })
  )

  return { group: identityDevice, layer }
}
