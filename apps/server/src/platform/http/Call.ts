/**
 * Handler transactions for endpoints whose session middleware already resolved the actor.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentActor } from "@envoyos/api/Security"
import { Database } from "@envoyos/database/Database"
import type { Call } from "@envoyos/identity/Contract"
import { Forbidden } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpServerRequest } from "effect/http"

import { context } from "../../modules/identity/BrowserSession.ts"

/**
 * The owner that `OwnerSession` admitted, narrowed so its ID is an `OwnerId`. `OwnerSession` never admits a guest, so
 * the `Forbidden` branch only guards a handler mounted behind the wrong middleware.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const currentOwner = Effect.flatMap(
  CurrentActor,
  (actor) => actor.kind === "owner" ? Effect.succeed(actor) : Effect.fail(new Forbidden())
)

/**
 * Runs `work` in one transaction with a `Call` for the actor that `OwnerSession` or `MemberSession` provided. The
 * session was read in the middleware's own transaction, so a session revoked between the two reads still completes
 * this one request.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const transact = Effect.fnUntraced(
  function*<A, E, R>(apps: ReadonlyArray<string>, work: (call: Call) => Effect.Effect<A, E, R>) {
    const db = yield* Database
    const request = yield* HttpServerRequest.HttpServerRequest
    const { csrf: _csrf, ...actor } = yield* CurrentActor

    return yield* db.transaction((tx) => Effect.flatMap(context(tx, request, apps), (call) => work({ ...call, actor })))
  }
)
