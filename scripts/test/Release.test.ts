import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { verify } from "@envoyos/applications/Release"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Config, ConfigProvider, Effect, FileSystem, Layer, Path, PlatformError, Redacted } from "effect"
import { HttpServerRequest } from "effect/http"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { TestClock } from "effect/testing"
import { createHash, createHmac, generateKeyPairSync, randomBytes } from "node:crypto"
import { createServer } from "node:http"
import process from "node:process"

import { requestInstallationChange } from "../../apps/server/src/modules/workspace/Installation.ts"
import { compareVersions, decodeRelease, encodeRelease, type Release } from "../distribution/Manifest.ts"
import { planRelease } from "../distribution/ReleasePlan.ts"
import { composeFile, Deployment } from "../host/AppCompose.ts"
import { previousVersion, retainVersion } from "../host/AppImages.ts"
import { readSigned, signRelease } from "../host/AppRelease.ts"
import { environment, saved, tidePublisher } from "../host/AppSettings.ts"
import { composeEnvironment, readEnvironment, resolveEnvironment, validateEnvironment } from "../host/Environment.ts"
import { recoverProviders } from "../host/HostProviders.ts"
import { upgradeProblem } from "../host/Installation.ts"
import { authorizeRecovery } from "../host/Replacement.ts"
import { recoverySession } from "../host/ReplacementBrowser.ts"
import { managedLabel } from "../host/RouteProof.ts"
import { addresses } from "../host/Setup.ts"
import { activate, stage } from "../release/Site.ts"
import { Cli } from "./fixtures/Cli.ts"

layer(Layer.merge(Cli.layer, NodeServices.layer), { concurrent: true })("Release", (it) => {
  it.effect("preserves old lazy assets and leaves the active release unchanged on incomplete rollback", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const { join } = yield* Path.Path

      const directory = "research/scratchpad"
      yield* fs.makeDirectory(directory, { recursive: true })
      const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "release-" })

      const dist = join(root, "alpha/dist")
      const active = join(root, "current/alpha")

      const publish = Effect.fnUntraced(function*(revision: string) {
        const path = "assets/" + revision + ".js"

        yield* fs.writeFileString(join(dist, "revision.txt"), revision)
        yield* fs.writeFileString(join(dist, "index.html"), "<script src=\"/assets/main.js\"></script>" + revision)
        yield* fs.writeFileString(join(dist, path), revision)
        yield* fs.writeFileString(
          join(dist, ".vite/manifest.json"),
          JSON.stringify({
            "index.html": { file: "assets/main.js", dynamicImports: ["details"] },
            details: { file: path }
          })
        )

        yield* stage(root, {
          revision,
          image: "sha256:" + "b".repeat(64),
          domain: "os.localhost",
          disabled: ["beta"]
        }, root)
        yield* activate(root, revision)
      })

      yield* fs.makeDirectory(join(dist, "assets"), { recursive: true })
      yield* fs.makeDirectory(join(dist, ".vite"))
      yield* fs.writeFileString(join(dist, "assets/main.js"), "shared")

      yield* publish("A")
      yield* publish("B")

      assert.strictEqual(yield* fs.readFileString(join(active, "assets/A.js")), "A")

      yield* fs.remove(join(active, "assets/A.js"))
      const failure = yield* Effect.flip(activate(root, "A"))

      assert.isTrue(PlatformError.isPlatformError(failure) && failure.reason._tag === "NotFound")
      assert.strictEqual(
        yield* fs.readFileString(join(active, "index.html")),
        "<script src=\"/assets/main.js\"></script>B"
      )
    }))

  function signedFixture() {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519", {
      privateKeyEncoding: { format: "pem", type: "pkcs8" },
      publicKeyEncoding: { format: "pem", type: "spki" }
    })
    const digest = "a".repeat(64)
    const release: Release = {
      version: "1.0.0",
      revision: "a".repeat(40),
      channel: "stable",
      images: {
        server: "ghcr.io/example/os/server@sha256:" + digest,
        web: "ghcr.io/example/os/web@sha256:" + digest,
        maintenance: "ghcr.io/example/os/maintenance@sha256:" + digest,
        agent: "ghcr.io/example/os/agent@sha256:" + digest,
        collector: "ghcr.io/example/os/collector@sha256:" + digest,
        recovery: "ghcr.io/example/os/recovery@sha256:" + digest
      },
      installer: { url: "https://example.org/os.tar.gz", sha256: digest },
      migrations: ["20261213161830_baseline:" + digest]
    }
    return { privateKey, publicKey, release, digest }
  }

  it.effect("reports a failed first scheduled update and waits before trying again", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const { release, privateKey, publicKey } = signedFixture()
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
    const { release, privateKey, publicKey, digest } = signedFixture()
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
    ], { cwd, stdin: "ignore", env: { PATH: bin + ":" + inherited }, extendEnv: true }))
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

  it.effect("holds automatic updates outside the approved hour until cancellation", () =>
    Effect.gen(function*() {
      const { fs, run, status, calls, review, request, replace, checked } = yield* serviceFixture()
      const approval = yield* review
      yield* request({
        action: "schedule",
        approval,
        version: "1.1.0",
        zone: "UTC",
        hour: (new Date().getUTCHours() + 6) % 24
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

  const dueWindow = () => {
    // Avoid crossing the local hour while the child CLI starts.
    const now = new Date()
    const zone = now.getUTCMinutes() < 45 ? "UTC" : "Asia/Kolkata"
    return {
      zone,
      hour: Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(now))
    }
  }

  it.effect("accepts a CLI approval and clears the schedule after a successful launch", () =>
    Effect.gen(function*() {
      const { cli, run, review, status, fs, calls } = yield* serviceFixture(false)
      yield* review
      const { zone, hour } = dueWindow()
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
        Effect.provide(ConfigProvider.layer(server))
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
      yield* request({ action: "schedule", approval, version: "1.1.0", ...dueWindow() })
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
      yield* request({ action: "schedule", approval, version: "1.1.0", ...dueWindow() })
      assert.strictEqual(yield* run, 0)
      assert.notStrictEqual(yield* run, 0)
      assert.include(yield* status, "Scheduled installation paused")
      assert.include(yield* fs.readFileString(calls), "-T migrate")
      yield* fs.remove(calls)
      assert.strictEqual(yield* run, 0)
      assert.notInclude(yield* logged, "migrate")
    }))

  it("accepts an authenticated release and rejects image substitution or a different publisher", () => {
    const { privateKey, publicKey, release, digest } = signedFixture()
    const next = { ...release, version: "1.1.0" }
    assert.match(upgradeProblem(next, release) ?? "", /Older/)
    assert.match(upgradeProblem(release, { ...release, revision: "b".repeat(40) }) ?? "", /changed/)
    assert.match(upgradeProblem(release, { ...next, migrations: [] }) ?? "", /diverges/)
    assert.strictEqual(
      upgradeProblem(release, { ...next, migrations: [...release.migrations, "new:" + digest] }),
      undefined
    )
    const raw = encodeRelease(release, privateKey)
    const other = generateKeyPairSync("ed25519").publicKey.export({ format: "pem", type: "spki" }).toString()
    const changed = {
      ...release,
      images: { ...release.images, web: release.images.web.replace(digest, "b".repeat(64)) }
    }
    const forged = JSON.stringify({
      ...JSON.parse(raw),
      payload: Buffer.from(JSON.stringify(changed)).toString("base64")
    })

    assert.deepStrictEqual(decodeRelease(raw, publicKey), release)
    assert.throws(() => decodeRelease(raw, other), /signature/)
    assert.throws(() => decodeRelease(forged, publicKey), /signature/)
    assert.throws(() =>
      encodeRelease({ ...release, images: { ...release.images, web: "ghcr.io/example/os/web:latest" } }, privateKey)
    )
  })

  it("advances the selected release from numbered betas through candidates to stable", () => {
    const history = [
      { tag_name: "v0.0.1-beta.9", body: "Preview" },
      { tag_name: "channels", body: null },
      { tag_name: "v0.0.1-beta.10", body: "Another preview" }
    ]
    const candidates = [...history, { tag_name: "v0.0.1-rc.1", body: "Candidate" }]
    const released = [...candidates, { tag_name: "v0.0.1", body: "First release" }]

    assert.strictEqual(planRelease([], "0.0.1-beta.0").channel, "beta")
    assert.strictEqual(planRelease(history, "0.0.1-rc.0").channel, "rc")
    assert.strictEqual(planRelease(candidates, "0.0.1-rc.3").prior.beta, "0.0.1-beta.10")
    assert.strictEqual(planRelease(candidates, "0.0.1").channel, "stable")
    assert.deepStrictEqual(planRelease(released, "0.0.2").stable, [{ version: "0.0.1", notes: "First release" }])

    for (const invalid of ["0.0.1-beta.09", "0.0.1-rc.01", "0.0.1-beta.11", "0.0.1-rc.1", "1.0.0-dev.1"]) {
      assert.throws(() => planRelease(candidates, invalid))
    }
    assert.throws(() => planRelease(released, "0.0.1"))
  })

  it("orders update candidates numerically across beta and final versions", () => {
    const versions = ["0.9.3", "0.10.0-beta.2", "0.10.0-beta.11", "0.10.0", "1.0.0"]

    assert.deepStrictEqual([...versions].reverse().sort(compareVersions), versions)
  })

  it.effect("keeps provider credentials and inactive app files out of the edge configuration", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const directory = "research/scratchpad"
      yield* fs.makeDirectory(directory, { recursive: true })
      const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "host-" })
      const input = "OS_DOMAIN=test.example.org\nOS_NAME='Studio 42'\n"

      yield* fs.makeDirectory(path.join(root, "env"))
      yield* fs.writeFileString(path.join(root, ".env"), input)
      yield* fs.writeFileString(path.join(root, "env/infrastructure.env"), "AXIOM_TOKEN=private\n")
      yield* fs.writeFileString(path.join(root, "env/tide.env"), "TIDE_NAME=Social\nTIDE_AUDIT_IP_SALT=internal\n")

      const source = yield* readEnvironment(root)
      const initial = composeEnvironment(source)
      assert.strictEqual(initial.edge, "OS_DOMAIN=test.example.org\nOS_NAME=Studio 42\n")
      assert.notInclude(Redacted.value(initial.server), "TIDE_AUDIT_IP_SALT")
      assert.include(Redacted.value(initial.server), "AXIOM_TOKEN=private")
      assert.strictEqual(
        yield* Effect.flip(readEnvironment(root, input + "OS_NAME=Duplicate\n")),
        "Duplicate setting OS_NAME in .env"
      )

      const project = "os-0123456789abcdef"
      const defaults = { ...Redacted.value(source), OS_UPDATE_FEED: "https://example.org/feed" }
      const host = yield* resolveEnvironment(project, Redacted.make(defaults))
      assert.strictEqual(host.home, "test.example.org")
      assert.equal(host.platformConnections, 24)
      assert.deepStrictEqual(host.httpsHosts, [])
      const local = { ...defaults, OS_HTTPS: "managed", OS_DOMAIN: "workspace.localhost" }
      const privateHost = yield* resolveEnvironment(project, Redacted.make(local))
      assert.deepStrictEqual(privateHost.httpsHosts, addresses(local.OS_DOMAIN, false))
      for (const invalid of [{ OS_HTTPS: "external" }, { OS_HOME_SUBDOMAIN: "home" }, { OS_HTTPS_APPS: "app" }]) {
        assert.strictEqual(
          yield* Effect.flip(resolveEnvironment(project, Redacted.make({ ...local, ...invalid }))),
          "The private setup hostname requires local HTTPS without app or Home labels."
        )
      }
      const managed = { ...defaults, OS_HTTPS: "managed", OS_HTTPS_APPS: "tide" }
      const secure = yield* resolveEnvironment(project, Redacted.make(managed))
      assert.deepStrictEqual(secure.httpsHosts, [...addresses(host.config.domain, false), "tide.test.example.org"])
      assert.notInclude(composeEnvironment(Redacted.make(managed)).edge, "OS_HTTPS")
      for (const labels of ["api", "a,b,a", "foo.test", "foo\nlocalhost"]) {
        assert.strictEqual(
          yield* Effect.flip(resolveEnvironment(project, Redacted.make({ ...managed, OS_HTTPS_APPS: labels }))),
          "Use distinct app labels in OS_HTTPS_APPS, for example tide,notes."
        )
      }
      assert.deepStrictEqual(host.limits, { OS_LOG_MAX_SIZE_MB: 10, OS_LOG_MAX_FILES: 3, OS_VALKEY_MEMORY_MB: 128 })

      const custom = yield* validateEnvironment(Redacted.make({
        ...defaults,
        OS_HOME_SUBDOMAIN: "home",
        DATABASE_POOL_MAX: "16",
        OS_LOG_MAX_SIZE_MB: "25",
        OS_LOG_MAX_FILES: "5",
        OS_VALKEY_MEMORY_MB: "512",
        BACKUP_BUCKET: "private-archive",
        BACKUP_ENDPOINT: "https://objects.example.org",
        BACKUP_ACCESS_KEY_ID: "test",
        BACKUP_SECRET_ACCESS_KEY: "archive-only",
        BACKUP_OBJECT_ENDPOINT: "https://objects.example.org",
        BACKUP_OBJECT_BUCKET: "product-files",
        BACKUP_OBJECT_ACCESS_KEY_ID: "test",
        BACKUP_OBJECT_SECRET_ACCESS_KEY: "reader-only",
        HTTP_LOG_MODE: "failures"
      }))
      const next = yield* resolveEnvironment(project, custom)
      const output = composeEnvironment(custom)
      assert.strictEqual(next.home, "home.test.example.org")
      assert.equal(next.platformConnections, 32)
      assert.deepStrictEqual(next.limits, { OS_LOG_MAX_SIZE_MB: 25, OS_LOG_MAX_FILES: 5, OS_VALKEY_MEMORY_MB: 512 })
      assert.include(Redacted.value(output.server), "HTTP_LOG_MODE=failures")
      assert.notInclude(output.edge, "HTTP_LOG_MODE")
      assert.include(Redacted.value(output.backup), "BACKUP_SECRET_ACCESS_KEY=archive-only")
      assert.notInclude(Redacted.value(output.server), "archive-only")
      assert.notInclude(output.edge, "archive-only")
      assert.include(Redacted.value(output.backup), "BACKUP_OBJECT_SECRET_ACCESS_KEY=reader-only")
      assert.notInclude(Redacted.value(output.server), "reader-only")
      assert.notInclude(output.edge, "reader-only")

      const objects = "Supply the storage bucket, HTTPS origin and read-only credentials for object backups."
      for (
        const [change, message] of [
          [
            { RESTORE_OBJECT_BUCKET: "replacement" },
            "Supply replacement credentials only in the archive restore-files shell."
          ],
          [{ BACKUP_OBJECT_BUCKET: "private-archive" }, objects],
          [{ BACKUP_MAX_MB: "0" }, "BACKUP_MAX_MB must be a positive integer below 1000000000."],
          [{ STORAGE_BUCKET: "private-archive" }, objects]
        ] as const
      ) {
        assert.strictEqual(
          yield* Effect.flip(validateEnvironment(Redacted.make({ ...Redacted.value(custom), ...change }))),
          message
        )
      }

      for (const key of Object.keys(next.limits)) {
        assert.notInclude(output.edge, key)
        assert.notInclude(Redacted.value(output.server), key)

        const error = yield* resolveEnvironment(project, Redacted.make({ ...defaults, [key]: "0" })).pipe(
          expectFailure({ _tag: "ConfigError" })
        )
        assert.include(error.message, key)
      }
    }))

  it.effect("rejects obsolete app selection and preserves a configured installation", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

      yield* fs.makeDirectory("research/scratchpad", { recursive: true })
      const root = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad", prefix: "init-" })
      const cwd = path.join(root, "host")
      yield* fs.makeDirectory(cwd)
      const pem = generateKeyPairSync("ed25519").publicKey.export({ format: "pem", type: "spki" }).toString()
      yield* fs.writeFileString(path.join(root, "publisher.pem"), pem)

      const { entry } = yield* Cli
      const init = (apps?: string) => spawner.exitCode(ChildProcess.make("node", [
        entry,
        "init",
        "--non-interactive",
        "--channel",
        "rc",
        "--key",
        "../publisher.pem",
        "--feed",
        "https://example.org/channels",
        "--domain",
        "example.org",
        "--home-subdomain",
        "--routing",
        "wildcard",
        "--name",
        "Studio #1",
        ...(apps ? ["--apps", apps] : [])
      ], { cwd, stdin: "ignore" }))

      assert.notStrictEqual(yield* init("sample,sample"), 0)
      assert.deepStrictEqual(yield* fs.readDirectory(cwd), [])
      assert.strictEqual(yield* init(), 0)

      const values = Redacted.value(yield* readEnvironment(cwd))
      assert.strictEqual(values.OS_UPDATE_CHANNEL, "rc")
      assert.isUndefined(values.OS_APPS)
      assert.isUndefined(values.OWNER_SETUP_MODE)
      assert.strictEqual(values.OS_NAME, "Studio #1")
      assert.strictEqual(values.OS_HOME_SUBDOMAIN, "home")
      assert.strictEqual(values.OS_ROUTING, "wildcard")
      assert.strictEqual(yield* fs.readFileString(path.join(cwd, "publisher.pem")), pem)
      assert.notStrictEqual(yield* init(), 0)
      assert.deepStrictEqual(Redacted.value(yield* readEnvironment(cwd)), values)
    }))

  it("keeps managed app addresses separate from setup routes and other sites", () => {
    const domain = "example.org"
    assert.strictEqual(managedLabel(domain, "https://notes.example.org"), "notes")
    for (const hostname of [
      ...addresses(domain, false),
      ...addresses(domain, true),
      "a.b.example.org",
      "notes.example.org.other",
      "uikit.example.org",
      "notes.example.org:443",
      "notes.example.org/wrong"
    ]) {
      assert.isUndefined(managedLabel(domain, "https://" + hostname))
    }
    assert.isUndefined(managedLabel(domain, "http://notes.example.org"))
  })

  it.effect("binds application authority and the image to the publisher before installation", () =>
    Effect.gen(function*() {
      const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
      const manifest = {
        format: 1,
        id: "journal",
        profile: "data",
        name: "Journal",
        description: "Private notes",
        version: "1.0.0",
        surfaces: ["web", "api"],
        capabilities: { required: ["entries.read"], optional: ["entries.write"] },
        database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
      } as const
      const image = "ghcr.io/author/journal@sha256:" + "f".repeat(64)
      const { profile: _profile, ...missing } = manifest
      yield* signRelease({ ...missing, surfaces: ["web"] }, image, 1, 2, key).pipe(
        expectFailure("Invalid application manifest, image digest or schema range.")
      )

      const { signed, publisher } = yield* signRelease(manifest, image, 1, 2, key)
      const verified = yield* verify(signed)
      assert.strictEqual(verified.publisher, publisher)
      assert.deepStrictEqual(verified.release.manifest, manifest)

      const withGuides = (instructions: string) => ({
        ...manifest,
        capabilities: { ...manifest.capabilities, optional: ["mcp.skills"] },
        mcp: { skills: ["reading", "writing", "editing"].map((name) => ({ name, description: name, instructions })) }
      })
      const guided = yield* signRelease(withGuides("a".repeat(24000)), image, 1, 2, key)
      assert.strictEqual((yield* verify(guided.signed)).publisher, publisher)
      yield* signRelease(withGuides("é".repeat(24000)), image, 1, 2, key).pipe(
        expectFailure("Application release rejected: Invalid")
      )

      const withJob = (name: string) => ({
        ...manifest,
        profile: "background",
        surfaces: ["web", "api", "worker"],
        capabilities: { ...manifest.capabilities, required: ["entries.read", "jobs.run"] },
        jobs: [{ name, version: 1, input: {}, output: {}, timeout: 1000, attempts: 1, concurrency: 1 }]
      } as const)

      yield* signRelease(withJob("journal.export"), image, 1, 2, key)
      yield* signRelease(withJob("report.generate"), image, 1, 2, key).pipe(
        expectFailure("Invalid application manifest, image digest or schema range.")
      )

      const origin = "https://media.example.org"
      const declared = yield* signRelease({ ...manifest, outbound: [origin] }, image, 1, 2, key)
      assert.deepStrictEqual((yield* verify(declared.signed)).release.manifest.outbound, [origin])
      for (
        const outbound of [[origin, origin], ["http://example.org"], [origin + "/path"], ["https://user@example.org"]]
      ) {
        yield* signRelease({ ...manifest, outbound }, image, 1, 2, key).pipe(
          expectFailure("Invalid application manifest.")
        )
      }

      for (const descriptor of [
        signed.descriptor.replace("entries.read", "entries.delete"),
        signed.descriptor.replace("author", "other")
      ]) {
        assert.strictEqual((yield* Effect.flip(verify({ ...signed, descriptor }))).reason, "Signature")
      }
      for (const invalid of ["ghcr.io/author/journal:latest", image.replace("ghcr.io", "127.0.0.1")]) {
        yield* signRelease(manifest, invalid, 1, 2, key).pipe(
          expectFailure("Invalid application manifest, image digest or schema range.")
        )
      }
    }))

  it("keeps operator settings outside the release and gives generated credentials precedence", () => {
    const app = {
      project: "primary",
      id: Deployment.fields.id.make("f29364ca-1158-4589-973a-027d2486aabb"),
      slug: "journal",
      origin: "https://journal.example.org",
      issuer: "https://api.example.org",
      version: "1.0.0",
      image: "example",
      port: 4101,
      manual: false
    }
    const restored = composeFile({ ...app, project: "restored", managed: true })
    assert.notStrictEqual(restored.name, composeFile(app).name)
    assert.notDeepEqual(restored.networks, composeFile(app).networks)
    const isolated = composeFile({ ...app, managed: true, outbound: [] })
    assert.isFalse("outbound" in isolated.networks)
    assert.isFalse("outbound" in isolated.services.app.networks)
    assert.isTrue("outbound" in restored.networks)
    assert.isFalse("ports" in restored.services.app)
    assert.equal(restored.services.app.environment.ENVOYOS_TRANSPORT, "private")
    assert.equal(restored.services.app.environment.ENVOYOS_ISSUER, app.issuer)
    assert.containsSubset(restored.networks, { front: { external: true, name: restored.name + "_front" } })
    assert.equal(composeFile(app).services.app.environment.ENVOYOS_TRANSPORT, "public")
    assert.equal(composeFile({ ...app, manual: true }).services.app.environment.ENVOYOS_TRANSPORT, "public")
    assert.deepEqual(composeFile(app).services.app.env_file, [
      { path: "../settings.env", required: false, format: "raw" },
      { path: "./app.env", format: "raw" }
    ])
    assert.isUndefined(composeFile({ ...app, manual: true }).services.app.env_file)
  })

  it.effect("pins the Tide publisher and retains the signed extension and private salt on update", () =>
    Effect.gen(function*() {
      const { release, publisher } = yield* readSigned("scripts/catalog/tide.json")
      assert.strictEqual(publisher, tidePublisher)
      assert.strictEqual(release.manifest.id, "tide")

      const settings = [
        {
          key: "TIDE_EXTENSION_ORIGIN",
          kind: "extension-origin",
          extensionId: "jcbcablfcefaegbmofdcnejcilajdpif",
          label: "Extension",
          required: true
        },
        { key: "TIDE_AUDIT_IP_SALT", kind: "secret", label: "Audit salt", required: true, generated: true }
      ] as const
      const manifest = {
        format: 1,
        id: "tide",
        name: "Tide",
        description: "Settings fixture",
        version: "1.0.0-test",
        surfaces: ["web", "api"],
        capabilities: { required: [], optional: [] },
        settings
      } as const
      const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
      const image = "docker.io/local/fixture@sha256:" + "a".repeat(64)
      const signed = yield* signRelease(manifest, image, 1, 1, key)
      const fields = signed.release.manifest.settings!
      const { extensionId: _id, ...unbound } = settings[0]

      yield* signRelease({ ...manifest, settings: [unbound] }, image, 1, 1, key).pipe(
        expectFailure("Invalid application manifest.")
      )

      const fs = yield* FileSystem.FileSystem
      yield* fs.makeDirectory("research/scratchpad", { recursive: true })
      const dir = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad" })

      const initial = yield* environment(fields, {}, {})
      yield* fs.writeFileString(dir + "/settings.env", initial)
      const previous = yield* saved(dir)
      const update = yield* signRelease({ ...manifest, version: "1.0.1-test" }, image, 1, 1, key)

      assert.deepEqual(Object.keys(previous), ["TIDE_EXTENSION_ORIGIN", "TIDE_AUDIT_IP_SALT"])
      assert.strictEqual(previous.TIDE_EXTENSION_ORIGIN, "chrome-extension://jcbcablfcefaegbmofdcnejcilajdpif")
      assert.match(previous.TIDE_AUDIT_IP_SALT, /^[a-f0-9]{64}$/)
      assert.strictEqual(yield* environment(update.release.manifest.settings!, previous, {}), initial)
      assert.notStrictEqual(yield* environment(fields, {}, {}), initial)

      const app = {
        id: Deployment.fields.id.make("f29364ca-1158-4589-973a-027d2486aabb"),
        project: "primary",
        slug: manifest.id,
        origin: "https://tide.example.org",
        issuer: "https://api.example.org",
        version: update.release.version,
        image,
        manual: false,
        managed: true,
        port: 4101
      }
      yield* fs.writeFileString(dir + "/release.json", JSON.stringify(update.signed))
      yield* fs.writeFileString(dir + "/rollback.json", JSON.stringify(signed.signed))
      const next = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad" })

      // Reapproving the same release with different grants must preserve the earlier rollback.
      yield* retainVersion(next, { app, dir }, update.digest)
      assert.strictEqual((yield* previousVersion(next, app))?.digest, signed.digest)

      yield* environment(fields, {}, { NODE_OPTIONS: "bad" }).pipe(expectFailure("Unknown setting."))
      yield* environment(fields, previous, { TIDE_AUDIT_IP_SALT: "" }).pipe(
        expectFailure("The host sets TIDE_AUDIT_IP_SALT.")
      )
      yield* environment(fields, previous, { TIDE_EXTENSION_ORIGIN: "chrome-extension://" + "b".repeat(32) }).pipe(
        expectFailure("The host sets TIDE_EXTENSION_ORIGIN.")
      )
      yield* environment([{ ...fields[0], extensionId: "b".repeat(32) }], previous, {}).pipe(
        expectFailure("Check the value for TIDE_EXTENSION_ORIGIN.")
      )
    }))

  it.effect("recovers an interrupted first configuration only until the host commits it", () =>
    Effect.gen(function*() {
      const files = new Map<string, string>()
      const candidate = "encrypted settings"
      const project = "os-recovery"
      const active = "/providers/settings.json"
      const pending = "configuration.pending"
      const journal = JSON.stringify({
        project,
        prior: null,
        reconcile: false,
        restart: false,
        edge: false,
        digest: sha256Hex(candidate)
      })
      const disk = FileSystem.layerNoop({
        exists: (path) => Effect.succeed(files.has(path)),
        readFileString: (path) => Effect.succeed(files.get(path)!),
        remove: (path) =>
          Effect.sync(() => {
            files.delete(path)
          })
      })

      files.set(pending, journal)
      files.set(active, candidate)
      assert.strictEqual(
        yield* Effect.flip(recoverProviders("os-other").pipe(Effect.provide(disk))),
        "Provider rollback belongs to a different project."
      )
      assert.isTrue(files.has(pending))
      yield* recoverProviders(project).pipe(Effect.provide(disk))
      assert.isFalse(files.has(active))
      assert.isFalse(files.has(pending))

      files.set(pending, journal)
      files.set(active, candidate)
      files.set("configuration.applied", candidate)
      yield* recoverProviders(project).pipe(Effect.provide(disk))
      assert.strictEqual(files.get(active), candidate)
      assert.isFalse(files.has(pending))
    }))

  it.effect("accepts only fresh local recovery requests and requires a kit preview", () =>
    Effect.gen(function*() {
      const host = "127.0.0.1:28443"
      const origin = "http://" + host
      const proof = crypto.randomUUID()
      const { handle } = yield* recoverySession({ manifest: "", key: "" }, origin, proof)
      const submit = (overrides: Record<string, string>) =>
        handle.pipe(
          Effect.provideService(
            HttpServerRequest.HttpServerRequest,
            HttpServerRequest.fromWeb(new Request(origin + "/restore", {
              method: "POST",
              headers: { host, origin, authorization: "Bearer " + proof, ...overrides },
              body: "{}"
            }))
          )
        )

      assert.strictEqual((yield* submit({ origin: "http://example.org" })).status, 403)
      assert.strictEqual((yield* submit({ host: "example.org" })).status, 403)
      assert.strictEqual((yield* submit({ authorization: "" })).status, 403)
      const refusal = yield* submit({})
      assert.strictEqual(refusal.status, 409)
      assert.strictEqual(refusal.headers["cache-control"], "no-store")
      yield* TestClock.adjust("15 minutes")
      assert.strictEqual((yield* submit({})).status, 410)
    }))

  it.effect("requires an approved point, fencing, the exact workspace and matching new credentials", () =>
    Effect.gen(function*() {
      const snapshot = "e".repeat(64)
      const address = "example.org"
      const preview = {
        address,
        points: [{ id: snapshot, generation: crypto.randomUUID(), apps: [], at: 1, bytes: 0 }]
      }
      const password = crypto.randomUUID()
      const input = { address, snapshot, username: "owner", password, confirm: password, fenced: true, cutover: true }
      const decide = (edit: object) => authorizeRecovery(JSON.stringify({ ...input, ...edit }), preview)

      const offline = "Confirm the old host is offline, the snapshot and the new owner credentials."
      const point = "Select a point from the current preview and type the exact workspace address."
      const credentials = "Enter the same new password twice. Use 12 to 128 characters."
      for (
        const [edit, message] of [
          [{ address: "elsewhere.org" }, point],
          [{ snapshot: "f".repeat(64) }, point],
          [{ fenced: false }, offline],
          [{ cutover: false }, offline],
          [{ confirm: "different" }, credentials],
          [{ password: "small", confirm: "small" }, credentials]
        ] as const
      ) yield* decide(edit).pipe(expectFailure(message))

      const approved = yield* decide({})
      assert.strictEqual(approved.snapshot, snapshot)
      assert.isFalse(JSON.stringify(approved).includes(password))
    }))
})
