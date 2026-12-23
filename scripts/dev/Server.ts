/**
 * Run Core directly from the checkout. Only infrastructure and installed apps need containers.
 * @stability unstable
 * @since 0.0.1
 */
import { docker } from "@envoyos/host/Docker"
import { Config, Console, Duration, Effect, Redacted, Schedule, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { createServer, isIPv4 } from "node:net"

import type { Checkout } from "./Checkout.ts"
import { DevProcessFailed, DevSetupInvalid } from "./DevError.ts"

type Environment = Record<string, string | Redacted.Redacted<string>>

const available = (host: string, port: string) =>
  Effect.callback<void, DevSetupInvalid>((resume) => {
    const socket = createServer()
    socket.once("error", () => {
      resume(Effect.fail(
        new DevSetupInvalid({
          message: `Cannot bind the API at ${host}:${port}. Stop the other dev command or set DEV_API_PORT.`
        })
      ))
    })
    socket.listen(Number(port), host, () => socket.close(() => resume(Effect.void)))
    return Effect.sync(() => {
      if (socket.listening) socket.close()
    })
  })

/**
 * Chooses the address the server binds and the upstream that containers use to reach it.
 * @internal
 */
export const address = Effect.fn("Dev.address")(function*(port: string) {
  let bind = "127.0.0.1"
  if (process.platform === "linux") {
    const engine = yield* docker(["info", "--format", "{{.OperatingSystem}}"])

    // Desktop runs its engine in a VM. Native Linux has the Docker bridge on the host. The bridge
    // is down while no container uses it, and Node lists only running interfaces, so the engine
    // decides rather than the local addresses.
    if (!engine.includes("Docker Desktop")) {
      // Newer engines may list the IPv6 range first, so read every range.
      const gateways = yield* docker([
        "network",
        "inspect",
        "bridge",
        "--format",
        "{{range .IPAM.Config}}{{.Gateway}} {{end}}"
      ])

      const gateway = gateways.split(/\s+/).find((ip) => isIPv4(ip))
      if (gateway !== undefined) bind = gateway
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
  const code = yield* child.exitCode
  if (code !== 0) {
    return yield* new DevProcessFailed({
      message: "Cannot read development provider settings. Check infrastructure/providers.yaml and " + config + ".",
      exitCode: code
    })
  }
  const model = yield* Schema.decodeUnknownEffect(providerFile)(output).pipe(
    Effect.mapError(() =>
      new DevSetupInvalid({ message: "Invalid development provider settings. Check infrastructure/providers.yaml." })
    )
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

/**
 * Runs the owner enrollment bootstrap against the development database.
 * @internal
 */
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
  if (code !== 0) {
    return yield* new DevProcessFailed({
      message: "Enrollment failed. Check that the database is running and no owner has enrolled.",
      exitCode: code
    })
  }
})

/**
 * Migrates the core database, then runs the server in watch mode.
 * @internal
 */
export const startServer = Effect.fn("Dev.startServer")(function*(
  { project, config, settings }: Checkout,
  environment: Record<string, string>,
  { connected, valkey, authority }: { connected: boolean; valkey: boolean; authority?: string | undefined },
  { bind, upstream }: { bind: string; upstream: string }
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(node("Migrate", {
    DATABASE_MIGRATION_URL: connection(settings, "migrator"),
    FIXTURES: "true"
  }))
  if (code !== 0) {
    return yield* new DevProcessFailed({
      message: "Core migration failed. Check the migration log above.",
      exitCode: code
    })
  }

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
    ...authority && { NODE_EXTRA_CA_CERTS: authority },
    ...valkey && { VALKEY_PORT: settings.VALKEY_PORT, VALKEY_PASSWORD: settings.VALKEY_PASSWORD }
  }
  yield* Console.log("Watching the EnvoyOS server and imported workspace sources on " + bind + ":" + env.PORT)
  const watcher = yield* spawner.spawn(node("main", env))
  const stopped = watcher.exitCode.pipe(
    Effect.flatMap((status) =>
      new DevProcessFailed({ message: "The API watcher stopped. Check the API log above.", exitCode: status })
    )
  )
  const edge = project + "-edge-1"
  yield* docker(["exec", edge, "wget", "-q", "-T", "2", "-O", "/dev/null", "http://" + upstream + "/health/ready"])
    .pipe(
      Effect.retry({ times: 45, schedule: Schedule.spaced("500 millis") }),
      Effect.mapError(() =>
        new DevSetupInvalid({
          message: "Caddy could not reach Core at " + upstream + ". Check the API log and Docker host networking."
        })
      ),
      Effect.raceFirst(stopped)
    )
  // `docker wait` blocks until the edge exits, which is the whole session.
  return Effect.raceFirst(stopped, docker(["wait", edge], { timeout: Duration.infinity }).pipe(Effect.asVoid))
})
