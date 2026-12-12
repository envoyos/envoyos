/**
 * Checkout-specific service credentials, port assignments and Docker Compose lifecycle.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, ConfigProvider, Console, Effect, FileSystem, Option, Path, Schema } from "effect"
import { Command, Flag } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { createHash, randomBytes } from "node:crypto"

import { buildFixtures } from "../fixtures/Build.ts"
import { buildProducts } from "../web/Products.ts"
import { buildSystem } from "../web/System.ts"
import { edgeConfig } from "./Edge.ts"

const config = ".env.dev.local"

const port = Schema.String.check(
  Schema.isPattern(/^[1-9][0-9]{3,4}$/),
  Schema.makeFilter((value) => Number(value) <= 65535)
)
const secret = Schema.Redacted(Schema.String.check(Schema.isPattern(/^[0-9a-f]{48}$/)))
const databaseRoles = ["RUNTIME", "MIGRATOR", "ENGINE"] as const

const services = Config.all({
  ENVOYOS_DEV_VAULT_KEY: Config.schema(
    Schema.Redacted(Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))),
    "ENVOYOS_DEV_VAULT_KEY"
  ),
  ENVOYOS_ALERT_TOKEN: Config.schema(secret, "ENVOYOS_ALERT_TOKEN"),
  ENVOYOS_GRAFANA_PASSWORD: Config.schema(secret, "ENVOYOS_GRAFANA_PASSWORD"),
  ENVOYOS_PG_PORT: Config.schema(port, "ENVOYOS_PG_PORT"),
  ENVOYOS_S3_PORT: Config.schema(port, "ENVOYOS_S3_PORT"),
  ENVOYOS_VALKEY_PORT: Config.schema(port, "ENVOYOS_VALKEY_PORT"),
  ENVOYOS_RUNTIME_PASSWORD: Config.schema(secret, "ENVOYOS_RUNTIME_PASSWORD"),
  ENVOYOS_MIGRATOR_PASSWORD: Config.schema(secret, "ENVOYOS_MIGRATOR_PASSWORD"),
  ENVOYOS_ENGINE_PASSWORD: Config.schema(secret, "ENVOYOS_ENGINE_PASSWORD"),
  ENVOYOS_PG_PASSWORD: Config.schema(secret, "ENVOYOS_PG_PASSWORD"),
  ENVOYOS_S3_SECRET: Config.schema(secret, "ENVOYOS_S3_SECRET"),
  ENVOYOS_VALKEY_PASSWORD: Config.schema(secret, "ENVOYOS_VALKEY_PASSWORD")
})

const configure = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  const workspace = createHash("sha256").update(path.resolve(".")).digest("hex")
  // Each worktree owns its Compose resources, even if two checkouts share a directory name.
  const project = "envoyos-" + workspace.slice(0, 12)

  if (!(yield* fs.exists(config))) {
    const base = 20000 + (parseInt(workspace.slice(0, 4), 16) % 30000)
    const contents = [
      `ENVOYOS_PG_PORT=${base}`,
      `ENVOYOS_S3_PORT=${base + 1}`,
      `ENVOYOS_VALKEY_PORT=${base + 2}`,
      `ENVOYOS_PG_PASSWORD=${randomBytes(24).toString("hex")}`,
      `ENVOYOS_S3_SECRET=${randomBytes(24).toString("hex")}`,
      `ENVOYOS_VALKEY_PASSWORD=${randomBytes(24).toString("hex")}`
    ]
    yield* fs.writeFileString(config, contents.join("\n") + "\n", { flag: "wx", mode: 0o600 })
  }

  // Upgrade existing checkouts without changing the credentials that initialized their volumes.
  let provider = yield* ConfigProvider.fromDotEnv({ path: config })
  const additions: Array<string> = []

  for (const role of databaseRoles) {
    const name = "ENVOYOS_" + role + "_PASSWORD"
    const value = yield* Config.option(Config.Redacted(name)).parse(provider)
    if (Option.isNone(value)) additions.push(name + "=" + randomBytes(24).toString("hex"))
  }

  for (const name of ["ENVOYOS_ALERT_TOKEN", "ENVOYOS_GRAFANA_PASSWORD"]) {
    const value = yield* Config.option(Config.Redacted(name)).parse(provider)

    if (Option.isNone(value)) additions.push(name + "=" + randomBytes(24).toString("hex"))
  }

  const vault = yield* Config.option(Config.Redacted("ENVOYOS_DEV_VAULT_KEY")).parse(provider)

  if (Option.isNone(vault)) additions.push("ENVOYOS_DEV_VAULT_KEY=" + randomBytes(32).toString("hex"))

  if (additions.length) {
    yield* fs.writeFileString(config, "\n" + additions.join("\n") + "\n", { flag: "a" })
    provider = yield* ConfigProvider.fromDotEnv({ path: config })
  }

  const settings = yield* services.parse(provider).pipe(
    Effect.mapError(() => `Invalid ports or credentials in ${config}. See docs/development.md.`)
  )

  const https = yield* Config.String("ENVOYOS_HTTPS_PORT").pipe(
    Config.withDefault(String(Number(settings.ENVOYOS_PG_PORT) + 3))
  )
  if (!Schema.is(port)(https)) return yield* Effect.fail("Invalid ENVOYOS_HTTPS_PORT")

  const ports = [settings.ENVOYOS_PG_PORT, settings.ENVOYOS_S3_PORT, settings.ENVOYOS_VALKEY_PORT, https]
  if (new Set(ports).size !== ports.length) return yield* Effect.fail("Development ports must be distinct.")

  return { project, settings: { ...settings, ENVOYOS_HTTPS_PORT: https } }
})

const compose = Effect.fn("Dev.compose")(function*(action: "up" | "down", valkey: boolean, telemetry = false) {
  const { project, settings } = yield* configure
  const { hosts, revision } = action === "up" ? yield* edgeConfig : { hosts: [], revision: "" }

  const args = [
    "compose",
    "-p",
    project,
    "-f",
    "infrastructure/compose.dev.yaml",
    "-f",
    "infrastructure/compose.edge.yaml",
    ...(valkey ? ["-f", "infrastructure/compose.valkey.dev.yaml"] : []),
    ...(telemetry || action === "down" ? ["-f", "infrastructure/compose.telemetry.yaml"] : []),
    "--env-file",
    "/dev/null",
    ...(action === "down" || valkey ? ["--profile", "valkey"] : []),
    ...(action === "down" ? ["down"] : ["up", "--build", "--wait"])
  ]

  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(ChildProcess.make("docker", args, {
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
    env: { ...settings, ENVOYOS_EDGE_REVISION: revision },
    extendEnv: true
  }))

  if (code !== 0) {
    return yield* Effect.fail(`Docker Compose failed for ${project}. If a port is busy, change its value in ${config}.`)
  }

  yield* Console.log(
    action === "down"
      ? `${project} stopped. Volumes preserved.`
      : `${project} ready on 127.0.0.1. PostgreSQL ${settings.ENVOYOS_PG_PORT}, S3 ${settings.ENVOYOS_S3_PORT}` +
        (valkey ? `, Valkey ${settings.ENVOYOS_VALKEY_PORT}` : "") +
        (telemetry ? ", Grafana on the configured loopback port" : "") +
        "\n" +
        [
          ...hosts,
          "auth.envoyos.localhost",
          "share.envoyos.localhost",
          "storage.envoyos.localhost",
          "api.envoyos.localhost"
        ].map((host) =>
          "https://" + host + ":" + settings.ENVOYOS_HTTPS_PORT + (host.startsWith("api.") ? "/docs" : "")
        ).join("\n")
  )
})

const stop = Command.make("stop", {}, () => compose("down", false)).pipe(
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
    valkey: Flag.Boolean("valkey").pipe(Flag.withDefault(false)),
    telemetry: Flag.Boolean("telemetry").pipe(Flag.withDefault(false)),
    full: Flag.Boolean("full").pipe(Flag.withDefault(false))
  },
  ({ valkey, telemetry, full }) =>
    buildFixtures.pipe(
      Effect.andThen(buildSystem),
      Effect.andThen(buildProducts()),
      Effect.andThen(compose("up", valkey || full, telemetry || full))
    )
).pipe(
  Command.withDescription("Build the applications and start local HTTPS, API and storage"),
  Command.withSubcommands([stop])
)
