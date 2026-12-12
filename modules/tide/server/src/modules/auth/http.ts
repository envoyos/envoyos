import { TideApi } from "@envoyos/tide-domain/Api"
import { SignedIn } from "@envoyos/tide-domain/api/AuthApi"
import { CurrentUser } from "@envoyos/tide-domain/Auth"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { Users } from "../users/Users.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SessionHandlers = HttpApiBuilder.group(
  TideApi,
  "session",
  Effect.fn(function*(handlers) {
    const users = yield* Users

    return handlers.handleAll({
      current: Effect.fn(function*() {
        const caller = yield* CurrentUser
        const user = yield* users.get(caller.id).pipe(Effect.orDie)
        return new SignedIn({ user, scopes: caller.scopes, via: caller.via._tag === "Session" ? "session" : "device" })
      })
    })
  })
)
