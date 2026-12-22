/**
 * Bearer middleware for paired worker machines and terminal devices.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentDevice, CurrentMachine, DeviceBearer, WorkerBearer } from "@envoyos/api/Security"
import { Unauthorized } from "@envoyos/sdk/Errors"
import { Effect, Layer, Redacted } from "effect"
import { HttpServerRequest } from "effect/http"

// A paired device token is 32 random bytes in base64url.
const deviceToken = /^[A-Za-z0-9_-]{43}$/

// A browser always sends a cookie or an Origin on these routes, so either one marks a request that is not a device.
const deviceRequest = Effect.fnUntraced(function*(credential: Redacted.Redacted<string>) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const token = Redacted.value(credential)

  if (!deviceToken.test(token) || request.headers.origin !== undefined || request.headers.cookie !== undefined) {
    return yield* new Unauthorized()
  }

  return { token: credential }
})

/**
 * Admits a paired worker machine by its bearer token.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const workerBearer = Layer.succeed(WorkerBearer, {
  bearer: (httpEffect, { credential }) =>
    Effect.flatMap(deviceRequest(credential), (machine) => Effect.provideService(httpEffect, CurrentMachine, machine))
})

/**
 * Admits a paired terminal device by its bearer token.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const deviceBearer = Layer.succeed(DeviceBearer, {
  bearer: (httpEffect, { credential }) =>
    Effect.flatMap(deviceRequest(credential), (device) => Effect.provideService(httpEffect, CurrentDevice, device))
})
