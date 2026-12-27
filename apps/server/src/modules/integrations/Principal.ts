/**
 * Integration principals for handlers behind `OwnerSession`, built from the actor the middleware resolved.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { currentTraceId } from "@envoyos/database/TraceContext"
import { RequestContext } from "@envoyos/identity/Contract"
import type { Principal } from "@envoyos/integrations/Authority"
import { Effect } from "effect"

import { currentOwner, transact } from "../../platform/http/Request.ts"
import { availableApps } from "./Installed.ts"

/**
 * The owner with every static app and every active installation with a credential, for system routes.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const ownerPrincipal = Effect.fnUntraced(function*(apps: ReadonlyArray<string>) {
  const { id, fresh } = yield* currentOwner

  return yield* transact(
    apps,
    Effect.gen(function*() {
      const { traceId } = yield* RequestContext
      return yield* Effect.map(availableApps(apps), (available): Principal => ({
        owner: id,
        fresh,
        attended: true,
        apps: available,
        trace: traceId
      }))
    })
  )
})

/**
 * The owner limited to `apps`, for routes that one registered app serves. It reads nothing from the database.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const scopedPrincipal = Effect.fnUntraced(function*(apps: ReadonlyArray<string>) {
  const { id, fresh } = yield* currentOwner
  const trace = yield* currentTraceId

  return { owner: id, fresh, attended: true, apps, trace } satisfies Principal
})
