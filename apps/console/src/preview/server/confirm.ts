/**
 * The `systemConfirm` group: "Confirm it's you" from Console. Preview keeps no password for Console's owner, so any
 * password of the usual length is right. A confirmation makes the panel's stale owner recent again.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import { minimumPasswordLength } from "@envoyos/protocol/Identity"
import { Invalid } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

/**
 * The `systemConfirm` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const confirmGroup = HttpApiBuilder.group(EnvoyosApi, "systemConfirm", (handlers) =>
  handlers.handleAll({
    "confirm-check": () => Effect.succeed({ ok: true as const }),
    "confirm-begin": () => Effect.succeed({ challenge: "preview", options: { challenge: "preview" } }),
    confirm: Effect.fnUntraced(function*({ payload }) {
      if ("password" in payload && payload.password.length < minimumPasswordLength) {
        return yield* new Invalid({ field: "password" })
      }

      yield* Store.configure((settings) => ({ ...settings, session: "owner" }))

      return { ok: true as const }
    })
  }))
