/**
 * Run Core directly from the checkout. Only infrastructure and installed apps need containers.
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Console, Effect, Redacted, Schedule, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { createServer, isIPv4 } from "node:net"
import { networkInterfaces } from "node:os"

import { docker } from "../host/AppOperator.ts"
import type { Checkout } from "./Checkout.ts"

type Environment = Record<string, string | Redacted.Redacted<string>>

const available = (host: string, port: string) =>
  Effect.callback<void, string>((resume) => {
    const socket = createServer()
    socket.once("error", () => {
      resume(Effect.fail(`Cannot bind the API at ${host}:${port}. Stop the other dev command or set DEV_API_PORT.`))
    })
    socket.listen(Number(port), host, () => socket.close(() => resume(Effect.void)))
    return Effect.sync(() => {
      if (socket.listening) socket.close()
    })
  })

/** @internal */
export const address = Effect.fn("Dev.address")(function*(port: string) {
  let bind = "127.0.0.1"
  if (process.platform === "linux") {
    const gateway = yield* docker(["network", "inspect", "bridge", "--format", "{{(index .IPAM.Config 0).Gateway}}"])
    // Desktop runs its engine in a VM. Native Linux has the Docker bridge on the host.
    if (isIPv4(gateway) && Object.values(networkInterfaces()).flat().some((ip) => ip?.address === gateway)) {
      bind = gateway
    }
  }
  yield* available(bind, port)
  return { bind, upstream: (bind === "127.0.0.1" ? "host.docker.internal" : bind) + ":" + port }
})

const connection = (settings: Checkout["settings"], role: "runtime" | "migrator" | "engine") => {
  const password = {
    runtime: settings.RUNTIME_PASSWORD,
    engine: settings.ENGINE_PASSWORD,
    migrator: settings.MIGRATOR_PASSWORD
  }[role]
  const database = role === "engine" ? "engine" : "workspace"
  return Redacted.make(
    "postgresql://" + role + ":" + Redacted.value(password) + "@127.0.0.1:" + settings.PG_PORT + "/" + database
  )
}

const providerFile = Schema.fromJsonString(Schema.Struct({
  services: Schema.Struct({
    server: Schema.Struct({ environment: Schema.Record(Schema.String, Schema.NullOr(Schema.String)) })
  })
}))

// Ask Compose to resolve its provider allowlist without running a service or logging values.
const providers = Effect.fnUntraced(function*(config: string, environment: Record<string, string>, connected: boolean) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(ChildProcess.make("docker", [
    "compose",
    "-f",
    "infrastructure/providers.yaml",
    "--env-file",
    config,
    "config",
    "--no-consistency",
    "--format",
    "json"
  ], { env: environment, extendEnv: !connected, stderr: "inherit" }))
  const output = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)
  if ((yield* child.exitCode) !== 0) return yield* Effect.fail("Cannot read development provider settings.")
  const model = yield* Schema.decodeUnknownEffect(providerFile)(output).pipe(
    Effect.mapError(() => "Invalid development provider settings.")
  )
  const env: Environment = {}
  for (const [key, value] of Object.entries(model.services.server.environment)) {
    if (value !== null) env[key] = Redacted.make(value)
  }
  // Installations require private proof by default. A development checkout lets the browser claim the owner.
  env.OWNER_SETUP_MODE ??= "browser"
  if (!connected) {
    for (const key of ["DISABLED", "REVISION", "AI_FIXTURE_ORIGIN", "PROVIDER_FIXTURE_ORIGIN"]) {
      const value = yield* Config.String(key).pipe(Config.withDefault(""))
      if (value) env[key] = value
    }
  }
  return env
}, Effect.scoped)

const node = (file: "main" | "Bootstrap" | "Migrate", env: Environment, args: Array<string> = []) =>
  ChildProcess.make(process.execPath, [
    "--conditions=workspace-source",
    ...file === "main" ? ["--watch", "--watch-preserve-output"] : [],
    "apps/server/src/" + file + ".ts",
    ...args
  ], { env, extendEnv: false, stdout: "inherit", stderr: "inherit", forceKillAfter: "12 seconds" })

/** @internal */
export const enroll = Effect.fn("Dev.enroll")(function*(
  { config, settings }: Checkout,
  environment: Record<string, string>,
  connected: boolean,
  reopen: boolean
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const { OWNER_SETUP_MODE } = yield* providers(config, environment, connected)
  const code = yield* spawner.exitCode(node("Bootstrap", {
    DATABASE_URL: connection(settings, "runtime"),
    OWNER_SETUP_MODE
  }, reopen ? ["--reopen"] : []))
  if (code !== 0) return yield* Effect.fail("Check that the database is running and no owner has enrolled.")
})

const endpoint = Effect.fnUntraced(function*(project: string, service: string, port: number) {
  const socket = yield* docker(["port", project + "-" + service + "-1", String(port) + "/tcp"])
  if (!/^127\.0\.0\.1:\d+$/.test(socket)) return yield* Effect.fail("Expected loopback port for " + service)
  return "http://" + socket
})

/** @internal */
export const startServer = Effect.fn("Dev.startServer")(function*(
  { project, config, settings }: Checkout,
  environment: Record<string, string>,
  { connected, valkey, telemetry }: { connected: boolean; valkey: boolean; telemetry: boolean },
  { bind, upstream }: { bind: string; upstream: string }
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(node("Migrate", {
    DATABASE_MIGRATION_URL: connection(settings, "migrator"),
    FIXTURES: "true"
  }))
  if (code !== 0) return yield* Effect.fail("Core migration failed. Check the migration log above.")

  const env: Environment = {
    ...yield* providers(config, environment, connected),
    PATH: environment.PATH,
    NODE_ENV: "development",
    ENVIRONMENT: "development",
    FIXTURES: "true",
    BIND: bind,
    PORT: settings.DEV_API_PORT,
    HTTPS_PORT: settings.HTTPS_PORT,
    DEV_VAULT_KEY: settings.DEV_VAULT_KEY,
    DATABASE_URL: connection(settings, "runtime"),
    ENGINE_DATABASE_URL: connection(settings, "engine"),
    S3_PORT: settings.S3_PORT,
    S3_SECRET: settings.S3_SECRET,
    CACHE_PROVIDER: valkey ? "valkey" : "memory",
    ...valkey && { VALKEY_PORT: settings.VALKEY_PORT, VALKEY_PASSWORD: settings.VALKEY_PASSWORD }
  }
  if (telemetry) {
    env.TELEMETRY_PROVIDER = "grafana"
    env.ALERT_TOKEN = settings.ALERT_TOKEN
    env.TELEMETRY_ENDPOINT = yield* endpoint(project, "collector", 4318)
    env.PROMETHEUS_URL = yield* endpoint(project, "prometheus", 9090)
    env.LOKI_URL = yield* endpoint(project, "loki", 3100)
    env.TEMPO_URL = yield* endpoint(project, "tempo", 3200)
  }

  yield* Console.log("Watching the EnvoyOS server and imported workspace sources on " + bind + ":" + env.PORT)
  const watcher = yield* spawner.spawn(node("main", env))
  const stopped = watcher.exitCode.pipe(
    Effect.flatMap((status) => Effect.fail("API watcher exited with code " + status))
  )
  const edge = project + "-edge-1"
  yield* docker(["exec", edge, "wget", "-q", "-T", "2", "-O", "/dev/null", "http://" + upstream + "/health/ready"])
    .pipe(
      Effect.retry({ times: 45, schedule: Schedule.spaced("500 millis") }),
      Effect.mapError(() =>
        "Caddy could not reach Core at " + upstream + ". Check the API log and Docker host networking."
      ),
      Effect.raceFirst(stopped)
    )
  return Effect.raceFirst(stopped, docker(["wait", edge]).pipe(Effect.asVoid))
})
