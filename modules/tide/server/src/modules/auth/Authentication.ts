import { Authentication, CurrentUser, type Scope, SESSION_SCOPES, sessionCookie } from "@envoyos/tide-domain/Auth"
import { Forbidden, Unauthenticated } from "@envoyos/tide-domain/Errors"
import type { DeviceId } from "@envoyos/tide-domain/Ids"
import type { Origin } from "@envoyos/tide-domain/Origin"
import * as Effect from "effect/Effect"
import { HttpServerRequest } from "effect/http"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { LiveCredentials } from "../../platform/http/Caller.ts"
import { Devices } from "../devices/Devices.ts"
import { Users } from "../users/Users.ts"
import { TideAccess } from "./TideAccess.ts"

/**
 * Share a single credential lookup across rate limiting, idempotency and the endpoint, never across requests.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const LiveCredentialsLive = Layer.effect(
  LiveCredentials,
  Effect.gen(function*() {
    const access = yield* TideAccess
    const devices = yield* Devices
    const users = yield* Users
    const checked = new WeakMap<HttpServerRequest.HttpServerRequest, CurrentUser["Service"]>()

    const resolve = Effect.fnUntraced(function*(request: HttpServerRequest.HttpServerRequest) {
      const existing = checked.get(request)
      if (existing) return existing

      const authorization = request.headers.authorization
      const cookie = request.cookies[sessionCookie.key]
      if (cookie !== undefined && authorization !== undefined) return yield* new Unauthenticated()

      if (cookie) {
        const owner = yield* access.owner(request)
        const user = yield* users.ensure(owner.id)
        return { id: user.id, scopes: SESSION_SCOPES, via: { _tag: "Session", fresh: owner.fresh } } as const
      }

      if (!authorization?.startsWith("Bearer ")) return yield* new Unauthenticated()
      const device = yield* devices.live(authorization.slice("Bearer ".length))
      if (Option.isNone(device)) return yield* new Unauthenticated()

      return {
        id: device.value.userId,
        scopes: device.value.scopes,
        via: { _tag: "Device", device: device.value.id }
      } as const
    })

    return LiveCredentials.of({
      resolve: (request) => resolve(request).pipe(Effect.tap((user) => Effect.sync(() => checked.set(request, user))))
    })
  })
)

/**
 * Both security schemes use the same request so a mixed credential cannot fall back to the other scheme.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const AuthenticationLive = Layer.effect(
  Authentication,
  Effect.gen(function*() {
    const credentials = yield* LiveCredentials
    const authenticate: Authentication["Service"]["session"] = Effect.fnUntraced(function*(httpEffect) {
      const caller = yield* credentials.resolve(yield* HttpServerRequest.HttpServerRequest)
      yield* Effect.annotateCurrentSpan("user.id", caller.id)
      return yield* Effect.provideService(httpEffect, CurrentUser, caller)
    })

    return Authentication.of({ session: authenticate, device: authenticate })
  })
)

/**
 * The signed-in user, if they hold `scope`; `Forbidden { missingScope }` otherwise.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const requireScope = Effect.fnUntraced(function*(scope: Scope) {
  const user = yield* CurrentUser
  if (!user.scopes.includes(scope)) return yield* new Forbidden({ reason: "missingScope" })
  return user
})

/**
 * The signed-in user and their session, when they call from a browser; `Forbidden { sessionRequired }` for a device
 * token, which never manages sessions or devices.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const requireSession = Effect.gen(function*() {
  const user = yield* CurrentUser
  if (user.via._tag !== "Session") return yield* new Forbidden({ reason: "sessionRequired" })
  return { user, fresh: user.via.fresh }
})

/**
 * The device calling and its user, when it calls with a device token; `Forbidden { deviceRequired }` for a browser.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const requireDevice = Effect.gen(function*() {
  const user = yield* CurrentUser
  if (user.via._tag !== "Device") return yield* new Forbidden({ reason: "deviceRequired" })
  return { user, device: user.via.device as DeviceId }
})

/**
 * The owner making a change: from a browser, or from one of their devices.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const requestOwner = Effect.gen(function*() {
  const user = yield* CurrentUser
  const owner: Origin = user.via._tag === "Device"
    ? { kind: "owner", deviceId: user.via.device as DeviceId }
    : { kind: "owner" }
  return owner
})
