/**
 * Enforce resource scope for an authenticated operation and current grants.
 * @stability experimental
 * @since 0.0.1
 */
import { AccessDenied, type Grant, type Operation } from "@envoyos/sdk/Access"
import { Clock, Effect } from "effect"

/**
 * Fail with AccessDenied unless an exact grant is valid at the current Effect clock time.
 * @stability experimental
 * @category access
 * @since 0.0.1
 */
export const authorize = Effect.fn("App.authorize")(function*(
  request: typeof Operation.Type,
  grants: ReadonlyArray<typeof Grant.Type>
) {
  const now = yield* Clock.currentTimeMillis

  const allowed = grants.some((grant) =>
    grant.installation === request.installation && grant.app === request.app &&
    grant.actor === request.actor && grant.capability === request.capability &&
    grant.resource === request.resource && grant.expiresAt > now
  )

  if (!allowed) return yield* new AccessDenied()
})
