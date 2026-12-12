/**
 * Local enrollment entry point for an unclaimed installation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Effect, Redacted, Terminal } from "effect"

import { Unauthorized } from "../Contract.ts"
import { issueBootstrap } from "./Owner.ts"

/**
 * Displays a new enrollment secret on the operator's terminal. An enrolled owner blocks reissuance.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const printBootstrap = Effect.gen(function*() {
  const terminal = yield* Terminal.Terminal
  const token = yield* issueBootstrap.pipe(
    Effect.provide(Database.layer),
    Effect.mapError((error) =>
      error instanceof Unauthorized
        ? "An owner is already enrolled."
        : "Cannot issue an enrollment secret. Check the database connection and migrations."
    )
  )

  yield* terminal.display(Redacted.value(token) + "\n")
})
