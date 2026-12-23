/**
 * Host-only administration commands. Run inside the private installation directory. Every command and host operation
 * fails with the errors in `HostError.ts` and no others; that module is the host's only failure vocabulary.
 * @stability unstable
 * @since 0.0.1
 */
import { Link } from "@envoyos/protocol/Agent"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Console, Effect, FileSystem, Option, Redacted, Schema, Terminal } from "effect"
import { Argument, Command, Flag, Prompt } from "effect/cli"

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
import { HostPrecondition, HostStateInvalid, HostUsage } from "./HostError.ts"
import { exclusive, unlock } from "./HostLock.ts"
import { tick } from "./HostTick.ts"
import { initializeCommand } from "./Init.ts"
import { installation } from "./Installation.ts"
import { type Action, operate } from "./Lifecycle.ts"
import { recoverKit } from "./RecoverKit.ts"
import { listBackups, recoverOwner } from "./Recovery.ts"
import { listPoints } from "./Replacement.ts"
import { recoverBrowser } from "./ReplacementBrowser.ts"
import { runtime } from "./Runtime.ts"
import { keepTicking } from "./Ticks.ts"
import { listVolumes, pruneVolumes } from "./Volumes.ts"

export { signRelease } from "./AppRelease.ts"
export { staticFiles } from "./StaticBundle.ts"

/**
 * Forward arguments to the trusted operator command in the installed server.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const operator = (args: ReadonlyArray<string>) => exclusive(Effect.gen(function*() {
  const host = yield* installation
  if (!host.state) {
    return yield* new HostPrecondition({ message: "This host has no installed release.", next: "Run envoyos deploy." })
  }

  const stack = yield* runtime(host, host.state.current)

  return yield* stack.compose(["exec", "-T", "server", "node", "apps/server/bundle/Operator.js", ...args])
}))

const withConsoleKit = Effect.fnUntraced(function*<A, E, R>(
  file: string,
  use: (kit: Redacted.Redacted<Buffer>) => Effect.Effect<A, E, R>
) {
  if (!process.stdin.isTTY) {
    return yield* new HostUsage({ message: "Open an interactive terminal for the kit passphrase." })
  }

  const passphrase = yield* Prompt.Hidden({ message: "Recovery kit passphrase" }).pipe(
    // The owner cancelled the prompt. Stop without printing a failure.
    Effect.catchTag("QuitError", () => Effect.interrupt)
  )
  const bytes = yield* readKit(file, passphrase)

  return yield* use(Redacted.make(bytes)).pipe(Effect.ensuring(Effect.sync(() => bytes.fill(0))))
})

const execute = (action: Action) => exclusive(Effect.gen(function*() {
  const host = yield* installation

  if (yield* resumeCore(host)) {
    return yield* new HostStateInvalid({
      message: "Recovered an interrupted host operation. Review the active version and retry."
    })
  }

  return yield* operate(host, action)
}))

const simple = (
  action: "deploy" | "doctor" | "rollback" | "stop" | "start" | "restart" | "bootstrap" | "kit",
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
      : Effect.fail(new HostUsage({ message: "Restore replaces all current database records. Pass --confirm." }))
)

const volumes = Command.make("volumes").pipe(Command.withSubcommands([
  Command.make("list", {}, () => Effect.flatMap(installation, listVolumes)).pipe(
    Command.withDescription("Show each Core database volume with its slot or retirement and its size")
  ),
  Command.make("prune", {}, () =>
    exclusive(Effect.gen(function*() {
      const removed = yield* pruneVolumes(yield* installation)
      if (!removed.length) yield* Console.log("No database volumes to remove.")
    }))).pipe(
      Command.withDescription("Remove retired database volumes after a later backup or 7 days")
    )
]))

const service = Command.make(
  "service",
  { once: Flag.Boolean("once").pipe(Flag.withDefault(false)) },
  ({ once }) => once ? exclusive(tick) : keepTicking(exclusive(tick), { spaced: "5 seconds", pause: "1 minute" })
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
      const recovered = yield* fs.exists("state/managed/recovered").pipe(
        Effect.mapError(() =>
          new HostStateInvalid({
            message: "Cannot read state/managed/recovered in the installation directory.",
            file: "state/managed/recovered"
          })
        )
      )
      if (!host.state || !recovered) {
        return yield* new HostPrecondition({
          message: "Restoring files needs a host recovered from a recovery kit.",
          next: "Recover to a blank host before restoring files."
        })
      }
      const stack = yield* runtime(host, host.state.current)
      const fields = ["ENDPOINT", "BUCKET", "REGION", "ACCESS_KEY_ID", "SECRET_ACCESS_KEY"]
        .flatMap((key) => ["-e", "RESTORE_OBJECT_" + key])
      yield* stack.compose(["run", "--rm", "--no-deps", "-T", ...fields, "backup", "backup", "publish-files"], {
        timeout: "2 hours"
      })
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
  ])).pipe(Command.withDescription("Back up, verify and restore application data and files off-site")),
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
      return yield* new HostUsage({ message: "Use a private terminal and pipe the kit directly to the recovery job." })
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
      }),
      Effect.catchTag("QuitError", () => Effect.interrupt)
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
  Command.make("backup", {}, () => execute({ action: "backup" })).pipe(
    Command.withSubcommands([
      Command.make("list", {}, () => Effect.flatMap(installation, listBackups)).pipe(
        Command.withDescription("Show each local backup that envoyos restore accepts")
      )
    ]),
    Command.withDescription("Create a cold PostgreSQL backup, or list the local ones")
  ),
  restore.pipe(Command.withDescription("Restore a backup into a new database volume")),
  simple("rollback", "Return to the previous schema-compatible release"),
  volumes.pipe(Command.withDescription("List or remove retired Core database volumes")),
  service.pipe(Command.withDescription("Process Console requests and monitor the update channel")),
  Command.make(
    "unlock",
    { force: Flag.Boolean("force").pipe(Flag.withDefault(false)) },
    Effect.fnUntraced(function*({ force }) {
      if (!force) {
        return yield* new HostUsage({
          message: "Check that no other envoyos command is running on this host, then pass --force."
        })
      }

      yield* unlock
    })
  ).pipe(Command.withDescription("Remove a host lock that a crashed command left behind"))
] as const

const target = {
  project: Flag.String("project").pipe(Flag.withDefault("")),
  domain: Flag.String("domain").pipe(Flag.withDefault(""))
}
const linkFlag = /^([^:]+):([^:]+):([^@]+)@(\d{1,10})(?:=([a-z]+))?$/

/**
 * Read one `--link provider:kind:name@version[=allow|ask]` flag.
 * @internal
 */
export const parseLink = (text: string) => {
  const [, provider, kind, name, version, mode] = linkFlag.exec(text) ?? []

  return Schema.decodeUnknownEffect(Link)({ provider, kind, name, version: Number(version), mode: mode ?? "allow" })
    .pipe(
      Effect.mapError(() =>
        new HostUsage({
          message:
            "Write --link as provider:kind:name@version, optionally =ask, for example notes:operation:create@1=ask."
        })
      )
    )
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
      link: Flag.String("link").pipe(
        Flag.atLeast(0),
        Flag.withDescription(
          "A use of another app to grant, as provider:kind:name@version[=allow|ask]. Repeat it for each use. " +
            "Given once or more, it replaces the review's choices; required uses stay granted. Omitted on update, " +
            "the owner's current links carry over."
        )
      ),
      confirm: Flag.String("confirm").pipe(
        Flag.atLeast(0),
        Flag.withDescription("A pending link request to this app to confirm, by its ID from --plan. Repeatable.")
      ),
      port: Flag.Int("port").pipe(Flag.optional),
      publisher: Flag.String("publisher").pipe(Flag.withDefault("")),
      plan: Flag.Boolean("plan").pipe(Flag.withDefault(false)),
      apply: Flag.String("apply").pipe(Flag.withDefault("")),
      finish: Flag.Boolean("finish").pipe(Flag.withDefault(false)),
      abort: Flag.Boolean("abort").pipe(Flag.withDefault(false))
    },
    ({ link, confirm, ...input }) =>
      Effect.gen(function*() {
        const links = yield* Effect.forEach(link, parseLink)
        if (!confirm.every(Schema.is(Uuid))) {
          return yield* new HostUsage({ message: "Confirm a link request by the ID that --plan prints." })
        }

        return yield* exclusive(
          operatorHost(input.project, input.domain).pipe(
            Effect.flatMap((host) =>
              deployApplication(host, {
                ...input,
                ...links.length && { links },
                ...confirm.length && { confirm },
                port: Option.getOrUndefined(input.port),
                update: action === "update"
              })
            )
          )
        )
      })
  ).pipe(
    Command.withDescription("Review with --plan. Confirm with --apply <approval> --publisher <fingerprint>.")
  )

/**
 * Commands that manage applications on this host.
 * @internal
 */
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
