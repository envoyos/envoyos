import { Invalidation } from "@envoyos/tide-server/modules/events/LiveEvents"
import { Clock, Effect, Layer, Stream } from "effect"
import { randomUUID } from "node:crypto"

import { LiveUpdates } from "../live/LiveUpdates.ts"

/**
 * Send only invalidation hints across processes. The Tide account and post IDs stay in the local event.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const tideInvalidation = Layer.effect(
  Invalidation,
  Effect.gen(function*() {
    const updates = yield* LiveUpdates
    const source = randomUUID()

    return Invalidation.of({
      publish: (name) => Effect.flatMap(Clock.currentTimeMillis, (revision) => updates.publish({
        app: "tide",
        resource: "workspace",
        id: source,
        name,
        revision
      })),
      changes: Stream.unwrap(Effect.map(
        updates.subscribe((hint) => hint.app === "tide" && hint.resource === "workspace" && hint.id !== source),
        (read) =>
          Stream.fromEffectRepeat(read).pipe(
            Stream.filter(({ refresh, hints }) => refresh || hints.length > 0),
            Stream.map(() => ({ _tag: "Refresh" } as const))
          )
      ))
    })
  })
)
