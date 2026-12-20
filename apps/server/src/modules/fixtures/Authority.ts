/**
 * Authorization for application fixture records.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { authorize } from "@envoyos/identity/access/Devices"
import { Unauthorized } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import type { HttpServerRequest } from "effect/http"

import { appSession, context } from "../identity/BrowserSession.ts"

/**
 * Validates the scoped bearer or browser session in the record transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const authority = Effect.fnUntraced(
  function*(tx: Transaction, request: HttpServerRequest.HttpServerRequest, app: string, action: string, id: string) {
    const call = yield* context(tx, request, [app])
    const bearer = request.headers.authorization
    if (bearer !== undefined) {
      if (!bearer.startsWith("Bearer ")) return yield* new Unauthorized()
      return yield* authorize(call, bearer.slice(7), app, action, id)
    }
    const { actor } = yield* appSession(call, request, app)
    return yield* authorize({ ...call, actor }, undefined, app, action, id)
  }
)
