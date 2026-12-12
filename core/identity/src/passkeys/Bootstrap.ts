import { Database } from "@envoyos/database/Database"
import { Effect, Redacted, Terminal } from "effect"

import { Unauthorized } from "../Contract.ts"
import { issueBootstrap } from "./Owner.ts"

/** @stability unstable */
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
