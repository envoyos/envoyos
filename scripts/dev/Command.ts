/**
 * Checkout-specific service credentials, port assignments and Docker Compose lifecycle.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { developmentPassword, secretHex } from "@envoyos/crypto/Random"
import { Config, ConfigProvider, Console, Effect, FileSystem, Path, Schema, Stream } from "effect"
import { Command, Flag } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { buildFixtures } from "../fixtures/Build.ts"
import { docker } from "../host/AppOperator.ts"
import { buildSystem } from "../web/System.ts"
import { buildImage, checkStartup, discover, prepare, register } from "./Applications.ts"
import { edgeConfig } from "./Edge.ts"
import { networks, overlay } from "./Live.ts"

const appsConfig = ".env.dev.apps.local"

const port = Schema.String.check(
  Schema.isPattern(/^[1-9][0-9]{3,4}$/),
  Schema.makeFilter((value) => Number(value) <= 65535)
)
const secret = Schema.Redacted(Schema.String.check(Schema.isPattern(/^[0-9a-f]{48}$/)))
const databaseRoles = ["RUNTIME", "MIGRATOR", "ENGINE"] as const

const services = Config.all({
  DEV_VAULT_KEY: Config.schema(
    Schema.Redacted(Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))),
    "DEV_VAULT_KEY"
  ),
  ALERT_TOKEN: Config.schema(secret, "ALERT_TOKEN"),
  GRAFANA_PASSWORD: Config.schema(secret, "GRAFANA_PASSWORD"),
  PG_PORT: Config.schema(port, "PG_PORT"),
  S3_PORT: Config.schema(port, "S3_PORT"),
  VALKEY_PORT: Config.schema(port, "VALKEY_PORT"),
  RUNTIME_PASSWORD: Config.schema(secret, "RUNTIME_PASSWORD"),
  MIGRATOR_PASSWORD: Config.schema(secret, "MIGRATOR_PASSWORD"),
  ENGINE_PASSWORD: Config.schema(secret, "ENGINE_PASSWORD"),
  PG_PASSWORD: Config.schema(secret, "PG_PASSWORD"),
  S3_SECRET: Config.schema(secret, "S3_SECRET"),
  VALKEY_PASSWORD: Config.schema(secret, "VALKEY_PASSWORD")
})

const configure = Effect.fn("Dev.configure")(function*(connected: boolean) {
  const config = connected ? appsConfig : ".env.dev.local"
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  const workspace = sha256Hex(path.resolve("."))
  // Each worktree owns its Compose resources, even if two checkouts share a directory name.
  const project = "workspace-" + workspace.slice(0, 12) + (connected ? "-apps" : "")

  if (!(yield* fs.exists(config))) {
    const base = 20000 + (parseInt(connected ? workspace.slice(4, 8) : workspace.slice(0, 4), 16) % 30000)
    const contents = [
      `PG_PORT=${base}`,
      `S3_PORT=${base + 1}`,
      `VALKEY_PORT=${base + 2}`,
      `PG_PASSWORD=${developmentPassword()}`,
      `S3_SECRET=${developmentPassword()}`,
      `VALKEY_PASSWORD=${developmentPassword()}`,
      ...databaseRoles.map((role) => `${role}_PASSWORD=${developmentPassword()}`),
      `ALERT_TOKEN=${developmentPassword()}`,
      `GRAFANA_PASSWORD=${developmentPassword()}`,
      `DEV_VAULT_KEY=${secretHex()}`
    ]
    yield* fs.writeFileString(config, contents.join("\n") + "\n", { flag: "wx", mode: 0o600 })
  }

  const provider = yield* ConfigProvider.fromDotEnv({ path: config })
  const settings = yield* services.parse(provider).pipe(
    Effect.mapError(() => `Invalid ports or credentials in ${config}. See docs/development/README.md.`)
  )

  const https = yield* Config.String("HTTPS_PORT").pipe(
    Config.withDefault(String(Number(settings.PG_PORT) + 3))
  )
  if (!Schema.is(port)(https)) return yield* Effect.fail("Invalid HTTPS_PORT")

  const ports = [settings.PG_PORT, settings.S3_PORT, settings.VALKEY_PORT, https]
  if (new Set(ports).size !== ports.length) return yield* Effect.fail("Development ports must be distinct.")

  return { project, config, settings: { ...settings, HTTPS_PORT: https } }
})

const localDocker = Effect.gen(function*() {
  const socket = yield* docker(["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"])
  const override = yield* Config.String("DOCKER_HOST").pipe(Config.withDefault(""))
  if (!socket.startsWith("unix://") || override) {
    return yield* Effect.fail("Select a local Docker context and unset DOCKER_HOST.")
  }

  // Do not forward shell provider keys into a disposable installation.
  return {
    HOME: yield* Config.NonEmptyString("HOME"),
    PATH: yield* Config.NonEmptyString("PATH"),
    DOCKER_CONTEXT: yield* docker(["context", "show"])
  }
})

const compose = Effect.fn("Dev.compose")(function*(
  options:
    {
      readonly action: "up"
      readonly valkey: boolean
      readonly telemetry: boolean
      readonly paths: ReadonlyArray<string>
      readonly seed: boolean
    }
    | { readonly action: "down"; readonly apps: boolean }
) {
  const { action } = options
  const { valkey, telemetry, paths, seed } = action === "up"
    ? options
    : { valkey: false, telemetry: false, paths: [], seed: false }
  const connected = action === "down" ? options.apps : paths.length > 0
  if (seed && !connected) return yield* Effect.fail("Use --seed with --app.")

  const environment = connected ? yield* localDocker : {}
  const { project, config, settings } = yield* configure(connected)
  const apps = yield* Effect.forEach(
    paths,
    (root, i) => discover(root, project + "-source-" + i, settings.HTTPS_PORT, settings.DEV_VAULT_KEY)
  )
  if (new Set(apps.map((app) => app.slug)).size !== apps.length) return yield* Effect.fail("Duplicate application id.")

  if (apps.length) yield* buildImage(project + "-vite", ".", "infrastructure/portable/web.Dockerfile")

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
      ...(telemetry || action === "down" ? ["-f", "infrastructure/telemetry/stack.yaml"] : []),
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
      env: { ...environment, ...settings, ...valkey && { CACHE_PROVIDER: "valkey" }, EDGE_REVISION: revision },
      extendEnv: !connected
    }))

    if (code !== 0) {
      return yield* Effect.fail(`Docker Compose failed for ${project}. Check the logs and ports in ${config}.`)
    }
  })

  const cleanup = connected ? ["--remove-orphans"] : []
  yield* run(action === "down" ? ["down", ...cleanup] : ["up", "--build", "--wait", ...cleanup])

  if (apps.length) {
    yield* Effect.forEach(apps, (app) => prepare(project, app), { discard: true })
    yield* register(project, apps)
    yield* run(["--profile", "installed", "up", "--no-deps", "--wait", ...apps.map((app) => "app-" + app.slug)]).pipe(
      Effect.tapError(() => checkStartup(project, apps))
    )

    yield* docker(["cp", project + "-edge-1:/data/caddy/pki/authorities/local/root.crt", ".envoyos/apps-root.crt"])
    yield* Console.log(
      "Local HTTPS certificate authority: .envoyos/apps-root.crt\nSet up at https://os.localhost:" +
        settings.HTTPS_PORT +
        "/ within 10 minutes of first startup. To reopen, run pnpm dev setup.\nStop: pnpm dev:stop --apps"
    )
    for (const app of apps) {
      if (!app.extension) continue
      const directory = ".envoyos/extensions/" + app.slug + "-" + sha256Hex(app.release.image).slice(0, 12)
      const fs = yield* FileSystem.FileSystem
      yield* fs.makeDirectory(directory, { recursive: true })
      yield* docker(["cp", project + "-app-" + app.slug + "-1:/app/extension/dist/.", directory])
      yield* Console.log(app.slug + " extension: " + app.extension.value + "\nLoad unpacked: " + directory)
    }
  }

  yield* Console.log(
    action === "down"
      ? `${project} stopped. Volumes preserved.`
      : `${project} ready on 127.0.0.1. PostgreSQL ${settings.PG_PORT}, S3 ${settings.S3_PORT}` +
        (valkey ? `, Valkey ${settings.VALKEY_PORT}` : "") +
        (telemetry ? ", Grafana on the configured loopback port" : "") +
        "\n" +
        [
          ...hosts,
          "share.os.localhost",
          "storage.os.localhost",
          "api.os.localhost"
        ].map((host) => "https://" + host + ":" + settings.HTTPS_PORT + (host.startsWith("api.") ? "/docs" : "")).join(
          "\n"
        )
  )
})

const setup = Command.make("setup", {
  fixtures: Flag.Boolean("fixtures").pipe(Flag.withDefault(false))
}, ({ fixtures }) => Effect.gen(function*() {
  yield* localDocker
  const { project, settings } = yield* configure(!fixtures)
  yield* docker(["exec", project + "-server-1", "node", "apps/server/dist/Bootstrap.js", "--reopen"]).pipe(
    Effect.mapError(() => "Check that the stack is running, browser setup is enabled and no owner has enrolled.")
  )
  yield* Console.log("Open https://os.localhost:" + settings.HTTPS_PORT + "/ now. Setup closes in 10 minutes.")
})).pipe(Command.withDescription("Reopen first-owner setup for this checkout. Use --fixtures for the fixture stack."))

const bootstrap = Command.make("bootstrap", {}, () => Effect.gen(function*() {
  yield* localDocker
  const { project } = yield* configure(true)
  const result = yield* docker(["exec", project + "-server-1", "node", "apps/server/dist/Bootstrap.js"]).pipe(
    Effect.mapError(() => "Start the app stack first. Existing owners can use their password or passkey.")
  )

  yield* Console.log(result.split("\n").at(-1))
})).pipe(Command.withDescription("Issue a one-time enrollment secret for this checkout's app stack"))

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
    valkey: Flag.Boolean("valkey").pipe(Flag.withDefault(false)),
    telemetry: Flag.Boolean("telemetry").pipe(Flag.withDefault(false)),
    full: Flag.Boolean("full").pipe(Flag.withDefault(false))
  },
  ({ valkey, telemetry, full, app, seed }) =>
    buildFixtures.pipe(
      Effect.andThen(buildSystem),
      Effect.andThen(compose({ action: "up", valkey: valkey || full, telemetry: telemetry || full, paths: app, seed }))
    )
).pipe(
  Command.withDescription("Build the applications and start local HTTPS, API and storage"),
  Command.withSubcommands([stop, setup, bootstrap])
)
