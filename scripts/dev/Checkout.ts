/**
 * Ports and private credentials belong to one checkout and one development project.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { developmentPassword, secretHex } from "@envoyos/crypto/Random"
import { docker } from "@envoyos/host/Docker"
import { Config, ConfigProvider, Effect, FileSystem, Path, Schema } from "effect"

import { DevSetupInvalid } from "./DevError.ts"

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

/**
 * Reads or creates this checkout's development ports and credentials, and names its Compose project.
 * @internal
 */
export const configure = Effect.fn("Dev.configure")(function*(connected: boolean) {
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
      `DEV_VAULT_KEY=${secretHex()}`
    ]
    yield* fs.writeFileString(config, contents.join("\n") + "\n", { flag: "wx", mode: 0o600 })
  }

  const provider = yield* ConfigProvider.fromDotEnv({ path: config })
  const settings = yield* services.parse(provider).pipe(
    Effect.mapError(() =>
      new DevSetupInvalid({ message: `Invalid ports or credentials in ${config}. Fix or delete the file and retry.` })
    )
  )

  const https = yield* Config.String("HTTPS_PORT").pipe(
    Config.withDefault(String(Number(settings.PG_PORT) + 3))
  )
  if (!Schema.is(port)(https)) {
    return yield* new DevSetupInvalid({ message: "HTTPS_PORT must be a port number from 1000 to 65535." })
  }

  const api = yield* Config.schema(port, "DEV_API_PORT").pipe(
    Config.withDefault(String(Number(settings.PG_PORT) + 4))
  )
  const ports = [settings.PG_PORT, settings.S3_PORT, settings.VALKEY_PORT, https, api]
  if (!Schema.is(port)(api)) {
    return yield* new DevSetupInvalid({ message: "DEV_API_PORT must be a port number from 1000 to 65535." })
  }
  if (new Set(ports).size !== ports.length) {
    return yield* new DevSetupInvalid({ message: `Development ports must be distinct. Change the ports in ${config}.` })
  }

  return { project, config, settings: { ...settings, HTTPS_PORT: https, DEV_API_PORT: api } }
})

/**
 * The environment for a local Docker context, refusing a remote context or `DOCKER_HOST`.
 * @internal
 */
export const localDocker = Effect.gen(function*() {
  const socket = yield* docker(["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"])
  const override = yield* Config.String("DOCKER_HOST").pipe(Config.withDefault(""))
  if (!socket.startsWith("unix://") || override) {
    return yield* new DevSetupInvalid({ message: "Select a local Docker context and unset DOCKER_HOST." })
  }

  // Do not forward shell provider keys into a disposable installation.
  return {
    HOME: yield* Config.NonEmptyString("HOME"),
    PATH: yield* Config.NonEmptyString("PATH"),
    DOCKER_CONTEXT: yield* docker(["context", "show"])
  }
})

/**
 * A configured development checkout.
 * @internal
 */
export type Checkout = Effect.Success<ReturnType<typeof configure>>
