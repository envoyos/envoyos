/**
 * Run the signed Compose recipe for a specific release and database volume.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Path, Redacted } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { createHash } from "node:crypto"

import { composeEnvironment } from "./Environment.ts"
import { download, type Host, type Slot } from "./Installation.ts"

const run = Effect.fnUntraced(
  function*(command: string, args: ReadonlyArray<string>, env: Record<string, string> = {}) {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const code = yield* spawner.exitCode(
      ChildProcess.make(command, args, { env, extendEnv: true, stdout: "inherit", stderr: "inherit", stdin: "ignore" })
    )
    if (code !== 0) return yield* Effect.fail(command + " failed with exit " + code)
  }
)

/** @internal */
export const runtime = Effect.fnUntraced(function*(host: Host, target: Slot) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { config } = host
  const release = yield* host.validate(target)
  const missing = host.enabled.filter((id) => !release.apps.some((app) => app.id === id))
  if (missing.length) return yield* Effect.fail("Release lacks enabled applications: " + missing.join(", "))

  const { installer } = release
  const root = path.resolve(".")
  const directory = path.join(root, "releases", installer.sha256)
  if (!(yield* fs.exists(directory))) {
    const bytes = yield* download(installer.url, 64 * 1024 * 1024)
    if (createHash("sha256").update(bytes).digest("hex") !== installer.sha256) {
      return yield* Effect.fail("Invalid installation archive digest.")
    }
    const temp = yield* fs.makeTempDirectoryScoped({ directory: "releases" })
    const archive = path.join(temp, "installer.tgz")
    yield* fs.writeFile(archive, bytes)
    yield* run("tar", ["-xzf", archive, "-C", temp])
    yield* fs.remove(archive)
    yield* fs.chmod(path.join(temp, "scripts/dist/osctl.mjs"), 0o755)
    yield* fs.rename(temp, directory)
  }
  const infra = path.join(directory, "infrastructure")
  const recipe = path.join(infra, "portable")
  const disabled = release.apps.filter((a) => !host.enabled.includes(a.id)).map((a) => a.id)
  const files = yield* fs.makeTempDirectoryScoped({ directory: path.join(root, "state") })
  const server = path.join(files, "server.env")
  const edge = path.join(files, "edge.env")
  const values = composeEnvironment(host.source, release.apps)

  yield* fs.writeFileString(server, Redacted.value(values.server), { mode: 0o600 })
  yield* fs.writeFileString(edge, values.edge, { mode: 0o600 })

  const env = {
    SERVER_IMAGE: release.images.server,
    SERVER_ENV: server,
    EDGE_ENV: edge,
    OS_APPS: host.enabled.join(","),
    WEB_IMAGE: release.images.web,
    DOMAIN: config.domain,
    EDGE_PORT: String(config.port),
    PG_VOLUME: target.volume,
    VALKEY_SECRET_FILE: path.join(root, "secrets", "valkey_password"),
    PROVISION_DIR: path.join(infra, "postgres"),
    DISABLED: disabled.join(",")
  }
  const compose = (...args: Array<string>) =>
    run("docker", [
      "compose",
      "--project-directory",
      root,
      "--env-file",
      "/dev/null",
      "-p",
      config.project,
      "-f",
      path.join(recipe, "compose.yaml"),
      ...config.valkey ? ["-f", path.join(recipe, "valkey.yaml")] : [],
      ...args
    ], env)
  const up = (...services: Array<string>) => compose("up", "-d", "--wait", "--wait-timeout", "120", ...services)
  const prepare = Effect.gen(function*() {
    yield* compose("config", "--quiet")
    yield* run("docker", ["pull", release.images.recovery])
    yield* compose("pull", "server", "edge", "postgres", ...config.valkey ? ["valkey"] : [])
  })
  const start = Effect.gen(function*() {
    yield* up("server", "edge")
    yield* Console.log("Ready on 127.0.0.1:" + config.port + " for " + config.domain)
  })
  return {
    release,
    compose,
    up,
    prepare,
    start,
    stop: compose("stop", "edge", "server", "postgres"),
    migrate: compose("run", "--rm", "-T", "migrate")
  }
})

/** @internal */
export type Runtime = Effect.Success<ReturnType<typeof runtime>>
