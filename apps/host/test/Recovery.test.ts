/**
 * Tests backup cleanup and the release checks of a recovery.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Console, Effect, FileSystem, Layer, Path } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { TestClock } from "effect/testing"
import { generateKeyPairSync, randomUUID } from "node:crypto"
import process from "node:process"

import { signRelease } from "../src/AppRelease.ts"
import { DockerFailed } from "../src/HostError.ts"
import type { Host, State } from "../src/Installation.ts"
import { verifyRecoveredApp } from "../src/RecoveredApp.ts"
import { listBackups, snapshot } from "../src/Recovery.ts"
import type { Runtime } from "../src/Runtime.ts"

const now = 1_800_000_000_000

const state: State = {
  current: { signed: "signed", volume: "os-0123456789abcdef-0123456789abcdef" },
  previous: null
}

// The cold backup runs in the postgres container, which writes the archive into the mounted backup folder.
const database = (fail: boolean) =>
  ({
    compose: Effect.fnUntraced(function*(args: ReadonlyArray<string>) {
      const fs = yield* FileSystem.FileSystem
      const mount = args.find((arg) => arg.endsWith(":/snapshot"))!.slice(0, -":/snapshot".length)

      yield* fs.writeFileString(mount + "/cluster.tar", "partial archive").pipe(Effect.orDie)
      if (fail) {
        return yield* new DockerFailed({
          message: "Docker compose run failed.",
          command: "compose run",
          reason: "Exit"
        })
      }
      yield* fs.writeFileString(mount + "/checksum", "checksum").pipe(Effect.orDie)
    })
  }) as unknown as Runtime

const installation = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const directory = "research/scratchpad"

  yield* fs.makeDirectory(directory, { recursive: true })
  const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "recovery-" })
  const cwd = process.cwd()

  yield* fs.makeDirectory(root + "/backups", { mode: 0o700 })
  yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))
  yield* TestClock.setTime(now)
})

it.effect("removes the backup folder when the cold archive fails", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem

    yield* installation

    yield* snapshot(database(true), state).pipe(expectFailure({ _tag: "DockerFailed", reason: "Exit" }))
    assert.deepStrictEqual(yield* fs.readDirectory("backups"), [])
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("removes partial backups older than an hour and keeps a recent one", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const stale = "." + String(now - 2 * 3_600_000) + "-0123abcd.partial"
    const recent = "." + String(now - 60_000) + "-0123abcd.partial"

    yield* installation
    yield* fs.makeDirectory(path.join("backups", stale, "nested"), { recursive: true })
    yield* fs.writeFileString(path.join("backups", stale, "cluster.tar"), "killed archive")
    yield* fs.makeDirectory(path.join("backups", recent))

    const id = yield* snapshot(database(false), state)

    assert.deepStrictEqual((yield* fs.readDirectory("backups")).sort(), [recent, id].sort())
    assert.deepStrictEqual((yield* fs.readDirectory(path.join("backups", id))).sort(), [
      "checksum",
      "cluster.tar",
      "state.json"
    ])
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

// Route every docker call to a script that answers like an isolated recovered cluster.
const fakeDocker = (script: string) =>
  Layer.effect(
    ChildProcessSpawner.ChildProcessSpawner,
    Effect.gen(function*() {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

      return ChildProcessSpawner.make((command) =>
        spawner.spawn(
          command._tag === "StandardCommand" && command.command === "docker"
            ? ChildProcess.make(script, command.args, command.options)
            : command
        )
      )
    })
  ).pipe(Layer.provideMerge(NodeServices.layer))

it.effect("lists each complete backup as the identifier restore accepts, newest first", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const lines: Array<string> = []
    const host = {
      read: (file: string) => Effect.map(fs.readFileString(file), (text) => JSON.parse(text) as State),
      verify: (signed: string) => Effect.succeed({ version: signed === "signed" ? "1.2.0" : "unknown" })
    } as unknown as Host

    yield* installation
    yield* snapshot(database(false), state)
    yield* TestClock.adjust(60_000)
    yield* snapshot(database(false), state)
    yield* fs.makeDirectory("backups/." + String(now) + "-0123abcd.partial")

    yield* listBackups(host).pipe(
      Effect.provideService(Console.Console, { ...console, log: (...args) => lines.push(args.join(" ")) })
    )
    const ids = (yield* fs.readDirectory("backups")).filter((name) => !name.startsWith(".")).sort().reverse()
    assert.deepStrictEqual(lines.map((line) => line.split("\t").slice(0, 3)), [
      [ids[0], new Date(now + 60_000).toISOString(), "1.2.0"],
      [ids[1], new Date(now).toISOString(), "1.2.0"]
    ])
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("checks the release of every active app, not only the first", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const project = "os-0123456789abcdef"
    const recovered = "c".repeat(64)
    const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()

    yield* installation

    const install = Effect.fnUntraced(function*(slug: string) {
      const id = randomUUID()
      const image = "ghcr.io/author/" + slug + "@sha256:" + "f".repeat(64)
      const manifest = {
        format: 1,
        id: slug,
        profile: "static",
        name: slug,
        description: "Test utility",
        version: "1.0.0",
        surfaces: ["web"],
        capabilities: { required: [], optional: [] }
      } as const
      const { signed, digest, publisher } = yield* signRelease(manifest, image, 1, 1, key)
      const dir = path.join("state/managed/state/applications", project, id, digest)

      yield* fs.makeDirectory(dir, { recursive: true })
      yield* fs.writeFileString(path.join(dir, "..", "active"), digest)
      yield* fs.writeFileString(path.join(dir, "release.json"), JSON.stringify(signed))
      yield* fs.writeFileString(
        path.join(dir, "deployment.json"),
        JSON.stringify({
          id,
          project,
          slug,
          version: "1.0.0",
          origin: "https://" + slug + ".example.test",
          issuer: "https://api.example.test",
          image,
          manual: false,
          static: true,
          port: 4100
        })
      )

      return { id, digest, publisher }
    })
    const first = yield* install("clock")
    const second = yield* install("timer")

    yield* fs.writeFileString(
      "docker",
      [
        "#!/bin/sh",
        "case \"$1\" in",
        "  network) echo true ;;",
        "  ps) echo " + "a".repeat(64) + " ;;",
        "  exec) cat >/dev/null; cat \"$(dirname \"$0\")/query\" ;;",
        "  create) echo probe ;;",
        "  cp) printf '<!doctype html><title>Tool</title>' >\"$3/index.html\"; echo cp >>\"$(dirname \"$0\")/probes\" ;;",
        "  rm) ;;",
        "  *) exit 1 ;;",
        "esac",
        ""
      ].join("\n"),
      { mode: 0o755 }
    )
    const verify = Effect.fnUntraced(function*(rows: Array<{ id: string; digest: string; publisher: string }>) {
      yield* fs.writeFileString("query", recovered + "\n" + JSON.stringify(rows) + "\n")
      yield* verifyRecoveredApp(".", project, recovered)
    }, Effect.provide(fakeDocker(path.resolve("docker"))))

    yield* verify([first, second])
    assert.strictEqual(yield* fs.readFileString("probes"), "cp\ncp\n")

    yield* verify([first, { ...second, digest: "0".repeat(64) }]).pipe(
      expectFailure({ _tag: "ReleaseRejected", reason: "Mismatch" })
    )
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
