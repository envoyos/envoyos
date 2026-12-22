/**
 * Process an immutable installed object with the host's selected adapter.
 * @stability unstable
 * @since 0.0.1
 */
import { type Job, Receipt } from "@envoyos/sdk/Processing"
import { Effect, Schema } from "effect"

import { InstalledSession } from "./Installed.ts"

/**
 * Retry using the same input and operation to get the original completed job.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const run = Effect.fn("Processing.run")(function*(resource: string, input: typeof Job.Type) {
  const session = yield* InstalledSession
  return yield* session.invoke("storage.processing.run", resource, input).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Receipt))
  )
})
