/**
 * Owner-scoped installed notification delivery.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import { Failure, ServiceError } from "@envoyos/sdk/Intelligence"
import { NotificationReason, Notifications, Receipt } from "@envoyos/sdk/Notifications"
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

    return Notifications.of({
      send: Effect.fn("Notifications.send")(function*(alert) {
        const result = yield* session.invoke("notifications.send", alert.category, alert).pipe(
          Effect.mapError((error) =>
            new ServiceError({ reason: error instanceof AccessDenied ? "Denied" : "Unavailable" })
          )
        )

        if (Schema.is(Failure)(result)) {
          return yield* new ServiceError({
            reason: Schema.is(NotificationReason)(result.failure) ? result.failure : "Unavailable"
          })
        }

        return yield* Schema.decodeUnknownEffect(Receipt)(result)
          .pipe(
            Effect.mapError(() => new ServiceError({ reason: "Malformed" }))
          )
      })
    })
  })
)
