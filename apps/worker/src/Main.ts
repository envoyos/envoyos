/**
 * Pairs a machine, checks its approval or runs its registered workloads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpClient, NodeRuntime, NodeServices } from "@effect/platform-node"
import { Status } from "@envoyos/api/Machines"
import { ConfigProvider, Console, Effect, Schedule } from "effect"
import { Command, Flag } from "effect/cli"

import { start } from "./Execution.ts"
import { credentials, pair } from "./Pairing.ts"

const run = Effect.gen(function*() {
  const send = yield* credentials
  return yield* start(send).pipe(Effect.retry({
    while: (error) => error._tag === "WorkerError" && error.reason === "Unavailable",
    schedule: Schedule.spaced("10 seconds")
  }))
})

Command.make("worker").pipe(
  Command.withSubcommands([
    Command.make(
      "pair",
      { app: Flag.String("app"), label: Flag.String("label") },
      ({ app, label }) => pair(app, label)
    ),
    Command.make("status", {}, () => Effect.gen(function*() {
      const send = yield* credentials
      yield* Console.log(JSON.stringify(yield* send("status", {}, Status)))
    })),
    Command.make("start", {}, () => run)
  ]),
  Command.run({ version: "0.0.1" }),
  Effect.provide([NodeServices.layer, NodeHttpClient.layerNodeHttp, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
