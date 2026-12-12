/**
 * Local workflow administration using trusted database credentials.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { uuid } from "@envoyos/api/Contract"
import { Database } from "@envoyos/database/Database"
import { catalogue, EventError } from "@envoyos/events/Events"
import * as History from "@envoyos/events/History"
import * as Replay from "@envoyos/events/Replay"
import { type Call, denied } from "@envoyos/identity/Contract"
import { owner } from "@envoyos/identity/passkeys/Schema"
import * as Approvals from "@envoyos/workflows/Approvals"
import { JobError, jobs } from "@envoyos/workflows/Jobs"
import * as Machines from "@envoyos/workflows/Machines"
import { prune } from "@envoyos/workflows/Retention"
import * as Runs from "@envoyos/workflows/Runs"
import * as Schedules from "@envoyos/workflows/Schedules"
import { Clock, Config, ConfigProvider, Console, Effect, Option } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import { randomUUID } from "node:crypto"

import { serverConfig } from "./config/ServerConfig.ts"

const id = Argument.String("id").pipe(Argument.withSchema(uuid))
const key = Flag.String("key").pipe(Flag.withSchema(uuid))
const print = <A, E>(work: Effect.Effect<A, E, Database>) =>
  work.pipe(
    Effect.provide(Database.layer),
    Effect.mapError((error) =>
      error instanceof JobError || error instanceof EventError
        ? error.reason
        : "Operation failed. Check the owner, permissions and database configuration."
    ),
    Effect.flatMap((value) => Console.log(JSON.stringify(value)))
  )

const asOwner = <A, E>(work: (actor: string, apps: ReadonlyArray<string>) => Effect.Effect<A, E, Database>) =>
  print(Effect.gen(function*() {
    const db = yield* Database
    const [actor] = yield* db.select({ id: owner.id }).from(owner)
    if (!actor) return yield* denied
    const config = yield* serverConfig
    return yield* work(actor.id, config.apps.map((app) => app.id))
  }))

const machine = <A, E>(work: (call: Call) => Effect.Effect<A, E>) => asOwner((actor, apps) => Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  return yield* db.transaction((tx) =>
    work({ tx, actor: { id: actor, kind: "owner", fresh: true }, apps, now, origin: "local", traceId: randomUUID() })
  )
}))

const runs = Command.make("runs").pipe(Command.withSubcommands([
  Command.make("list", {}, () => print(Runs.list())),
  Command.make(
    "prune",
    { days: Flag.Int("days").pipe(Flag.withDefault(90)), apply: Flag.Boolean("apply").pipe(Flag.withDefault(false)) },
    ({ days, apply }) => asOwner(() => prune(days, apply))
  ),
  Command.make("inspect", { id }, ({ id }) => print(Runs.inspect(id))),
  Command.make("cancel", { id }, ({ id }) => asOwner((actor) => Runs.cancel(id, actor))),
  Command.make("retry", { id, key }, ({ id, key }) => asOwner(() => Runs.retry(id, key))),
  Command.make(
    "signal",
    { id, generation: Flag.Int("generation") },
    ({ id, generation }) => asOwner((actor) => Approvals.signal(id, actor, generation, "continue"))
  )
]))

const schedules = Command.make("schedules").pipe(Command.withSubcommands([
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

const machines = Command.make("machines").pipe(Command.withSubcommands([
  Command.make("list", {}, () => machine((call) => Machines.list(call))),
  Command.make("inspect", { id }, ({ id }) => machine((call) => Machines.list(call, id))),
  Command.make(
    "configure",
    { id, capacity: Flag.Int("capacity") },
    ({ id, capacity }) => machine((call) => Machines.configure(call, id, ["image.checksum"], capacity))
  ),
  ...(["drain", "resume"] as const).map((action) =>
    Command.make(action, { id }, ({ id }) => machine((call) => Machines.drain(call, id, action === "drain")))
  ),
  Command.make("revoke", { id }, ({ id }) => machine((call) => Machines.revoke(call, id)))
]))

const approvals = Command.make("approvals").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwner((actor) => Approvals.list(actor))),
  ...(["approve", "reject"] as const).map((action) =>
    Command.make(
      action,
      { id, digest: Flag.String("digest") },
      ({ id, digest }) => asOwner((actor) => Approvals.decide(id, actor, digest, action))
    )
  )
]))

const subscriber = Argument.String("subscriber")
const reason = Flag.String("reason")
const events = Command.make("events").pipe(Command.withSubcommands([
  Command.make(
    "list",
    {
      app: Flag.String("app").pipe(Flag.optional),
      name: Flag.String("name").pipe(Flag.optional),
      before: Flag.String("before").pipe(Flag.withSchema(uuid), Flag.optional)
    },
    ({ app, name, before }) =>
      asOwner(() =>
        History.list({
          ...Option.isSome(app) && { app: app.value },
          ...Option.isSome(name) && { name: name.value },
          ...Option.isSome(before) && { before: before.value }
        })
      )
  ),
  Command.make("catalogue", {}, () => Console.log(JSON.stringify(catalogue))),
  Command.make(
    "inspect",
    { id },
    ({ id }) =>
      asOwner(() =>
        Effect.all({
          event: History.inspect(id),
          deliveries: History.deliveryHistory(id),
          attempts: History.history(id),
          audit: History.decisions(id)
        })
      )
  ),
  Command.make("failures", {}, () => asOwner(() => History.deliveryHistory())),
  Command.make("subscribers", {}, () => asOwner(() => History.policies())),
  Command.make("audit", {}, () => asOwner(() => History.decisions())),
  Command.make(
    "replay",
    {
      id,
      preview: Flag.Boolean("preview").pipe(Flag.withDefault(false)),
      reason: reason.pipe(Flag.optional),
      action: Flag.Literals("action", ["retry", "rebuild", "confirmed", "absent"]).pipe(
        Flag.withDefault("retry" as const)
      ),
      target: Flag.String("subscriber").pipe(Flag.optional)
    },
    ({ id, preview, reason, action, target }) =>
      asOwner((actor) =>
        Replay.recover(id, actor, {
          preview,
          reason: Option.getOrElse(reason, () => preview ? "Preview" : ""),
          action,
          ...Option.isSome(target) && { subscriber: target.value }
        })
      )
  ),
  Command.make(
    "prune",
    { days: Flag.Int("days").pipe(Flag.optional), apply: Flag.Boolean("apply").pipe(Flag.withDefault(false)) },
    ({ days, apply }) => asOwner(() => Effect.gen(function*() {
      const retention = yield* Config.Int("ENVOYOS_EVENT_RETENTION_DAYS").pipe(Config.withDefault(30))
      return yield* Replay.prune(Option.getOrElse(days, () => retention), apply)
    }))
  ),
  ...(["pause", "resume", "drain"] as const).map((command) =>
    Command.make(
      command,
      { subscriber, reason, capacity: Flag.Int("capacity").pipe(Flag.optional) },
      ({ subscriber, reason, capacity }) =>
        asOwner((actor) =>
          Replay.configure(subscriber, actor, {
            mode: command === "pause" ? "paused" : command === "resume" ? "active" : "draining",
            reason,
            ...Option.isSome(capacity) && { capacity: capacity.value }
          })
        )
    )
  )
]))

Command.make("operator").pipe(
  Command.withSubcommands([
    Command.make("jobs").pipe(
      Command.withSubcommands([Command.make("list", {}, () => Console.log(JSON.stringify(jobs)))])
    ),
    runs,
    schedules,
    machines,
    events,
    approvals
  ]),
  Command.run({ version: "0.0.1" }),
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
