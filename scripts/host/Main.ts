/**
 * Host-only administration commands. Run inside the private installation directory.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { ConfigProvider, Console, Effect, FileSystem, Schedule } from "effect"
import { Argument, Command, Flag } from "effect/cli"

import { example } from "./Configuration.ts"
import { initialize, installation } from "./Installation.ts"
import { type Action, operate, tick } from "./Lifecycle.ts"

declare const __OSCTL_VERSION__: string

const init = Command.make("init", {
  domain: Flag.String("domain"),
  feed: Flag.String("feed"),
  key: Flag.String("key"),
  channel: Flag.Literals("channel", ["stable", "beta"]).pipe(Flag.withDefault("stable" as const)),
  mode: Flag.Literals("mode", ["notify", "auto"]).pipe(Flag.withDefault("notify" as const)),
  port: Flag.Int("port").pipe(Flag.withDefault(8080)),
  valkey: Flag.Boolean("valkey").pipe(Flag.withDefault(false))
}, initialize)

const exclusive = <A, E, R>(job: Effect.Effect<A, E, R>) => Effect.scoped(Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  yield* Effect.acquireRelease(
    fs.makeDirectory(".operation").pipe(
      Effect.mapError(() => "Host is busy or the installation directory is not writable.")
    ),
    () => fs.remove(".operation").pipe(Effect.orDie)
  )
  return yield* job
}))
const execute = (action: Action) => exclusive(installation.pipe(Effect.flatMap((host) => operate(host, action))))
const simple = (action: "deploy" | "doctor" | "backup" | "rollback" | "stop" | "start" | "bootstrap") =>
  Command.make(action, {}, () => execute({ action }))
const toggle = (action: "enable" | "disable") =>
  Command.make(action, { app: Argument.String("app") }, ({ app }) => execute({ action, app }))
const apps = Command.make("apps").pipe(Command.withSubcommands([
  Command.make("list", {}, () => execute({ action: "list" })),
  toggle("enable"),
  toggle("disable")
]))
const update = Command.make("update").pipe(Command.withSubcommands([
  Command.make("check", {}, () => execute({ action: "check" })),
  Command.make("plan", {}, () => execute({ action: "plan" })),
  Command.make("apply", { version: Argument.String("version") }, ({ version }) => execute({ action: "apply", version }))
]))
const config = Command.make("config").pipe(Command.withSubcommands([
  ...(["validate", "plan", "apply"] as const).map((mode) =>
    Command.make(mode, {}, () => execute({ action: "config", mode }))
  ),
  Command.make("example", {
    full: Flag.Boolean("full").pipe(Flag.withDefault(false)),
    app: Flag.String("app").pipe(Flag.withDefault(""))
  }, ({ full, app }) => example(full, app))
]))
const restore = Command.make(
  "restore",
  { id: Argument.String("backup"), confirm: Flag.Boolean("confirm").pipe(Flag.withDefault(false)) },
  ({ id, confirm }) =>
    confirm
      ? execute({ action: "restore", id })
      : Effect.fail("Restore replaces all current database records. Pass --confirm.")
)
const service = Command.make(
  "service",
  { once: Flag.Boolean("once").pipe(Flag.withDefault(false)) },
  ({ once }) =>
    once ? exclusive(tick) : exclusive(tick).pipe(
      Effect.catch((error) => Console.error(error).pipe(Effect.delay("1 minute"))),
      Effect.repeat(Schedule.spaced("5 seconds"))
    )
)
Command.make("osctl").pipe(
  Command.withSubcommands([
    init,
    config,
    simple("deploy"),
    simple("doctor"),
    simple("start"),
    simple("stop"),
    simple("bootstrap"),
    apps,
    update,
    simple("backup"),
    restore,
    simple("rollback"),
    service
  ]),
  Command.run({ version: typeof __OSCTL_VERSION__ === "string" ? __OSCTL_VERSION__ : "development" }),
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
