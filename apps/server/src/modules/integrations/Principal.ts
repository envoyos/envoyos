/**
 * Integration principals for handlers behind `OwnerSession`, built from the actor the middleware resolved.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentActor } from "@envoyos/api/Security"
import type { Principal } from "@envoyos/integrations/Authority"
import { Effect } from "effect"

import { transact } from "../../platform/http/Call.ts"
import { availableApps } from "./Installed.ts"

/**
 * The owner with every static app and every active installation with a credential, for system routes.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const ownerPrincipal = Effect.fnUntraced(function*(apps: ReadonlyArray<string>) {
  const { id, fresh } = yield* CurrentActor

  return yield* transact(apps, (call) =>
    Effect.map(availableApps(call, apps), (available): Principal => ({
      owner: id,
      fresh,
      apps: available,
      trace: call.traceId
    })))
})

/**
 * The owner limited to `apps`, for routes that one registered app serves. It reads nothing from the database.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const scopedPrincipal = Effect.fnUntraced(function*(apps: ReadonlyArray<string>) {
  const { id, fresh } = yield* CurrentActor
  const { traceId } = yield* Effect.orDie(Effect.currentSpan)

  return { owner: id, fresh, apps, trace: traceId } satisfies Principal
})
