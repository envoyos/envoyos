/**
 * Per-operation authorization using the caller's current trusted identity.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied, Authority } from "@envoyos/sdk/Access"
import type { Manifest } from "@envoyos/sdk/Manifest"
import { Effect } from "effect"

import { authorize } from "./Access.ts"

/**
 * Resolve authority at execution time. Wrap each privileged write or stream resumption separately.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const runAuthorized = Effect.fn("Session.runAuthorized")(function*<M extends Manifest, A, E, R>(
  manifest: M,
  capability: NoInfer<M["capabilities"]["required" | "optional"][number]>,
  resource: string,
  operation: Effect.Effect<A, E, R>
) {
  const { required, optional } = manifest.capabilities
  const { installation, app, actor, grants } = yield* (yield* Authority).current

  if (app !== manifest.id || (!required.includes(capability) && !optional.includes(capability))) {
    return yield* new AccessDenied()
  }

  yield* authorize({ installation, app, actor, capability, resource }, grants)

  return yield* operation
})
