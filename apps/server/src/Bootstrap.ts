/**
 * Owner enrollment code issuance for an unclaimed installation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Database } from "@envoyos/database/Database"
import { printBootstrap } from "@envoyos/identity/passkeys/Bootstrap"
import { reopenSetup } from "@envoyos/identity/passkeys/Setup"
import { ConfigProvider, Console, Effect, Schema } from "effect"

// Why the command did nothing: it was called with other arguments, or setup could not reopen. Check the database,
// the owner and the protected setup mode when it cannot reopen.
class BootstrapError extends Schema.TaggedError<BootstrapError>()("BootstrapError", {
  reason: Schema.Literals(["Usage", "ReopenRefused"])
}) {}

const reopen = reopenSetup.pipe(
  Effect.provide(Database.layer),
  Effect.mapError(() => new BootstrapError({ reason: "ReopenRefused" })),
  Effect.andThen(Console.log("Browser setup is open for 10 minutes. Complete it now in Home or Console."))
)

const command = Effect.gen(function*() {
  if (process.argv.length === 2) return yield* printBootstrap
  if (process.argv.length === 3 && process.argv[2] === "--reopen") return yield* reopen
  return yield* new BootstrapError({ reason: "Usage" })
})

command.pipe(
  // 10A-C compile fix: printBootstrap requires Database.
  Effect.provide(Database.layer),
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
