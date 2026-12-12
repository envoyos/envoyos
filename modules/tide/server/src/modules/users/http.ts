import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireSession } from "../auth/Authentication.ts"
import { StoredMedia } from "../media/StoredMedia.ts"
import { Users } from "./Users.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MeHandlers = HttpApiBuilder.group(
  TideApi,
  "me",
  Effect.fn(function*(handlers) {
    const users = yield* Users
    const media = yield* StoredMedia

    return handlers.handleAll({
      photo: Effect.fn(function*() {
        const { user } = yield* requireSession
        return { image: yield* users.photo(user.id) }
      }),
      setPhoto: Effect.fn(function*({ payload }) {
        const { user } = yield* requireSession
        yield* users.setPhoto(user.id, payload.image)
      }),
      storage: Effect.fn(function*() {
        const { user } = yield* requireSession
        return yield* media.usageOf(user.id)
      }),
      rename: Effect.fn(function*({ payload }) {
        const { user } = yield* requireSession
        return yield* users.rename(user.id, payload.name).pipe(Effect.orDie)
      })
    })
  })
)
