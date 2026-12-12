import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requestClient } from "../audit/AuditLog.ts"
import { requireScope, requireSession } from "../auth/Authentication.ts"
import { Captures } from "../capture/Captures.ts"
import { AccountOverviews } from "./AccountOverviews.ts"
import { Accounts } from "./Accounts.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const AccountsHandlers = HttpApiBuilder.group(
  TideApi,
  "accounts",
  Effect.fn(function*(handlers) {
    const accounts = yield* Accounts
    const captures = yield* Captures
    const overviews = yield* AccountOverviews
    // Captures from this X account, uploaded before the user added it, are parsed again for it, in the background: the
    // answer doesn't wait, and a failure is logged.
    const attribute = (userId: Parameters<typeof captures.attributePending>[0]) =>
      captures.attributePending(userId).pipe(
        Effect.catchCause((cause) => Effect.logError("Couldn't attribute captures to a new account", cause)),
        Effect.forkDetach,
        Effect.asVoid
      )

    return handlers.handleAll({
      list: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* accounts.list(user.id, { archived: query.archived === "true" })
      }),
      overview: Effect.fn(function*() {
        const user = yield* requireScope("read")
        return yield* overviews.list(user.id)
      }),
      get: Effect.fn(function*({ params }) {
        const user = yield* requireScope("read")
        return yield* accounts.get(user.id, params.id)
      }),
      goal: Effect.fn(function*({ params }) {
        const user = yield* requireScope("read")
        return yield* overviews.goal(user.id, params.id)
      }),
      create: Effect.fn(function*({ payload }) {
        const user = yield* requireScope("write")
        const account = yield* accounts.create(user.id, payload)
        yield* attribute(user.id)
        return account
      }),
      update: Effect.fn(function*({ params, payload }) {
        const user = yield* requireScope("write")
        return yield* accounts.update(user.id, params.id, payload)
      }),
      archive: Effect.fn(function*({ params }) {
        const user = yield* requireScope("write")
        return yield* accounts.archive(user.id, params.id)
      }),
      restore: Effect.fn(function*({ params }) {
        const user = yield* requireScope("write")
        const account = yield* accounts.restore(user.id, params.id)
        yield* attribute(user.id)
        return account
      }),
      delete: Effect.fn(function*({ params }) {
        const { user } = yield* requireSession
        yield* accounts.remove(user.id, params.id, yield* requestClient)
      })
    })
  })
)
