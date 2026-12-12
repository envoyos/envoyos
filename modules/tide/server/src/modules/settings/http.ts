import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { UserSettings } from "./UserSettings.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SettingsHandlers = HttpApiBuilder.group(
  TideApi,
  "settings",
  Effect.fn(function*(handlers) {
    const settings = yield* UserSettings

    return handlers.handleAll({
      get: Effect.fn(function*() {
        const user = yield* requireScope("read")
        return yield* settings.get(user.id)
      }),
      update: Effect.fn(function*({ payload }) {
        const user = yield* requireScope("write")
        return yield* settings.update(user.id, payload)
      })
    })
  })
)
