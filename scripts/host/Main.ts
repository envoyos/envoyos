/**
 * Host-only administration commands. Run inside the private installation directory.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Option, Redacted, Schedule, Terminal } from "effect"
import { Argument, Command, Flag, Prompt } from "effect/cli"
import { randomUUID } from "node:crypto"

import { appArchive } from "./AppArchive.ts"
import { deployApplication } from "./AppLifecycle.ts"
import { manageApplication } from "./AppManagement.ts"
import { operatorHost } from "./AppOperator.ts"
import { reconcile } from "./AppReconcile.ts"
import { recoverApplication } from "./AppRecovery.ts"
import { authorCommands } from "./AppRelease.ts"
import { readKit, streamKit } from "./BrowserKit.ts"
import { example } from "./Configuration.ts"
import { resumeCore } from "./CoreRelease.ts"
import { initializeCommand } from "./Init.ts"
import { installation } from "./Installation.ts"
import { type Action, operate, tick } from "./Lifecycle.ts"
import { recoverKit } from "./RecoverKit.ts"
import { recoverOwner } from "./Recovery.ts"
import { listPoints } from "./Replacement.ts"
import { recoverBrowser } from "./ReplacementBrowser.ts"
import { runtime } from "./Runtime.ts"

export { staticFiles } from "./StaticBundle.ts"

const exclusive = <A, E, R>(job: Effect.Effect<A, E, R>) => Effect.scoped(Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const boot = process.platform === "linux"
    ? (yield* fs.readFileString("/proc/sys/kernel/random/boot_id")).trim()
    : "host"
  const lock = ".operation"
  const staging = yield* fs.makeTempDirectoryScoped({ directory: ".", prefix: ".lock-" })

  // Rename publishes a populated directory atomically. Contenders can only remove a dead owner's unique marker.
  yield* fs.writeFileString(staging + "/" + process.pid + "." + boot + "." + randomUUID(), "")
  if (yield* fs.exists(lock)) {
    const owners = yield* fs.readDirectory(lock)
    const owner = owners[0]
    const match = owner?.match(/^(\d+)\.([a-z0-9-]+)\.[a-f0-9-]+$/)

    if (owners.length === 1 && owner && match) {
      const alive = match[2] === boot && (yield* Effect.try({
        try: () => process.kill(Number(match[1]), 0),
        catch: (error) => error instanceof Error && "code" in error && error.code === "ESRCH"
      }).pipe(Effect.catch((missing) =>
        missing
          ? Effect.succeed(false)
          : Effect.fail("Cannot verify the host lock owner.")
      )))

      if (!alive) yield* fs.remove(lock + "/" + owner)
    }
  }

  yield* Effect.acquireRelease(
    fs.rename(staging, lock).pipe(
      Effect.mapError(() => "Host is busy or the installation directory is not writable.")
    ),
    () => fs.rename(lock, staging).pipe(Effect.orDie)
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

const withConsoleKit = Effect.fnUntraced(function*<A, E, R>(
  file: string,
  use: (kit: Redacted.Redacted<Buffer>) => Effect.Effect<A, E, R>
) {
  if (!process.stdin.isTTY) return yield* Effect.fail("Open an interactive terminal for the kit passphrase.")

  const passphrase = yield* Prompt.Hidden({ message: "Recovery kit passphrase" })
  const bytes = yield* readKit(file, passphrase)

  return yield* use(Redacted.make(bytes)).pipe(Effect.ensuring(Effect.sync(() => bytes.fill(0))))
})

const execute = (action: Action) => exclusive(Effect.gen(function*() {
  const host = yield* installation

  if (yield* resumeCore(host)) {
    return yield* Effect.fail("Recovered an interrupted host operation. Review the active version and retry.")
  }

  return yield* operate(host, action)
}))

const simple = (
  action: "deploy" | "doctor" | "backup" | "rollback" | "stop" | "start" | "restart" | "bootstrap" | "kit",
  description: string
) => Command.make(action, {}, () => execute({ action })).pipe(Command.withDescription(description))

const update = Command.make("update").pipe(Command.withSubcommands([
  Command.make("check", {}, () => execute({ action: "check" })),
  Command.make("plan", {}, () => execute({ action: "plan" })),
  Command.make(
    "schedule",
    { version: Argument.String("version"), hour: Flag.Int("hour"), zone: Flag.String("zone") },
    (options) => execute({ action: "schedule", ...options })
  ),
  Command.make(
    "cancel",
    { version: Argument.String("version") },
    ({ version }) => execute({ action: "cancel", version })
  ),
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
  initializeCommand(),
  initializeCommand(execute({ action: "deploy" })),
  config.pipe(Command.withDescription("Validate, review or apply local settings")),
  Command.make("archive").pipe(Command.withSubcommands([
    Command.make("restore-files", {}, () => exclusive(Effect.gen(function*() {
      const host = yield* installation
      const fs = yield* FileSystem.FileSystem
      if (!host.state || !(yield* fs.exists("state/managed/recovered"))) {
        return yield* Effect.fail("Recover to a blank host before restoring files.")
      }
      const db = yield* runtime(host, host.state.current)
      const fields = ["ENDPOINT", "BUCKET", "REGION", "ACCESS_KEY_ID", "SECRET_ACCESS_KEY"]
        .flatMap((key) => ["-e", "RESTORE_OBJECT_" + key])
      yield* db.compose("run", "--rm", "--no-deps", "-T", ...fields, "backup", "backup", "publish-files")
    }))),
    Command.make("export", {
      slug: Argument.String("slug"),
      recipient: Flag.String("recipient"),
      identity: Flag.String("identity")
    }, (input) => exclusive(appArchive(input))),
    Command.make("verify", {
      slug: Argument.String("slug"),
      recipient: Flag.String("recipient"),
      identity: Flag.String("identity"),
      file: Flag.String("file")
    }, (input) => exclusive(appArchive(input))),
    Command.make("recover", { id: Argument.String("snapshot") }, ({ id }) => execute({ action: "recover", id })),
    ...(["now", "list", "check", "drill"] as const).map((operation) =>
      Command.make(operation, {}, () => execute({ action: "archive", operation }))
    )
  ])),
  Command.make("recover", {
    kit: Flag.String("kit"),
    snapshot: Flag.String("snapshot"),
    archive: Flag.String("archive").pipe(
      Flag.withDefault(""),
      Flag.withDescription("Copy of the local archive volume")
    ),
    fenced: Flag.Boolean("fenced").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Confirm the original host and workers are offline")
    ),
    manifest: Flag.String("manifest").pipe(
      Flag.withDefault(""),
      Flag.withDescription("Path to the signed release manifest")
    ),
    key: Flag.String("key").pipe(
      Flag.withDefault(""),
      Flag.withDescription("Trusted publisher public key for a private release")
    )
  }, (input) =>
    input.kit.endsWith(".envoyos")
      ? exclusive(withConsoleKit(input.kit, (kit) => recoverKit({ ...input, kit })))
      : exclusive(recoverKit(input))).pipe(
      Command.withDescription("Recover a matching encrypted kit and snapshot into an empty directory")
    ),
  Command.make(
    "recover-points",
    {
      kit: Flag.String("kit"),
      manifest: Flag.String("manifest").pipe(Flag.withDefault("")),
      key: Flag.String("key").pipe(Flag.withDefault(""))
    },
    (input) =>
      exclusive(
        withConsoleKit(
          input.kit,
          (kit) => listPoints(kit, input).pipe(Effect.flatMap((preview) => Console.log(JSON.stringify(preview))))
        )
      )
  ).pipe(
    Command.withDescription("List off-site recovery points matching a Console kit")
  ),
  Command.make("recover-browser", {
    port: Flag.Int("port").pipe(Flag.withDefault(28443)),
    manifest: Flag.String("manifest").pipe(Flag.withDefault("")),
    key: Flag.String("key").pipe(Flag.withDefault(""))
  }, (options) => exclusive(recoverBrowser(options))).pipe(
    Command.withDescription("Open a private recovery wizard for an empty replacement host")
  ),
  Command.make("recover-owner", {}, () => exclusive(recoverOwner)).pipe(
    Command.withDescription("Enroll the replacement owner after an offline restore")
  ),
  Command.make("kit-tar", { file: Argument.String("file") }, ({ file }) => Effect.gen(function*() {
    if (!process.stdin.isTTY || process.stdout.isTTY || !process.stderr.isTTY) {
      return yield* Effect.fail("Use a private terminal and pipe the kit directly to the recovery job.")
    }

    // Keep prompts off the pipe carrying the tar stream.
    const terminal = yield* Terminal.Terminal
    const passphrase = yield* Prompt.Hidden({ message: "Recovery kit passphrase" }).pipe(
      Effect.provideService(Terminal.Terminal, {
        ...terminal,
        display: (text) =>
          Effect.sync(() => {
            process.stderr.write(text)
          })
      })
    )

    yield* streamKit(file, passphrase)
  })).pipe(Command.withDescription("Stream a Console recovery kit to an isolated recovery job")),
  simple("kit", "Encrypt installation secrets and host state for offline recovery"),
  simple("deploy", "Install the signed release on this host"),
  Command.make("setup", {
    reopen: Flag.Boolean("reopen").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Let the first visitor claim an unowned workspace for 10 minutes")
    )
  }, ({ reopen }) => execute({ action: "setup", reopen })).pipe(
    Command.withDescription("Verify HTTPS routes and print the owner checklist")
  ),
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

const target = {
  project: Flag.String("project").pipe(Flag.withDefault("")),
  domain: Flag.String("domain").pipe(Flag.withDefault(""))
}
const deployApp = (action: "install" | "update") =>
  Command.make(
    action,
    {
      ...target,
      file: Argument.String("release"),
      origin: Flag.String("origin").pipe(Flag.withDefault("")),
      manual: Flag.Boolean("manual").pipe(Flag.withDefault(false)),
      grant: Flag.String("grant").pipe(Flag.withDefault("")),
      port: Flag.Int("port").pipe(Flag.optional),
      publisher: Flag.String("publisher").pipe(Flag.withDefault("")),
      plan: Flag.Boolean("plan").pipe(Flag.withDefault(false)),
      apply: Flag.String("apply").pipe(Flag.withDefault("")),
      finish: Flag.Boolean("finish").pipe(Flag.withDefault(false)),
      abort: Flag.Boolean("abort").pipe(Flag.withDefault(false))
    },
    (input) =>
      exclusive(
        operatorHost(input.project, input.domain).pipe(
          Effect.flatMap((host) =>
            deployApplication(host, {
              ...input,
              port: Option.getOrUndefined(input.port),
              update: action === "update"
            })
          )
        )
      )
  ).pipe(
    Command.withDescription("Review with --plan. Confirm with --apply <approval> --publisher <fingerprint>.")
  )

/** @internal */
export const applicationCommands = [
  ...authorCommands,
  Command.make(
    "recover",
    {
      slug: Argument.String("slug"),
      source: Flag.String("source"),
      core: Flag.String("core").pipe(Flag.withDefault("workspace"))
    },
    (input) =>
      exclusive(recoverApplication(input).pipe(Effect.flatMap((result) => Console.log(JSON.stringify(result)))))
  ).pipe(Command.withDescription("Extract and verify one application on an isolated restored PostgreSQL container")),
  deployApp("install"),
  deployApp("update"),
  ...(["disable", "enable", "remove", "doctor", "purge", "lock"] as const).map((action) =>
    Command.make(
      action,
      {
        ...target,
        slug: Argument.String("slug"),
        name: Flag.String("name").pipe(Flag.withDefault("")),
        confirm: Flag.String("confirm").pipe(Flag.withDefault(""))
      },
      ({ project, domain, slug, name, confirm }) =>
        exclusive(
          operatorHost(project, domain).pipe(
            Effect.flatMap((host) => manageApplication(host, action, slug, name || null, confirm))
          )
        )
    )
  ),
  Command.make(
    "list",
    target,
    ({ project, domain }) =>
      operatorHost(project, domain).pipe(
        Effect.flatMap((host) => host.request({ action: "list" })),
        Effect.flatMap((rows) => Console.log(JSON.stringify(rows, null, 2)))
      )
  ),
  Command.make(
    "sync",
    target,
    ({ project, domain }) => exclusive(operatorHost(project, domain).pipe(Effect.flatMap(reconcile)))
  )
]
