import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { StoredMedia } from "./StoredMedia.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MediaHandlers = HttpApiBuilder.group(
  TideApi,
  "media",
  Effect.fn(function*(handlers) {
    const media = yield* StoredMedia

    return handlers.handleAll({
      link: Effect.fn(function*({ params }) {
        const user = yield* requireScope("read")
        return yield* media.link(user.id, params.id)
      })
    })
  })
)
