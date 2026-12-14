/**
 * Enforce resource scope for an authenticated operation and current grants.
 * @stability experimental
 * @since 0.0.1
 */
import { AccessDenied, Grant, Operation } from "@envoyos/sdk/Access"
import { Clock, Effect, Schema } from "effect"

const validOperation = Schema.is(Operation)
const validGrant = Schema.is(Grant)
const sameOperation = Schema.toEquivalence(Operation)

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
  if (!validOperation(request)) return yield* new AccessDenied()

  const now = yield* Clock.currentTimeMillis
  const allowed = grants.some((grant) => validGrant(grant) && grant.expiresAt > now && sameOperation(request, grant))

  if (!allowed) return yield* new AccessDenied()
})
