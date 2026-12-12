import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { Overlay } from "./Overlay.ts"

/**
 * tide inside X: what the extension marks on the posts and authors in view. A session or a device with `read`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const OverlayHandlers = HttpApiBuilder.group(
  TideApi,
  "overlay",
  Effect.fn(function*(handlers) {
    const overlay = yield* Overlay

    return handlers.handleAll({
      read: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* overlay.read(user.id, query)
      })
    })
  })
)
