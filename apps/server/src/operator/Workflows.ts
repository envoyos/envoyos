/**
 * Operator commands for workflow runs, schedules, worker machines and approvals.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { DeviceId, RunId } from "@envoyos/sdk/Identifiers"
import * as Approvals from "@envoyos/workflows/Approvals"
import { jobs as declaredJobs } from "@envoyos/workflows/Jobs"
import * as Machines from "@envoyos/workflows/Machines"
import * as Runs from "@envoyos/workflows/Runs"
import * as Schedules from "@envoyos/workflows/Schedules"
import { Console } from "effect"
import { Argument, Command, Flag } from "effect/cli"

import { id, key } from "./Arguments.ts"
import { asOwner, asOwnerTransaction, print } from "./Owner.ts"

const run = Argument.String("id").pipe(Argument.withSchema(RunId))
const device = Argument.String("id").pipe(Argument.withSchema(DeviceId))

/**
 * The `runs` command group.
 *
 * @internal
 */
export const runs = Command.make("runs").pipe(Command.withSubcommands([
  Command.make("list", {}, () => print(Runs.list())),
  Command.make("inspect", { id: run }, ({ id }) => print(Runs.inspect(id))),
  Command.make("cancel", { id: run }, ({ id }) => asOwner((actor) => Runs.cancel(id, actor))),
  Command.make("retry", { id: run, key }, ({ id, key }) => asOwner(() => Runs.retry(id, key))),
  Command.make(
    "signal",
    { id: run, generation: Flag.Int("generation") },
    ({ id, generation }) => asOwner((actor) => Approvals.signal(id, actor, generation, "continue"))
  )
]))

/**
 * The `schedules` command group.
 *
 * @internal
 */
export const schedules = Command.make("schedules").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwner((actor) => Schedules.list(actor))),
  Command.make("history", { id }, ({ id }) => asOwner((actor) => Schedules.history(actor, id))),
  ...(["pause", "resume", "delete"] as const).map((action) =>
    Command.make(
      action,
      { id, revision: Flag.Int("revision") },
      ({ id, revision }) => asOwner((actor) => Schedules.change(actor, id, revision, action))
    )
  ),
  Command.make(
    "trigger",
    { id, key },
    ({ id, key }) => asOwner((actor, apps) => Schedules.trigger(actor, id, key, Runs.submitScheduled, apps))
  )
]))

/**
 * The `machines` command group.
 *
 * @internal
 */
export const machines = Command.make("machines").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwnerTransaction(Machines.list())),
  Command.make("inspect", { id: device }, ({ id }) => asOwnerTransaction(Machines.list(id))),
  Command.make(
    "configure",
    { id: device, capacity: Flag.Int("capacity") },
    ({ id, capacity }) => asOwnerTransaction(Machines.configure(id, ["image.checksum"], capacity))
  ),
  ...(["drain", "resume"] as const).map((action) =>
    Command.make(action, { id: device }, ({ id }) => asOwnerTransaction(Machines.drain(id, action === "drain")))
  ),
  Command.make("revoke", { id: device }, ({ id }) => asOwnerTransaction(Machines.revoke(id)))
]))

/**
 * The `approvals` command group.
 *
 * @internal
 */
export const approvals = Command.make("approvals").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwner((actor) => Approvals.list(actor))),
  ...(["approve", "reject"] as const).map((action) =>
    Command.make(
      action,
      { id, digest: Flag.String("digest") },
      ({ id, digest }) => asOwner((actor) => Approvals.decide(id, actor, digest, action))
    )
  )
]))

/**
 * The `jobs` command group.
 *
 * @internal
 */
export const jobs = Command.make("jobs").pipe(
  Command.withSubcommands([Command.make("list", {}, () => Console.log(JSON.stringify(declaredJobs)))])
)
