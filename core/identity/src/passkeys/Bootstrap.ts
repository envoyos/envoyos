/**
 * Local enrollment entry point for an unclaimed installation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Conflict } from "@envoyos/sdk/Errors"
import { Effect, Redacted, Schema, Terminal } from "effect"

import { issueBootstrap } from "./Owner.ts"

/**
 * The enrollment secret was not issued: an owner is already enrolled, or the database refused the write.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class BootstrapError extends Schema.TaggedError<BootstrapError>()("BootstrapError", {
  reason: Schema.Literals(["Enrolled", "Unavailable"])
}) {
  override get message(): string {
    return this.reason === "Enrolled"
      ? "An owner is already enrolled."
      : "Cannot issue an enrollment secret. Check the database connection and migrations."
  }
}

/**
 * Displays a new enrollment secret on the operator's terminal. An enrolled owner blocks reissuance.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const printBootstrap = Effect.gen(function*() {
  const terminal = yield* Terminal.Terminal
  const token = yield* issueBootstrap().pipe(
    Effect.mapError((error) => new BootstrapError({ reason: error instanceof Conflict ? "Enrolled" : "Unavailable" }))
  )

  yield* terminal.display(Redacted.value(token) + "\n")
})
