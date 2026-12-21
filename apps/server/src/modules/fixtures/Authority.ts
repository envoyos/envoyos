/**
 * Authorization for application fixture records: the owner, or a paired client scoped to the app, action and record.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction, type Transaction } from "@envoyos/database/Database"
import { devices } from "@envoyos/identity/access/Schema"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Forbidden, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { and, eq, gt, isNotNull } from "drizzle-orm"
import { Effect } from "effect"
import type { HttpServerRequest } from "effect/http"

import { context } from "../../platform/http/Request.ts"
import { appSession } from "../identity/BrowserSession.ts"

/**
 * Checks the owner or an active device's app, action and resource scope. Returns the principal for the
 * operation.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const authorize = Effect.fn("Access.authorize")(function*(
  token: string | undefined,
  app: string,
  action: string,
  resource: string
) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { apps, now } = yield* RequestContext

  if (!apps.includes(app)) return yield* new Missing()
  if (action !== "read" && action !== "create") return yield* new Invalid({ field: "action" })
  if (token === undefined) {
    if (!actor) return yield* new Unauthorized()
    if (actor.kind !== "owner") return yield* new Forbidden()
    return actor.id
  }

  const [device] = yield* tx.select().from(devices).where(and(
    eq(devices.tokenDigest, sha256Base64Url(token)),
    eq(devices.app, app),
    eq(devices.revoked, false),
    isNotNull(devices.owner),
    gt(devices.expires, now)
  )).for("update")
  if (!device) return yield* new Unauthorized()
  if (!device.actions.includes(action) || (device.resource !== null && device.resource !== resource)) {
    return yield* new Forbidden()
  }

  if (device.lastUse === null || now - device.lastUse >= 60_000) {
    yield* tx.update(devices).set({ lastUse: now }).where(eq(devices.id, device.id))
  }

  return device.kind + "/" + device.id
})

/**
 * Validates the scoped bearer or browser session in the record transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const authority = Effect.fnUntraced(
  function*(tx: Transaction, request: HttpServerRequest.HttpServerRequest, app: string, action: string, id: string) {
    const inRequest = yield* context(tx, request, [app])
    const bearer = request.headers.authorization
    if (bearer !== undefined) {
      if (!bearer.startsWith("Bearer ")) return yield* new Unauthorized()
      return yield* inRequest(authorize(bearer.slice(7), app, action, id))
    }
    const { actor } = yield* inRequest(appSession(request, app))
    return yield* inRequest(authorize(undefined, app, action, id).pipe(Effect.provideService(CurrentActor, actor)))
  }
)
