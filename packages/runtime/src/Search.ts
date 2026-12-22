/**
 * Offer an owner-only revision to the installation's local index.
 * @stability unstable
 * @since 0.0.1
 */
import type { Projection } from "@envoyos/sdk/Search"
import { Effect } from "effect"

import { InstalledSession } from "./Installed.ts"

/**
 * False means indexing was declined. Transport failures remain retryable by the outbox.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const project = Effect.fn("Search.project")(function*(row: typeof Projection.Type) {
  const session = yield* InstalledSession
  return yield* session.invoke("search.index", row.kind, row).pipe(
    Effect.map((value) => value === true),
    Effect.catchTag("AccessDenied", () => Effect.succeed(false))
  )
})
