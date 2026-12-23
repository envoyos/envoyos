/**
 * Start the checkout services and supervise the local API.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { docker } from "@envoyos/host/Docker"
import { Console, Effect, FileSystem, Path, Stream } from "effect"
import { Command, Flag } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { buildFixtures } from "../fixtures/Build.ts"
import { buildKit, buildSystem } from "../web/System.ts"
import { buildImage, checkStartup, discover, prepare, register } from "./Applications.ts"
import { configure, localDocker } from "./Checkout.ts"
import { DevProcessFailed, DevUsage } from "./DevError.ts"
import { edgeConfig } from "./Edge.ts"
import { networks, overlay } from "./Live.ts"
import { address, enroll, startServer } from "./Server.ts"

const compose = Effect.fn("Dev.compose")(function*(
  options:
    {
      readonly action: "up"
      readonly valkey: boolean
      readonly paths: ReadonlyArray<string>
      readonly seed: boolean
      readonly linkAll: boolean
    }
    | { readonly action: "down"; readonly apps: boolean }
) {
  const { action } = options
  const { valkey, paths, seed, linkAll } = action === "up"
    ? options
    : { valkey: false, paths: [], seed: false, linkAll: false }
  const connected = action === "down" ? options.apps : paths.length > 0
  if (seed && !connected) return yield* new DevUsage({ message: "Use --seed with --app." })
  if (linkAll && paths.length < 2) return yield* new DevUsage({ message: "Use --link-all with two or more --app." })

  const environment = yield* localDocker
  const checkout = yield* configure(connected)
  const { project, config, settings } = checkout
  const api = action === "up" ? yield* address(settings.DEV_API_PORT) : undefined
  const apps = yield* Effect.forEach(
    paths,
    (root, index) => discover(root, project + "-source-" + index, settings.HTTPS_PORT, settings.DEV_VAULT_KEY)
  )
  if (new Set(apps.map((app) => app.slug)).size !== apps.length) {
    return yield* new DevUsage({
      message: "Two --app directories declare the same application ID. Pass each app once."
    })
  }

  if (apps.length) yield* buildImage(project + "-vite", ".", "infrastructure/portable/web.Dockerfile", "development")

  const { hosts, revision } = action === "up" ? yield* edgeConfig(apps) : { hosts: [], revision: "" }
  const extra = apps.length
    ? yield* overlay(project, apps, settings.HTTPS_PORT, seed)
    : connected
    ? JSON.stringify({ networks, services: { edge: { networks: Object.keys(networks) } } })
    : undefined
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const run = Effect.fnUntraced(function*(command: Array<string>) {
    const args = [
      "compose",
      "-p",
      project,
      "-f",
      "infrastructure/compose.dev.yaml",
      ...extra ? ["-f", "-"] : [],
      "--env-file",
      config,
      ...(action === "down" || valkey ? ["--profile", "valkey"] : []),
      ...command
    ]
    const code = yield* spawner.exitCode(ChildProcess.make("docker", args, {
      stdin: extra ? Stream.make(Buffer.from(extra)) : "inherit",
      stdout: "inherit",
      stderr: "inherit",
      env: { ...environment, ...settings, API_UPSTREAM: api?.upstream, EDGE_REVISION: revision },
      extendEnv: !connected
    }))

    if (code !== 0) {
      return yield* new DevProcessFailed({
        message: `Docker Compose failed for ${project}. Check the logs and ports in ${config}.`,
        exitCode: code
      })
    }
  })

  if (!api) {
    yield* run(["down", "--remove-orphans"])
    return yield* Console.log(project + " stopped. Volumes preserved.")
  }

  yield* run(["up", "--wait", "--remove-orphans"])
  // Core calls local apps on their edge origins, such as reference resolution, so it trusts the edge's local authority.
  const authority = ".envoyos/apps-root.crt"
  if (apps.length) yield* docker(["cp", project + "-edge-1:/data/caddy/pki/authorities/local/root.crt", authority])
  const trusted = apps.length ? (yield* Path.Path).resolve(authority) : undefined
  const watch = yield* startServer(checkout, environment, { connected, valkey, authority: trusted }, api)

  if (apps.length) {
    yield* Effect.forEach(apps, (app) => prepare(project, app), { discard: true })
    yield* register(project, apps, settings.DEV_VAULT_KEY, linkAll)
    yield* run(["--profile", "installed", "up", "--no-deps", "--wait", ...apps.map((app) => "app-" + app.slug)]).pipe(
      Effect.tapError(() => checkStartup(project, apps))
    )

    yield* Console.log("Local HTTPS certificate authority: " + authority)
    for (const app of apps) {
      if (!app.extension) continue
      const directory = ".envoyos/extensions/" + app.slug + "-" + sha256Hex(app.release.image).slice(0, 12)
      const fs = yield* FileSystem.FileSystem
      yield* fs.makeDirectory(directory, { recursive: true })
      yield* docker(["cp", project + "-app-" + app.slug + "-1:/app/extension/dist/.", directory])
      yield* Console.log(app.slug + " extension: " + app.extension.value + "\nLoad unpacked: " + directory)
    }
  }

  const links = [...hosts, "share.os.localhost", "storage.os.localhost", "api.os.localhost"].map(
    (host) => "https://" + host + ":" + settings.HTTPS_PORT + (host.startsWith("api.") ? "/docs" : "")
  )
  yield* Console.log(
    `${project} ready on 127.0.0.1. PostgreSQL ${settings.PG_PORT}, S3 ${settings.S3_PORT}` +
      (valkey ? `, Valkey ${settings.VALKEY_PORT}` : "") +
      "\n" + links.join("\n") +
      "\nSet up at https://os.localhost:" + settings.HTTPS_PORT +
      "/ within 10 minutes of first startup. To reopen, run pnpm dev setup" + (connected ? " --apps" : "") + "." +
      "\nCtrl+C stops the API. To stop all services run pnpm dev:stop" + (connected ? " --apps" : "") + "."
  )
  yield* watch
}, Effect.scoped)

const setup = Command.make("setup", {
  apps: Flag.Boolean("apps").pipe(Flag.withDefault(false))
}, ({ apps }) => Effect.gen(function*() {
  const checkout = yield* configure(apps)
  yield* enroll(checkout, yield* localDocker, apps, true)
  yield* Console.log("Open https://os.localhost:" + checkout.settings.HTTPS_PORT + "/ now. Setup closes in 10 minutes.")
})).pipe(
  Command.withDescription(
    "Reopen first-owner setup for this checkout. Use --apps for the stack pnpm dev --app started."
  )
)

const bootstrap = Command.make("bootstrap", {
  apps: Flag.Boolean("apps").pipe(Flag.withDefault(false))
}, ({ apps }) => Effect.gen(function*() {
  yield* enroll(yield* configure(apps), yield* localDocker, apps, false)
})).pipe(Command.withDescription("Issue a one-time enrollment secret for this checkout. Use --apps as for setup."))

const stop = Command.make(
  "stop",
  { apps: Flag.Boolean("apps").pipe(Flag.withDefault(false)) },
  ({ apps }) => compose({ action: "down", apps })
).pipe(
  Command.withDescription("Stop this checkout's services and preserve volumes")
)

/**
 * Builds the fixture apps and starts this checkout's services. The stop subcommand preserves their volumes.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const dev = Command.make(
  "dev",
  {
    app: Flag.Directory("app", { mustExist: true }).pipe(
      Flag.atLeast(0),
      Flag.withDefault([]),
      Flag.withDescription("Add a trusted local SDK web app. Repeat for each checkout.")
    ),
    seed: Flag.Boolean("seed").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Ask installed apps to create examples on first use.")
    ),
    linkAll: Flag.Boolean("link-all").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Grant every use one local app declares of another. Development only.")
    ),
    valkey: Flag.Boolean("valkey").pipe(Flag.withDefault(false))
  },
  ({ valkey, app, seed, linkAll }) =>
    buildFixtures.pipe(
      // Preview specs open the local edge, and a budget breach is the build's to report, not a reason to stop dev.
      Effect.andThen(app.length ? buildKit : buildSystem({ preview: true, enforce: false })),
      Effect.andThen(compose({ action: "up", valkey, paths: app, seed, linkAll }))
    )
).pipe(
  Command.withDescription("Start local HTTPS and storage, then watch the API sources"),
  Command.withSubcommands([stop, setup, bootstrap])
)
