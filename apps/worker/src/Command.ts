/**
 * Pairs a machine, checks its approval or runs its registered workloads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Status } from "@envoyos/api/Machines"
import { Console, Effect, Schedule } from "effect"
import { Command, Flag } from "effect/cli"

import { WorkerConfig } from "./config/WorkerConfig.ts"
import { start } from "./Execution.ts"
import { credentials, pair } from "./Pairing.ts"

const run = Effect.gen(function*() {
  const send = yield* credentials

  return yield* start(send).pipe(Effect.retry({
    while: (error) => error._tag === "WorkerError" && error.reason === "Unavailable",
    schedule: Schedule.spaced("10 seconds")
  }))
})

/**
 * The `worker` command group the CLI mounts as `envoyos worker`: `pair` enrolls this machine for an app, `status`
 * prints its approval and heartbeat, and `start` runs registered workloads, retrying every 10 seconds while the
 * installation is unavailable. Reads `WorkerConfig` from the environment.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const worker = Command.make("worker").pipe(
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
  Command.provide(WorkerConfig.layer)
)
