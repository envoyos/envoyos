import { TideApi } from "@envoyos/tide-domain/Api"
import { EXTENSION_SCOPES } from "@envoyos/tide-domain/Auth"
import { DeviceAccount, DeviceIdentity } from "@envoyos/tide-domain/devices/Device"
import { Forbidden } from "@envoyos/tide-domain/Errors"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { Accounts } from "../accounts/Accounts.ts"
import { requestClient } from "../audit/AuditLog.ts"
import { requireDevice, requireSession } from "../auth/Authentication.ts"
import { Users } from "../users/Users.ts"
import { Devices } from "./Devices.ts"

const freshOwner = Effect.gen(function*() {
  const { fresh, user } = yield* requireSession
  if (!fresh) return yield* new Forbidden({ reason: "freshRequired" })

  return user
})

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const DevicesHandlers = HttpApiBuilder.group(
  TideApi,
  "devices",
  Effect.fn(function*(handlers) {
    const devices = yield* Devices
    const users = yield* Users
    const accounts = yield* Accounts

    return handlers.handleAll({
      list: Effect.fn(function*() {
        const { user } = yield* requireSession
        return yield* devices.list(user.id)
      }),
      me: Effect.fn(function*() {
        const { device, user } = yield* requireDevice
        const mine = yield* devices.list(user.id)
        const visible = user.scopes.includes("read") ? yield* accounts.list(user.id) : []

        return new DeviceIdentity({
          // A live token's device exists: the middleware just found it.
          device: mine.find((candidate) => candidate.id === device)!,
          user: yield* users.get(user.id).pipe(Effect.orDie),
          accounts: visible.map((account) =>
            new DeviceAccount({
              id: account.id,
              handle: account.handle,
              xUserId: account.xUserId,
              verified: account.verifiedAt !== null
            })
          )
        })
      }),
      create: Effect.fn(function*({ payload }) {
        const user = yield* freshOwner
        if (payload.scopes.some((scope) => scope !== "read" && scope !== "write")) {
          return yield* new Forbidden({ reason: "missingScope" })
        }

        return yield* devices.create(user.id, payload, yield* requestClient)
      }),
      pairing: Effect.fn(function*({ payload }) {
        const user = yield* freshOwner
        if (payload.scopes.some((scope) => !EXTENSION_SCOPES.includes(scope))) {
          return yield* new Forbidden({ reason: "missingScope" })
        }

        return yield* devices.pairing(user.id, payload)
      }),
      rename: Effect.fn(function*({ params, payload }) {
        const { user } = yield* requireSession
        return yield* devices.rename(user.id, params.id, payload.name, yield* requestClient)
      }),
      revoke: Effect.fn(function*({ params }) {
        const user = yield* freshOwner
        yield* devices.revoke(user.id, params.id, yield* requestClient)
      })
    })
  })
)

/**
 * Redeeming a pairing code: no session or token, limited per address (`platform/ratelimit/RateLimits.ts`).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const PairingHandlers = HttpApiBuilder.group(
  TideApi,
  "pairing",
  Effect.fn(function*(handlers) {
    const devices = yield* Devices

    return handlers.handleAll({
      pair: Effect.fn(function*({ payload }) {
        return yield* devices.pair(payload.code, yield* requestClient)
      })
    })
  })
)
