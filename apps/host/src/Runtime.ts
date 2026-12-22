/**
 * Run the signed Compose recipe for a specific release and database volume.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Console, type Duration, Effect, FileSystem, Path, Redacted, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { awaitDocker, docker } from "./Docker.ts"
import { composeEnvironment } from "./Environment.ts"
import { DockerFailed, HostStateInvalid, ReleaseRejected } from "./HostError.ts"
import { download, effectiveHome, type Host, type Slot } from "./Installation.ts"

// The archive is at most 64 MiB, so a minute covers a slow disk. Interruption stops tar with its scope.
const unpack = Effect.fnUntraced(function*(archive: string, directory: string) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const failed = () => new HostStateInvalid({ message: "Cannot unpack the installation archive.", file: archive })
  const code = yield* spawner.exitCode(
    ChildProcess.make("tar", ["-xzf", archive, "-C", directory], {
      stdout: "inherit",
      stderr: "inherit",
      stdin: "ignore",
      forceKillAfter: "5 seconds"
    })
  ).pipe(
    Effect.mapError(failed),
    Effect.timeoutOrElse({ duration: "1 minute", orElse: () => Effect.fail(failed()) })
  )
  if (code !== 0) return yield* failed()
})

/**
 * The Compose stack of a slot.
 * @internal
 */
export const runtime = Effect.fnUntraced(function*(host: Host, target: Slot) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { config, root } = host
  const release = yield* host.validate(target)
  const { installer } = release
  const directory = path.join(root, "releases", installer.sha256)
  const unwritable = new HostStateInvalid({
    message: "Cannot store the installation archive in releases.",
    file: "releases"
  })

  if (!(yield* fs.exists(directory).pipe(Effect.mapError(() => unwritable)))) {
    const bytes = yield* download(installer.url, 64 * 1024 * 1024)
    if (sha256Hex(bytes) !== installer.sha256) {
      return yield* new ReleaseRejected({ message: "Invalid installation archive digest.", reason: "Digest" })
    }

    const staging = yield* fs.makeTempDirectoryScoped({ directory: path.join(root, "releases") }).pipe(
      Effect.mapError(() => unwritable)
    )
    const archive = path.join(staging, "installer.tgz")
    yield* fs.writeFile(archive, bytes).pipe(Effect.mapError(() => unwritable))
    yield* unpack(archive, staging)
    yield* fs.remove(archive).pipe(Effect.andThen(fs.rename(staging, directory)), Effect.mapError(() => unwritable))
  }

  const infra = path.join(directory, "infrastructure")
  const recipe = path.join(infra, "portable")
  const files = yield* fs.makeTempDirectoryScoped({ directory: path.join(root, "state") }).pipe(
    Effect.mapError(() =>
      new HostStateInvalid({ message: "Cannot create the service settings in state.", file: "state" })
    )
  )
  const server = path.join(files, "server.env")
  const edge = path.join(files, "edge.env")
  const backup = path.join(files, "backup.env")
  const values = composeEnvironment(host.source)

  yield* Effect.gen(function*() {
    yield* fs.writeFileString(server, Redacted.value(values.server), { mode: 0o600 })
    yield* fs.writeFileString(edge, values.edge, { mode: 0o600 })
    yield* fs.writeFileString(backup, Redacted.value(values.backup), { mode: 0o600 })
  }).pipe(
    Effect.mapError(() =>
      new HostStateInvalid({ message: "Cannot write the service settings in state.", file: "state" })
    )
  )

  const proxy = host.httpsHosts.length ? ["https"] : []
  const env = {
    HTTPS_HOSTS: host.httpsHosts.join(", "),
    HTTPS_BIND: config.domain === "workspace.localhost" ? "127.0.0.1:443:443" : "443:443",
    HTTP_BIND: config.domain === "workspace.localhost" ? "127.0.0.1::80" : "80:80",
    BACKUP_ENV: backup,
    OS_LOG_MAX_SIZE_MB: String(host.limits.OS_LOG_MAX_SIZE_MB),
    OS_LOG_MAX_FILES: String(host.limits.OS_LOG_MAX_FILES),
    OS_VALKEY_MEMORY_MB: String(host.limits.OS_VALKEY_MEMORY_MB),
    OS_BACKUP_ZONE: host.limits.OS_BACKUP_ZONE,
    OS_BACKUP_HOUR: String(host.limits.OS_BACKUP_HOUR),
    SERVER_IMAGE: release.images.server,
    SERVER_ENV: server,
    EDGE_ENV: edge,
    WEB_IMAGE: release.images.web,
    DOMAIN: config.domain,
    OS_HOME_SUBDOMAIN: host.home === config.domain ? "" : "home",
    OS_ROUTING: Redacted.value(host.source).OS_ROUTING ?? "explicit",
    OS_HEARTBEAT_URL: Redacted.value(host.source).OS_HEARTBEAT_URL ?? "",
    EDGE_PORT: String(config.port),
    PG_VOLUME: target.volume,
    PLATFORM_CONNECTIONS: String(host.platformConnections),
    VALKEY_SECRET_FILE: path.join(root, "secrets", "valkey_password"),
    AGENT_IMAGE: release.images.agent,
    MAINTENANCE_IMAGE: release.images.maintenance,
    CADDY_IMAGE: release.images.caddy,
    CLOUDFLARED_IMAGE: release.images.cloudflared,
    VALKEY_IMAGE: release.images.valkey
  }
  const composeCommand = (args: ReadonlyArray<string>, inherit = false, input?: Redacted.Redacted<string>) =>
    ChildProcess.make("docker", [
      "compose",
      "--project-directory",
      root,
      "--env-file",
      "/dev/null",
      "-p",
      config.project,
      "-f",
      path.join(recipe, "compose.yaml"),
      ...proxy.length ? ["--profile", "https"] : [],
      ...config.valkey ? ["-f", path.join(recipe, "valkey.yaml")] : [],
      ...args
    ], {
      env,
      extendEnv: true,
      stdout: inherit ? "inherit" : "pipe",
      stderr: "inherit",
      stdin: input ? Stream.make(Buffer.from(Redacted.value(input))) : "ignore",
      forceKillAfter: "5 seconds"
    })
  // Progress goes to the owner's terminal, so only the exit code is observed. Compose steps stop and start whole
  // services, so the default deadline is longer than the transport's; archive and restore steps pass their own.
  const compose = (args: ReadonlyArray<string>, options: { readonly timeout?: Duration.Input } = {}) =>
    awaitDocker("compose " + (args[0] ?? ""), composeCommand(args, true), {
      timeout: options.timeout ?? "10 minutes",
      capture: false
    }).pipe(Effect.asVoid)
  const up = (...services: Array<string>) =>
    compose(["up", "-d", "--wait", "--wait-timeout", "120", ...services], { timeout: "5 minutes" })
  const prepare = Effect.gen(function*() {
    yield* compose(["config", "--quiet"])
    yield* compose([
      "pull",
      "agent",
      "provision",
      "server",
      "edge",
      "postgres",
      ...proxy,
      ...config.valkey ? ["valkey"] : []
    ], { timeout: "10 minutes" })
  })
  // Local tags keep the active Core images through ordinary dangling-image cleanup.
  const retainImages = Effect.gen(function*() {
    for (const role of ["server", "web", "agent", "maintenance"] as const) {
      yield* docker([
        "image",
        "tag",
        release.images[role],
        "envoyos-rollback/" + config.project + "/" + role + ":previous"
      ])
    }
  })

  const start = Effect.gen(function*() {
    yield* up("server", "edge", "agent", ...proxy)
    yield* compose(["up", "-d", "--no-deps", "backup"])
    yield* Console.log("Ready on 127.0.0.1:" + config.port + " for " + effectiveHome(host))
  })
  // The owner types the passphrase into this container, so the deadline allows for a slow typist, not a hung daemon.
  // It stays in the terminal's foreground process group: a detached child would stop on its first read.
  const kit = awaitDocker(
    "run portable-kit",
    ChildProcess.make("docker", [
      "run",
      "--rm",
      "-it",
      "--network",
      "none",
      "--read-only",
      "--tmpfs",
      "/tmp:size=64m",
      "-v",
      root + ":/installation:ro",
      "-v",
      path.join(root, "state", "managed") + ":/managed",
      "-v",
      path.join(root, "backups") + ":/export",
      release.images.maintenance,
      "portable-kit"
    ], {
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
      detached: false,
      forceKillAfter: "5 seconds"
    }),
    { timeout: "15 minutes", capture: false }
  ).pipe(
    Effect.mapError((error) =>
      new DockerFailed({
        message: error.reason === "Timeout"
          ? "Recovery kit encryption timed out."
          : "Could not encrypt the recovery kit.",
        command: error.command,
        reason: error.reason,
        exitCode: error.exitCode
      })
    ),
    Effect.asVoid
  )

  return {
    release,
    root,
    project: config.project,
    kit,
    checkPlatform: (version: string, freeze = false) =>
      compose([
        "run",
        "--rm",
        "--no-deps",
        "-T",
        "--entrypoint",
        "node",
        "agent",
        "/opt/agent.mjs",
        "check-platform",
        version,
        ...freeze ? ["freeze"] : []
      ]),
    compose,
    composeCommand,
    up,
    prepare,
    retainImages,
    start,
    stop: compose(["stop", ...proxy, "agent", "backup", "edge", "server", "postgres"]),
    migrate: compose(["run", "--rm", "-T", "migrate"], { timeout: "30 minutes" })
  }
})

/**
 * A slot's Compose stack.
 * @internal
 */
export type Runtime = Effect.Success<ReturnType<typeof runtime>>
