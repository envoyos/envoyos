/**
 * Render fixed Compose services. No field in an application descriptor selects a mount, command or privilege.
 * @stability unstable
 * @since 0.0.1
 */
import { Release } from "@envoyos/applications/Release"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Managed } from "@envoyos/protocol/Agent"
import { presets, ResourceLimits } from "@envoyos/protocol/DiagnosticsHost"
import { Config, Effect, FileSystem, Schema } from "effect"

import { databaseName } from "./AppDatabase.ts"
import { budgetSql, migrationConnections } from "./ConnectionBudget.ts"
import { docker, psql } from "./Docker.ts"
import { composeSettings } from "./Environment.ts"
import { CapacityExceeded, HostBusy, HostStateInvalid, ReleaseRejected, RemoteUnavailable } from "./HostError.ts"
import { write, writeText } from "./Installation.ts"

/**
 * The Caddy site block that proxies an app origin to its upstream container.
 * @internal
 */
export const applicationProxy = (origin: string, upstream: string, managed = false) => `${origin} {
  ${managed ? "import ownership\n  import security" : ""}
  @buffered {
    not header Range *
    not header Accept *text/event-stream*
    not path */live
  }
  encode @buffered gzip {
    match {
      header Content-Type text/html*
      header Content-Type text/css*
      header Content-Type text/javascript*
      header Content-Type text/plain*
      header Content-Type application/javascript*
      header Content-Type application/json*
      header Content-Type application/manifest+json*
      header Content-Type image/svg+xml*
    }
  }
  header ?Cache-Control "private, no-store"
  reverse_proxy ${upstream}
}
`

/**
 * The deployment record the host keeps for an installed application.
 * @internal
 */
export const Deployment = Schema.Struct({
  id: Managed.fields.id,
  project: Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,62}$/)),
  slug: Release.fields.manifest.fields.id,
  version: Release.fields.version,
  origin: Schema.String,
  issuer: Schema.String,
  image: Release.fields.image,
  manual: Schema.Boolean,
  static: Schema.optionalKey(Schema.Literal(true)),
  database: Release.fields.manifest.fields.database,
  outbound: Release.fields.manifest.fields.outbound,
  managed: Schema.optionalKey(Schema.Boolean),
  port: Schema.Int.check(Schema.isBetween({ minimum: 1024, maximum: 65535 }))
})

/**
 * A decoded deployment record.
 * @internal
 */
export type Deployment = typeof Deployment.Type

// A restored cluster retains installation UUIDs. Never reuse the original host's containers or networks.
/**
 * The Compose project and resource name prefix of an app on this installation.
 * @internal
 */
export function workload(app: Deployment) {
  return databaseName(app.id) + "_" + sha256Hex(app.project).slice(0, 16)
}

/**
 * Read the app's saved resource limits, or the standard preset with the profile's recommended pool.
 * @internal
 */
export const resourceLimits = Effect.fnUntraced(function*(path: string, profile?: Deployment["database"]) {
  const fs = yield* FileSystem.FileSystem
  const file = path + "/resources.json"
  const unreadable = () => new HostStateInvalid({ message: "Cannot read the app resource limits.", file })
  if (!(yield* fs.exists(file).pipe(Effect.mapError(unreadable)))) {
    return { ...presets.Standard, connections: profile?.recommended ?? presets.Standard.connections }
  }
  return yield* fs.readFileString(file).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(ResourceLimits))),
    Effect.mapError(unreadable)
  )
})

/**
 * The rejection for a connection pool the signed database profile does not allow, if any.
 * @internal
 */
export function poolProblem(profile: Deployment["database"], connections: number) {
  if (!profile) {
    return new ReleaseRejected({
      message: "Review rejected. Choose a release with signed database requirements.",
      reason: "Version"
    })
  }
  if (connections < profile.minimum) {
    return new CapacityExceeded({
      message: "Plan rejected. Raise the pool to at least " + profile.minimum +
        " connections before applying this release.",
      required: profile.minimum,
      available: connections
    })
  }
}

/**
 * Read the app's resource limits and fail when the pool exceeds its signed profile.
 * @internal
 */
export const admitPool = Effect.fnUntraced(function*(path: string, profile: Deployment["database"]) {
  const limits = yield* resourceLimits(path, profile)
  const issue = poolProblem(profile, limits.connections)
  if (issue) return yield* issue
  return limits
})

/**
 * Docker's json-file rotation for app containers, from the owner's `OS_LOG_MAX_SIZE_MB` and `OS_LOG_MAX_FILES`.
 * @internal
 */
export interface LogLimits {
  readonly maxSizeMegabytes: number
  readonly maxFiles: number
}

/**
 * The owner's container log size and rotation limits.
 * @internal
 */
export const logLimits = Config.all({
  maxSizeMegabytes: composeSettings.OS_LOG_MAX_SIZE_MB,
  maxFiles: composeSettings.OS_LOG_MAX_FILES
}).pipe(
  Effect.mapError(() =>
    new HostStateInvalid({
      message: "Set OS_LOG_MAX_SIZE_MB from 1 to 1024 and OS_LOG_MAX_FILES from 1 to 100.",
      file: ".env"
    })
  )
)

/**
 * Build the Compose document that runs one application container.
 * @internal
 */
export function composeFile(app: Deployment, limits: typeof ResourceLimits.Type, logging: LogLimits) {
  const outbound = app.managed && app.outbound?.length === 0 ? {} : { outbound: {} }
  const probe =
    "file=/tmp/envoyos-health.ready; test -f \"$$file\" && test \"$$(cat \"$$file\")\" = 1 && test \"$$(($$(date +%s)-$$(stat -c %Y \"$$file\")))\" -le 25"
  return {
    name: workload(app),
    services: {
      app: {
        image: app.image,
        restart: app.managed ? "no" : "unless-stopped",
        user: "1000:1000",
        cap_drop: ["ALL"],
        read_only: true,
        security_opt: ["no-new-privileges:true"],
        tmpfs: ["/tmp:nosuid,nodev,noexec,size=64m"],
        cpus: limits.cpu,
        mem_limit: limits.memoryMiB + "m",
        pids_limit: 128,
        ...app.manual ? {} : {
          env_file: [
            { path: app.managed ? "./settings.env" : "../settings.env", required: false, format: "raw" },
            { path: "./app.env", format: "raw" }
          ]
        },
        environment: {
          // Leave a quarter of the container limit for native memory, so V8 collects before the kernel kills it.
          NODE_OPTIONS: "--max-semi-space-size=1 --max-old-space-size=" + Math.floor(limits.memoryMiB * 0.75),
          DATABASE_POOL_MAX: String(limits.connections),
          ENVOYOS_PROBE_FILE: "true",
          PORT: "4100",
          HOST: "0.0.0.0",
          ENVOYOS_INSTALLATION: app.id,
          ENVOYOS_ISSUER: app.issuer,
          ENVOYOS_TRANSPORT: app.managed ? "private" : "public",
          ENVOYOS_ORIGIN: app.origin,
          ...app.manual ?
            {
              ENVOYOS_CREDENTIAL: "${ENVOYOS_CREDENTIAL:?set the application credential}",
              DATABASE_URL: "${DATABASE_URL:?set the dedicated database URL}"
            } :
            {}
        },
        ...app.manual || app.managed ? { expose: ["4100"] } : { ports: ["127.0.0.1:" + app.port + ":4100"] },
        networks: app.managed
          ? { ...outbound, local: {}, front: { aliases: [workload(app)] } }
          : app.manual
          ? ["outbound"]
          : ["outbound", "local"],
        healthcheck: {
          test: ["CMD-SHELL", probe],
          timeout: "4s",
          interval: "30s",
          start_interval: "2s",
          retries: 2,
          start_period: "30s"
        },
        logging: {
          options: { "max-size": logging.maxSizeMegabytes + "m", "max-file": String(logging.maxFiles) }
        }
      }
    },
    networks: app.manual
      ? { outbound: {} }
      : {
        ...outbound,
        local: { external: true, name: workload(app) + "_private" },
        ...app.managed ? { front: { external: true, name: workload(app) + "_front" } } : {}
      }
  }
}

/**
 * Write the app's Compose file and environment files into its state directory.
 * @internal
 */
export const render = Effect.fn("Applications.render")(
  function*(path: string, app: Deployment, credential: string, password: string) {
    const fs = yield* FileSystem.FileSystem
    yield* fs.makeDirectory(path, { recursive: true, mode: 0o700 }).pipe(
      Effect.mapError(() =>
        new HostStateInvalid({ message: "Cannot create the application directory " + path + ".", file: path })
      )
    )
    const name = databaseName(app.id)
    const url = app.manual ? "" : "postgresql://" + name + ":" + password + "@postgres:5432/" + name
    yield* write(path + "/deployment.json", app)
    yield* write(
      path + "/compose.json",
      composeFile(app, yield* resourceLimits(path + "/..", app.database), yield* logLimits)
    )
    yield* writeText(path + "/app.env", "DATABASE_URL=" + url + "\nENVOYOS_CREDENTIAL=" + credential + "\n")
    yield* writeText(
      path + "/Caddyfile",
      applicationProxy(app.origin, app.manual ? "app:4100" : "127.0.0.1:" + app.port)
    )
  }
)

// Covers `up --wait` with the longest startup wait (120 s) plus a first image pull, and `stop` with its grace.
/**
 * Run a Docker Compose command against the app's rendered project.
 * @internal
 */
export const runCompose = (path: string, app: Deployment, ...args: Array<string>) =>
  docker(["compose", "--env-file", path + "/app.env", "-f", path + "/compose.json", "-p", workload(app), ...args], {
    timeout: "10 minutes"
  })

/**
 * List the containers attached to a network this project owns.
 * @internal
 */
export const members = Effect.fnUntraced(function*(network: string, project: string) {
  const owner = yield* docker(["network", "inspect", network, "--format", "{{index .Labels \"envoyos.project\"}}"])
  if (owner !== project) {
    return yield* new HostStateInvalid({ message: "Another deployment owns the network " + network + "." })
  }
  const internal = yield* docker(["network", "inspect", network, "--format", "{{.Internal}}"])
  if (internal !== "true") {
    return yield* new HostStateInvalid({ message: "Expected an isolated application network for " + network + "." })
  }
  return yield* docker(["network", "inspect", network, "--format", "{{json .Containers}}"])
})

/**
 * Connect PostgreSQL to the app's private network, creating the network when missing.
 * @internal
 */
export const attach = Effect.fn("Applications.attach")(function*(postgres: string, app: Deployment) {
  const network = workload(app) + "_private"
  if (!(yield* docker(["network", "ls", "--filter", "name=^" + network + "$", "-q"]))) {
    yield* docker(["network", "create", "--internal", "--label", "envoyos.project=" + app.project, network])
  }
  const attached = yield* members(network, app.project)
  if (
    !Object.hasOwn(
      yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json)))(attached)
        .pipe(
          Effect.mapError(() =>
            new HostStateInvalid({ message: "Docker listed unreadable members for " + network + "." })
          )
        ),
      postgres
    )
  ) {
    yield* docker(["network", "connect", "--alias", "postgres", network, postgres])
  }
})

/**
 * Disconnect PostgreSQL from the app's private network.
 * @internal
 */
export const detach = Effect.fn("Applications.detach")(function*(postgres: string, app: Deployment) {
  const network = workload(app) + "_private"
  if (!(yield* docker(["network", "ls", "--filter", "name=^" + network + "$", "-q"]))) return
  const attached = yield* members(network, app.project)
  if (attached.includes(postgres)) yield* docker(["network", "disconnect", network, postgres])
  yield* docker(["network", "rm", network])
})

/**
 * Check that the app answers its health endpoint through its public origin.
 * @internal
 */
export const checkOrigin = Effect.fn("Applications.checkOrigin")(function*(app: Deployment) {
  const url = app.origin + "/health"
  const response = yield* Effect.tryPromise({
    try: (signal) =>
      fetch(url, {
        redirect: "error",
        signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])
      }),
    catch: () =>
      new RemoteUnavailable({ message: "The application did not answer. Check its DNS, TLS and reverse proxy.", url })
  })
  if (!response.ok) {
    return yield* new RemoteUnavailable({
      message: "The application health check returned HTTP " + response.status + ".",
      url,
      status: response.status
    })
  }
  const body = yield* Effect.tryPromise({
    try: async () => {
      if (!response.body) return null
      const reader = response.body.getReader()
      const chunks: Array<Uint8Array> = []
      let size = 0
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        size += chunk.value.length
        if (size > 4096) {
          await reader.cancel()
          return null
        }
        chunks.push(chunk.value)
      }
      return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown
    },
    catch: () => new RemoteUnavailable({ message: "The application returned an invalid health response.", url })
  })
  if (
    !Schema.is(
      Schema.Struct({
        id: Schema.Literal(app.slug),
        version: Schema.Literal(app.version),
        ready: Schema.Literal(true),
        format: Schema.Literal(1)
      })
    )(body)
  ) {
    return yield* new ReleaseRejected({
      message: "Unexpected identity or version at the application origin.",
      reason: "Mismatch"
    })
  }
})

const migrationBusy = "Another app is migrating on this cluster. Retry after it finishes."

/**
 * Reserve the migration runner name for this cluster, failing when a runner is active or PostgreSQL is over budget.
 * @internal
 */
export const migrationSlot = Effect.fnUntraced(function*(postgres: string) {
  // Docker retains the name if the host CLI dies while the runner is still using its connections.
  const cluster = yield* docker(["inspect", "--type", "container", "--format", "{{.Id}}", postgres])
  if (!/^[a-f0-9]{64}$/.test(cluster)) {
    return yield* new HostStateInvalid({ message: "Cannot identify the PostgreSQL container." })
  }
  const slot = "envoyos-migration-" + cluster
  const occupied = docker(["ps", "-aq", "--filter", "name=^/" + slot + "$"])
  if (yield* occupied) return yield* new HostBusy({ message: migrationBusy, operation: "migrate" })
  const fits = yield* psql(postgres, "postgres", `SELECT available >= 0 FROM (${budgetSql}) AS capacity;\n`, {
    user: "postgres"
  })
  if (fits !== "t") {
    return yield* new CapacityExceeded({
      message: "PostgreSQL is over budget. Reduce app pool limits before migrating."
    })
  }
  return { slot, occupied }
})

/**
 * Run the app's database migrations in a one-off runner.
 * @internal
 */
export const migrate = Effect.fn("Applications.migrate")(
  function*(postgres: string, path: string, app: Deployment, password: string) {
    const fs = yield* FileSystem.FileSystem
    const name = databaseName(app.id)
    const { slot, occupied } = yield* migrationSlot(postgres)
    const file = yield* fs.makeTempFileScoped({ directory: path, prefix: "migration-" }).pipe(
      Effect.mapError(() =>
        new HostStateInvalid({ message: "Cannot create the migration settings file in " + path + ".", file: path })
      )
    )
    yield* writeText(file, "DATABASE_URL=postgresql://" + name + "_m:" + password + "@postgres:5432/" + name + "\n")
    yield* docker([
      "run",
      "--rm",
      "--name",
      slot,
      "--env",
      "DATABASE_POOL_MAX=" + migrationConnections,
      "--network",
      workload(app) + "_private",
      "--user",
      "1000:1000",
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges:true",
      "--read-only",
      "--memory=512m",
      "--pids-limit=128",
      "--tmpfs",
      "/tmp:nosuid,nodev,noexec,size=64m",
      "--env-file",
      file,
      "--entrypoint",
      "node",
      app.image,
      "dist/server/Migrate.js"
    ], { timeout: "30 minutes" }).pipe(Effect.catch((error) => Effect.gen(function*() {
      // A second install can win between the advisory check and Docker's atomic name allocation.
      if (yield* occupied) return yield* new HostBusy({ message: migrationBusy, operation: "migrate" })
      return yield* error
    })))
    yield* psql(postgres, name, `REVOKE INSERT, UPDATE, DELETE ON public.app_migrations FROM ${name};\n`, {
      user: "postgres"
    })
  },
  Effect.scoped
)
