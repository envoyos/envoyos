/**
 * Offline migrator-only entry point. Never log the enrollment input or decoder errors.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Database } from "@envoyos/database/Database"
import { minimumPasswordLength } from "@envoyos/protocol/Identity"
import { Cause, Console, Effect, Layer, Option, Redacted, Schema, Stdio, Stream } from "effect"
import { Prompt } from "effect/cli"

import { ReplacementError, replaceOwner } from "./modules/recovery/Replacement.ts"

// Why the operator's input stopped the recovery before or during verification. `Unverified` covers every other
// failure, so no decoder or database error can echo the submitted password.
class OwnerRecoveryError extends Schema.TaggedError<OwnerRecoveryError>()("OwnerRecoveryError", {
  reason: Schema.Literals(["NotInteractive", "PasswordsDiffer", "OriginalOnline", "Unverified"])
}) {}

const request = Effect.gen(function*() {
  if (process.argv[2] === "--interactive") {
    if (!process.stdin.isTTY) return yield* new OwnerRecoveryError({ reason: "NotInteractive" })
    const username = yield* Prompt.String({ message: "New owner username" })
    const password = yield* Prompt.Hidden({ message: `New password, ${minimumPasswordLength} to 128 characters` })
    const confirm = yield* Prompt.Hidden({ message: "Repeat new password" })
    if (Redacted.value(confirm) !== Redacted.value(password)) {
      return yield* new OwnerRecoveryError({ reason: "PasswordsDiffer" })
    }
    if (!(yield* Prompt.Confirm({ message: "Are the original host and all old workers offline?" }))) {
      return yield* new OwnerRecoveryError({ reason: "OriginalOnline" })
    }
    return { snapshot: process.argv[3], username, password: Redacted.value(password) }
  }

  const stdin = (yield* Stdio.Stdio).stdin
  return yield* stdin.pipe(
    Stream.decodeText(),
    Stream.mkString,
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Unknown)))
  )
})

Effect.gen(function*() {
  const held = yield* replaceOwner(Redacted.make(yield* request))
  yield* Console.log("Owner login verified. Held for review", held)
}).pipe(
  Effect.provide(Database.offline.pipe(Layer.provideMerge(NodeServices.layer))),
  // The recovered cluster stays isolated after any failure. Only refusals that quote no input keep their reason.
  Effect.catchCause((cause) => {
    const error = Cause.findErrorOption(cause)
    const known = Option.isSome(error) &&
      (error.value instanceof OwnerRecoveryError || error.value instanceof ReplacementError)

    return Effect.fail(known ? error.value : new OwnerRecoveryError({ reason: "Unverified" }))
  }),
  NodeRuntime.runMain
)
