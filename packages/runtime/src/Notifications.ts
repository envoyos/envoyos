/**
 * Owner-scoped installed notification delivery.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import { Failure, ServiceError } from "@envoyos/sdk/Intelligence"
import { NotificationReason, Notifications, Preference, Receipt } from "@envoyos/sdk/Notifications"
import { Effect, Layer, Schema } from "effect"

import { InstalledSession } from "./Installed.ts"

/**
 * Provide this layer inside the current installed request.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const notifications = Layer.effect(
  Notifications,
  Effect.gen(function*() {
    const session = yield* InstalledSession

    const invoke = Effect.fnUntraced(function*<S extends Schema.Top>(
      operation: string,
      resource: string,
      payload: Schema.Json,
      success: S
    ) {
      const result = yield* session.invoke(operation, resource, payload).pipe(
        Effect.mapError((error) =>
          new ServiceError({ reason: error instanceof AccessDenied ? "Denied" : "Unavailable" })
        )
      )

      if (Schema.is(Failure)(result)) {
        return yield* new ServiceError({
          reason: Schema.is(NotificationReason)(result.failure) ? result.failure : "Unavailable"
        })
      }

      return yield* Schema.decodeUnknownEffect(success)(result).pipe(
        Effect.mapError(() => new ServiceError({ reason: "Malformed" }))
      )
    })

    return Notifications.of({
      send: Effect.fn("Notifications.send")(function*(alert) {
        return yield* invoke("notifications.send", alert.category, alert, Receipt)
      }),
      // `*` asks for every declared category.
      preferences: Effect.fn("Notifications.preferences")(function*(category) {
        return yield* invoke("notifications.preferences", category ?? "*", null, Schema.Array(Preference))
      })
    })
  })
)
