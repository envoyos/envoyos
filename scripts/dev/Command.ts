/**
 * Checkout-specific service credentials, port assignments and Docker Compose lifecycle.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, ConfigProvider, Console, Effect, FileSystem, Path, Schema } from "effect"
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

const configure = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  const workspace = createHash("sha256").update(path.resolve(".")).digest("hex")
  // Each worktree owns its Compose resources, even if two checkouts share a directory name.
  const project = "workspace-" + workspace.slice(0, 12)

  if (!(yield* fs.exists(config))) {
    const base = 20000 + (parseInt(workspace.slice(0, 4), 16) % 30000)
    const contents = [
      `PG_PORT=${base}`,
      `S3_PORT=${base + 1}`,
      `VALKEY_PORT=${base + 2}`,
      `PG_PASSWORD=${randomBytes(24).toString("hex")}`,
      `S3_SECRET=${randomBytes(24).toString("hex")}`,
      `VALKEY_PASSWORD=${randomBytes(24).toString("hex")}`,
      ...databaseRoles.map((role) => `${role}_PASSWORD=${randomBytes(24).toString("hex")}`),
      `ALERT_TOKEN=${randomBytes(24).toString("hex")}`,
      `GRAFANA_PASSWORD=${randomBytes(24).toString("hex")}`,
      `DEV_VAULT_KEY=${randomBytes(32).toString("hex")}`,
      `TIDE_AUDIT_IP_SALT=${randomBytes(24).toString("hex")}`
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

  return { project, settings: { ...settings, HTTPS_PORT: https } }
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
    ...(telemetry || action === "down" ? ["-f", "infrastructure/telemetry/stack.yaml"] : []),
    "--env-file",
    config,
    ...(action === "down" || valkey ? ["--profile", "valkey"] : []),
    ...(action === "down" ? ["down"] : ["up", "--build", "--wait"])
  ]

  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(ChildProcess.make("docker", args, {
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
    env: { ...settings, ...valkey && { CACHE_PROVIDER: "valkey" }, EDGE_REVISION: revision },
    extendEnv: true
  }))

  if (code !== 0) {
    return yield* Effect.fail(`Docker Compose failed for ${project}. If a port is busy, change its value in ${config}.`)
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
