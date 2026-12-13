/**
 * Host-only administration commands. Run inside the private installation directory.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Schedule } from "effect"
import { Argument, Command, Flag } from "effect/cli"

import { example } from "./Configuration.ts"
import { init } from "./Init.ts"
import { installation } from "./Installation.ts"
import { type Action, operate, tick } from "./Lifecycle.ts"
import { runtime } from "./Runtime.ts"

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

/**
 * Forward arguments to the trusted operator command in the installed server.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const operator = (args: ReadonlyArray<string>) => exclusive(Effect.gen(function*() {
  const host = yield* installation
  if (!host.state) return yield* Effect.fail("Run deploy first.")

  const db = yield* runtime(host, host.state.current)

  return yield* db.compose("exec", "-T", "server", "node", "apps/server/dist/Operator.js", ...args)
}))

const execute = (action: Action) => exclusive(installation.pipe(Effect.flatMap((host) => operate(host, action))))

const simple = (
  action: "deploy" | "doctor" | "backup" | "rollback" | "stop" | "start" | "restart" | "bootstrap",
  description: string
) => Command.make(action, {}, () => execute({ action })).pipe(Command.withDescription(description))

const toggle = (action: "enable" | "disable") =>
  Command.make(action, { app: Argument.String("app") }, ({ app }) => execute({ action, app }))

/**
 * Manage apps from the host installation directory.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const hostAppCommands = [
  Command.make(
    "installed",
    { json: Flag.Boolean("json").pipe(Flag.withDefault(false)) },
    ({ json }) => execute({ action: "list", json })
  ).pipe(
    Command.withDescription("List the local release catalog and enabled apps")
  ),
  toggle("enable"),
  toggle("disable")
] as const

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

/**
 * Run these operations on the Docker host, inside the installation directory.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const hostCommands = [
  init,
  config.pipe(Command.withDescription("Validate, review or apply local settings")),
  simple("deploy", "Install the signed release on this host"),
  simple("doctor", "Check local services and the sign-in route"),
  simple("start", "Start the installation"),
  simple("stop", "Stop the installation"),
  simple("restart", "Restart the installation and wait for service health"),
  simple("bootstrap", "Issue an owner enrollment secret"),
  update.pipe(Command.withDescription("Check, plan or apply an OS update")),
  simple("backup", "Create a cold PostgreSQL backup"),
  restore.pipe(Command.withDescription("Restore a backup into a new database volume")),
  simple("rollback", "Return to the previous schema-compatible release"),
  service.pipe(Command.withDescription("Process Console requests and monitor the update channel"))
] as const
