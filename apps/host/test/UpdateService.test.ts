/**
 * The host service loop: scheduled checks, approvals, windows, control requests and rollback, run through the CLI.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Config, ConfigProvider, Effect, FileSystem, Layer, Path } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { createHash, createHmac, randomBytes } from "node:crypto"
import { createServer } from "node:http"
import process from "node:process"

import { Cli } from "../../cli/test/fixtures/Cli.ts"
import { HostDirectories } from "../../server/src/config/HostDirectories.ts"
import { requestInstallationChange } from "../../server/src/modules/workspace/Installation.ts"
import { encodeRelease } from "../src/Manifest.ts"
import { signedRelease } from "./fixtures/Releases.ts"

// Each test spawns the CLI and its Docker stand-in several times. Run together, they shared one worker's CPU and timed
// out under a parallel `pnpm check`.
layer(Layer.merge(Cli.layer, NodeServices.layer))("UpdateService", (it) => {
  // Every child CLI starts its clock at half past the current UTC hour, so a window opened for that hour stays open
  // however long the suite runs.
  const pinned = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000 + 1_800_000)
  const dueWindow = { zone: "UTC", hour: pinned.getUTCHours() }

  it.effect("reports a failed first scheduled update and waits before trying again", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const { release, privateKey, publicKey } = signedRelease()
      const project = "os-0123456789abcdef"
      const directory = "research/scratchpad"
      yield* fs.makeDirectory(directory, { recursive: true })
      const cwd = yield* fs.makeTempDirectoryScoped({ directory, prefix: "schedule-" })
      const feed = createServer((_request, response) => response.writeHead(503).end())
      yield* Effect.promise<void>(() => new Promise((ready) => feed.listen(0, "127.0.0.1", ready)))
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          feed.close()
        })
      )
      const address = feed.address()
      if (!address || typeof address === "string") return yield* Effect.die("Expected a local feed port")
      yield* fs.makeDirectory(path.join(cwd, "state"))
      yield* fs.makeDirectory(path.join(cwd, "control"))
      yield* fs.writeFileString(path.join(cwd, "publisher.pem"), publicKey)
      yield* fs.writeFileString(
        path.join(cwd, "state/installation.json"),
        JSON.stringify({
          project,
          values: {
            OS_DOMAIN: "example.org",
            OS_UPDATE_FEED: "http://127.0.0.1:" + address.port + "/channels",
            OS_UPDATE_CHANNEL: "stable",
            OS_UPDATE_MODE: "notify"
          }
        })
      )
      yield* fs.writeFileString(
        path.join(cwd, "state.json"),
        JSON.stringify({
          current: { signed: encodeRelease(release, privateKey), volume: project + "-0123456789abcdef" },
          previous: null
        })
      )
      const { entry } = yield* Cli
      const run = spawner.exitCode(ChildProcess.make("node", [
        entry,
        "service",
        "--once"
      ], { cwd, stdin: "ignore" }))
      assert.notStrictEqual(yield* run, 0)
      assert.include(yield* fs.readFileString(path.join(cwd, "control/status.json")), "Scheduled update failed")
      assert.isFalse(yield* fs.exists(path.join(cwd, "checked.json")))
      assert.strictEqual(yield* run, 0)
    }))

  const serviceFixture = Effect.fnUntraced(function*(failMigration = true) {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const { release, privateKey, publicKey, digest } = signedRelease()
    const project = "os-0123456789abcdef"
    const directory = "research/scratchpad"
    yield* fs.makeDirectory(directory, { recursive: true })
    const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "auto-update-" })
    const cwd = path.join(root, "host")
    const bin = path.resolve(root, "bin")
    const calls = path.join(bin, "calls")

    // No container is running. The fake Docker can also fail the migration step.
    yield* fs.makeDirectory(bin)
    yield* fs.writeFileString(
      path.join(bin, "docker"),
      "#!/bin/sh\necho \"$*\" >> \"$(dirname \"$0\")/calls\"\n" +
        "for arg do case \"$arg\" in */backups/*:/snapshot) touch \"${arg%:/snapshot}/cluster.tar\" ;; esac; done\n" +
        (failMigration ? "case \"$*\" in *\"-T migrate\") exit 1 ;; esac\n" : ""),
      { mode: 0o755 }
    )
    yield* fs.makeDirectory(path.join(root, "installer/infrastructure/portable"), { recursive: true })
    yield* fs.writeFileString(path.join(root, "installer/infrastructure/portable/compose.yaml"), "services: {}\n")
    const archive = path.join(root, "installer.tgz")
    assert.strictEqual(
      yield* spawner.exitCode(ChildProcess.make("tar", ["-czf", archive, "-C", path.join(root, "installer"), "."])),
      0
    )
    const installer = yield* fs.readFile(archive)

    let next = ""
    const feed = createServer((request, response) => {
      if (request.url === "/installer.tgz") return response.writeHead(200).end(installer)
      if (request.url === "/channels/stable.json") return response.writeHead(200).end(next)
      response.writeHead(404).end()
    })
    yield* Effect.promise<void>(() => new Promise((ready) => feed.listen(0, "127.0.0.1", ready)))
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        feed.close()
      })
    )
    const address = feed.address()
    if (!address || typeof address === "string") return yield* Effect.die("Expected a local feed port")
    const origin = "http://127.0.0.1:" + address.port

    const local = {
      ...release,
      installer: { url: origin + "/installer.tgz", sha256: createHash("sha256").update(installer).digest("hex") }
    }
    next = encodeRelease({
      ...local,
      version: "1.1.0",
      migrations: [...release.migrations, "20261214000000_next:" + digest]
    }, privateKey)

    for (const name of ["state/applications/" + project, "control", "backups", "releases", "secrets"]) {
      yield* fs.makeDirectory(path.join(cwd, name), { recursive: true })
    }
    const key = randomBytes(32).toString("hex")
    yield* fs.writeFileString(path.join(cwd, "secrets/control_key"), key)
    yield* fs.writeFileString(path.join(cwd, "publisher.pem"), publicKey)
    yield* fs.writeFileString(
      path.join(cwd, "state/installation.json"),
      JSON.stringify({
        project,
        values: {
          OS_DOMAIN: "example.org",
          OS_UPDATE_FEED: origin + "/channels",
          OS_UPDATE_CHANNEL: "stable",
          OS_UPDATE_MODE: "auto"
        }
      })
    )
    yield* fs.writeFileString(
      path.join(cwd, "state.json"),
      JSON.stringify({
        current: { signed: encodeRelease(local, privateKey), volume: project + "-0123456789abcdef" },
        previous: null
      })
    )

    const inherited = yield* Config.String("PATH")
    const { entry } = yield* Cli
    const cli = (...args: Array<string>) => spawner.exitCode(ChildProcess.make(process.execPath, [
      entry,
      ...args
    ], {
      cwd,
      stdin: "ignore",
      env: { PATH: bin + ":" + inherited, ENVOYOS_TEST_NOW: pinned.toISOString() },
      extendEnv: true
    }))
    const status = fs.readFileString(path.join(cwd, "control/status.json"))
    // A run that only checks the feed starts no Docker command, so the log may not exist.
    const logged = Effect.flatMap(fs.exists(calls), (exists) => exists ? fs.readFileString(calls) : Effect.succeed(""))

    const checked = path.join(cwd, "checked.json")
    const review = Effect.gen(function*() {
      assert.strictEqual(yield* cli("update", "check"), 0)

      return JSON.parse(yield* status).approval
    })
    const raw = (text: string) => fs.writeFileString(path.join(cwd, "control/request.json"), text)
    const request = (body: object) => {
      const payload = JSON.stringify(body)
      const mac = createHmac("sha256", Buffer.from(key, "hex")).update(payload).digest("base64url")

      return raw(JSON.stringify({ payload, mac }))
    }
    const replace = (version: string) => {
      next = encodeRelease({ ...local, version, revision: "b".repeat(40) }, privateKey)
    }
    return {
      fs,
      path,
      cwd,
      cli,
      run: cli("service", "--once"),
      calls,
      logged,
      status,
      checked,
      review,
      request,
      raw,
      replace
    }
  })

  it.effect("requires an installation-aware agent before requesting an enrollment secret", () =>
    Effect.gen(function*() {
      const { fs, path, cli, calls } = yield* serviceFixture()
      const docker = path.join(path.dirname(calls), "docker")
      const script = yield* fs.readFileString(docker)

      yield* fs.writeFileString(docker, script + "case \"$*\" in *OS_INSTALL_METHOD*) exit 1 ;; esac\n")
      assert.notStrictEqual(yield* cli("bootstrap"), 0)
      assert.notInclude(yield* fs.readFileString(calls), "/opt/agent.mjs bootstrap")
      assert.notInclude(yield* fs.readFileString(calls), "Bootstrap.js")

      yield* fs.writeFileString(docker, script)
      assert.strictEqual(yield* cli("setup", "--reopen"), 0)
      assert.include(yield* fs.readFileString(calls), "/opt/agent.mjs setup --reopen")
      assert.strictEqual(yield* cli("bootstrap"), 0)
      assert.include(yield* fs.readFileString(calls), "/opt/agent.mjs bootstrap")
    }))

  it.effect("leaves app reconcile to Core starts instead of every service run", () =>
    Effect.gen(function*() {
      const { fs, path, cli, run, calls, review } = yield* serviceFixture(false)
      const docker = path.join(path.dirname(calls), "docker")
      // Core is running, so a reconcile would ask its operator for the app list.
      yield* fs.writeFileString(
        docker,
        (yield* fs.readFileString(docker)) + "case \"$1\" in ps) printf '%064d\\n' 1 ;; exec) echo '[]' ;; esac\n"
      )
      yield* review
      yield* fs.remove(calls, { force: true })

      assert.strictEqual(yield* run, 0)
      assert.notInclude(yield* fs.readFileString(calls), "Operator")

      assert.strictEqual(yield* cli("restart"), 0)
      assert.include(yield* fs.readFileString(calls), "Operator")
    }))

  it.effect("tries a failing automatic update once and keeps checking while the server is stopped", () =>
    Effect.gen(function*() {
      const { fs, path, cwd, run, calls, logged, status } = yield* serviceFixture()
      assert.notStrictEqual(yield* run, 0)
      assert.include(yield* status, "Scheduled update failed")
      assert.include(yield* fs.readFileString(path.join(cwd, "state/failed-update.json")), "\"1.1.0\"")
      assert.include(yield* fs.readFileString(calls), "-T migrate")

      // Simulate the next scheduled check six hours later.
      yield* fs.remove(path.join(cwd, "checked.json"))
      yield* fs.remove(path.join(cwd, "state/failed-check.json"))
      yield* fs.remove(calls)

      assert.strictEqual(yield* run, 0)
      assert.include(yield* status, "Automatic update to 1.1.0 failed earlier")
      const attempted = yield* logged
      assert.notInclude(attempted, "stop")
      assert.notInclude(attempted, "migrate")
    }))

  it.effect("retries an automatic update whose image pull failed before the stack stopped", () =>
    Effect.gen(function*() {
      const { fs, path, cwd, run, calls, logged } = yield* serviceFixture()
      const docker = path.join(path.dirname(calls), "docker")
      const script = yield* fs.readFileString(docker)

      yield* fs.writeFileString(docker, script + "case \"$*\" in *\" pull \"*) exit 1 ;; esac\n")
      assert.notStrictEqual(yield* run, 0)
      assert.isFalse(yield* fs.exists(path.join(cwd, "state/failed-update.json")))
      assert.notInclude(yield* logged, "stop")

      yield* fs.writeFileString(docker, script)
      yield* fs.remove(path.join(cwd, "checked.json"))
      yield* fs.remove(path.join(cwd, "state/failed-check.json"), { force: true })
      yield* fs.remove(calls)
      yield* run
      assert.include(yield* logged, "-T migrate")
    }))

  it.effect("holds automatic updates outside the approved hour until cancellation", () =>
    Effect.gen(function*() {
      const { fs, run, status, calls, review, request, replace, checked } = yield* serviceFixture()
      const approval = yield* review
      yield* request({
        action: "schedule",
        approval,
        version: "1.1.0",
        zone: "UTC",
        hour: (dueWindow.hour + 6) % 24
      })
      assert.strictEqual(yield* run, 0)
      assert.include(yield* status, "\"paused\": false")
      yield* fs.remove(checked)
      replace("1.2.0")
      assert.strictEqual(yield* run, 0)
      assert.notInclude(yield* fs.readFileString(calls), "migrate")
      yield* request({ action: "cancel", version: "1.1.0" })
      assert.strictEqual(yield* run, 0)
      assert.include(yield* status, "\"scheduled\": null")
    }))

  it.effect("accepts a CLI approval and clears the schedule after a successful launch", () =>
    Effect.gen(function*() {
      const { cli, run, review, status, fs, calls } = yield* serviceFixture(false)
      yield* review
      const { zone, hour } = dueWindow
      assert.strictEqual(yield* cli("update", "schedule", "1.1.0", "--hour", String(hour), "--zone", zone), 0)
      assert.strictEqual(yield* run, 0)
      const published = JSON.parse(yield* status)
      assert.strictEqual(published.version, "1.1.0")
      assert.isNull(published.scheduled)
      assert.isFalse(published.rollback.compatible)
      assert.notStrictEqual(yield* cli("rollback"), 0)
      assert.include(yield* fs.readFileString(calls), "-T migrate")
    }))

  it.effect("rejects a replaced immediate release and rolls back a reviewed compatible build on the current volume", () =>
    Effect.gen(function*() {
      const { fs, path, cwd, run, status, request, replace, calls, logged, review } = yield* serviceFixture(false)
      const approval = yield* review

      replace("1.1.0")
      yield* request({ action: "apply", version: "1.1.0", approval })

      assert.notStrictEqual(yield* run, 0)
      assert.notInclude(yield* logged, "-T migrate")

      yield* request({ action: "check" })
      assert.strictEqual(yield* run, 0)
      const checked = JSON.parse(yield* status)

      yield* request({ action: "apply", version: "1.1.0", approval: checked.approval })
      assert.strictEqual(yield* run, 0)
      const installed = JSON.parse(yield* status)
      assert.isTrue(installed.rollback.compatible)
      assert.include(yield* fs.readFileString(calls), "envoyos-rollback/os-0123456789abcdef/server:previous")

      const state = fs.readFileString(path.join(cwd, "state.json"))
      const volume = JSON.parse(yield* state).current.volume
      yield* request({ action: "rollback", version: "1.0.0", approval: installed.rollback.approval })
      assert.strictEqual(yield* run, 0)

      assert.strictEqual(JSON.parse(yield* status).version, "1.0.0")
      assert.strictEqual(JSON.parse(yield* state).current.volume, volume)
      assert.strictEqual((yield* fs.readFileString(calls)).match(/-T migrate/g)?.length, 1)
    }))

  it.effect("removes control requests without a valid MAC and applies one the server signed", () =>
    Effect.gen(function*() {
      const { fs, path, cwd, run, calls, status, review, raw } = yield* serviceFixture(false)
      const approval = yield* review
      const payload = JSON.stringify({ action: "apply", version: "1.1.0", approval })
      const migrated = Effect.gen(function*() {
        if (!(yield* fs.exists(calls))) return false

        return (yield* fs.readFileString(calls)).includes("-T migrate")
      })

      for (const forged of [payload, JSON.stringify({ payload, mac: "A".repeat(43) })]) {
        yield* raw(forged)
        assert.strictEqual(yield* run, 0)
        assert.isFalse(yield* fs.exists(path.join(cwd, "control/request.json")))
        assert.isFalse(yield* migrated)
      }

      const server = ConfigProvider.fromUnknown({
        OS_CONTROL_DIR: path.join(cwd, "control"),
        CONTROL_KEY_FILE: path.join(cwd, "secrets/control_key")
      })
      yield* requestInstallationChange({ action: "apply", version: "1.1.0", approval }).pipe(
        Effect.provide(HostDirectories.layer.pipe(Layer.provide(ConfigProvider.layer(server))))
      )
      assert.strictEqual(yield* run, 0)
      assert.strictEqual(JSON.parse(yield* status).version, "1.1.0")
      assert.isTrue(yield* migrated)
    }))

  it.effect("restarts the committed release after a killed migration without replaying the Console request", () =>
    Effect.gen(function*() {
      const { fs, path, cwd, run, status, request, calls, review } = yield* serviceFixture(false)
      const docker = path.join(path.dirname(calls), "docker")
      const script = yield* fs.readFileString(docker)
      yield* fs.writeFileString(docker, script + "case \"$*\" in *\"-T migrate\") kill -9 \"$PPID\" ;; esac\n")
      const approval = yield* review
      yield* request({ action: "apply", version: "1.1.0", approval })

      assert.strictEqual((yield* Effect.flip(run))._tag, "PlatformError")
      assert.include(JSON.parse(yield* status).progress, "Migrating")

      yield* fs.writeFileString(docker, script)
      yield* fs.remove(calls)
      assert.strictEqual(yield* run, 0)

      const recovered = JSON.parse(yield* status)
      assert.strictEqual(recovered.version, "1.0.0")
      assert.include(recovered.result, "Interrupted")
      assert.isFalse(yield* fs.exists(path.join(cwd, "control/request.json")))
      assert.include(yield* fs.readFileString(calls), "server edge agent")
      assert.notInclude(yield* fs.readFileString(calls), "-T migrate")
    }))

  it.effect("pauses if the signed release changes under the same scheduled version", () =>
    Effect.gen(function*() {
      const { fs, run, status, calls, review, request, replace } = yield* serviceFixture()
      const approval = yield* review
      yield* request({ action: "schedule", approval, version: "1.1.0", ...dueWindow })
      assert.strictEqual(yield* run, 0)
      replace("1.1.0")
      assert.strictEqual(yield* run, 0)
      assert.include(yield* status, "Scheduled release changed")
      assert.include(yield* status, "\"paused\": true")
      assert.notInclude(yield* fs.readFileString(calls), "migrate")
    }))

  it.effect("tries an approved release once in its window and keeps a failed migration paused", () =>
    Effect.gen(function*() {
      const { fs, run, status, calls, logged, review, request } = yield* serviceFixture()
      const approval = yield* review
      yield* request({ action: "schedule", approval, version: "1.1.0", ...dueWindow })
      assert.strictEqual(yield* run, 0)
      assert.notStrictEqual(yield* run, 0)
      assert.include(yield* status, "Scheduled installation paused")
      assert.include(yield* fs.readFileString(calls), "-T migrate")
      yield* fs.remove(calls)
      assert.strictEqual(yield* run, 0)
      assert.notInclude(yield* logged, "migrate")
    }))
})
