/**
 * Offline migrator-only entry point. Never log the enrollment input or decoder errors.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Database } from "@envoyos/database/Database"
import { Console, Effect, Layer, Redacted, Schema, Stdio, Stream } from "effect"
import { Prompt } from "effect/cli"

import { replaceOwner } from "./modules/recovery/Replacement.ts"

const request = Effect.gen(function*() {
  if (process.argv[2] === "--interactive") {
    if (!process.stdin.isTTY) return yield* Effect.fail("Use an interactive terminal.")
    const username = yield* Prompt.String({ message: "New owner username" })
    const password = yield* Prompt.Hidden({ message: "New password, 12 to 128 characters" })
    const confirm = yield* Prompt.Hidden({ message: "Repeat new password" })
    if (Redacted.value(confirm) !== Redacted.value(password)) return yield* Effect.fail("Passwords differ.")
    if (!(yield* Prompt.Confirm({ message: "Are the original host and all old workers offline?" }))) {
      return yield* Effect.fail("Disconnect the original host first.")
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
  Effect.catchCause(() => Effect.fail("Owner verification failed. The recovered cluster is still isolated.")),
  NodeRuntime.runMain
)
