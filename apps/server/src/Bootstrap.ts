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
import { ConfigProvider, Console, Effect } from "effect"

const reopen = reopenSetup.pipe(
  Effect.provide(Database.layer),
  Effect.mapError(() => "Cannot reopen setup. Check the database, owner and protected setup mode."),
  Effect.andThen(Console.log("Browser setup is open for 10 minutes. Complete it now in Home or Console."))
)

const command = Effect.gen(function*() {
  if (process.argv.length === 2) return yield* printBootstrap
  if (process.argv.length === 3 && process.argv[2] === "--reopen") return yield* reopen
  return yield* Effect.fail("Expected Bootstrap.js [--reopen]")
})

command.pipe(
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
