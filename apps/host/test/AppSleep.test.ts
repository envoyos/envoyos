/**
 * Tests when idle apps go to sleep and when wake markers and due runs start them again.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, describe, it } from "@effect/vitest"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { Effect, FileSystem, Layer, Path } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { TestClock } from "effect/testing"
import { generateKeyPairSync } from "node:crypto"
import process from "node:process"

import type { Deployment } from "../src/AppCompose.ts"
import { operatorHost } from "../src/AppOperator.ts"
import { readSigned, signRelease } from "../src/AppRelease.ts"
import { settle, wakeSleeping } from "../src/AppSleep.ts"
import { tideCatalog } from "./fixtures/Tide.ts"

const project = "os-0123456789abcdef"
const id = InstallationId.make("0c63f4d7-f189-4cb1-a25c-11d1e7cee90e")
const container = "a".repeat(64)
const edge = "e".repeat(64)
const postgres = "d".repeat(64)
const server = "c".repeat(64)
const minute = 60000

// Log every docker call and answer like a host with one managed app and its database pool.
const docker = (root: string, pool: number) => `#!/bin/sh
# psql reads its SQL from stdin, so match on it too.
request="$*"
if [ "$2" = "-i" ]; then request="$request $(cat)"; fi
printf '%s\\n' "$(echo "$*" | tr '\\n' ' ')" >>"${root}/calls"
case "$request" in
  *service=edge*) echo ${edge} ;;
  *service=postgres*) echo ${postgres} ;;
  *service=server*) echo ${server} ;;
  *service=app*) echo ${container} ;;
  "network ls"*) echo network ;;
  *envoyos.project*) echo ${project} ;;
  *"{{.Internal}}") echo true ;;
  *"{{if .Internal}}"*) echo 10.1.0.0/24 ;;
  *_front*) echo '{"${edge}":{},"${container}":{}}' ;;
  *_private*) echo '{"${postgres}":{},"${container}":{}}' ;;
  *rolconnlimit*) echo ${pool} ;;
esac
`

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

// One installed app in a scratch host directory, with every docker call logged to `calls`.
const host = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const cwd = process.cwd()
  const { release } = yield* readSigned(path.resolve(tideCatalog))

  yield* fs.makeDirectory("research/scratchpad", { recursive: true })
  const root = path.resolve(yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad", prefix: "sleep-" }))
  yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))

  const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
  const database = { minimum: 5, recommended: 12, listeners: 0, workflows: 0, requiresIssuer: true }
  const manifest = { ...release.manifest, profile: "background" as const, database }
  const { signed, digest } = yield* signRelease(manifest, release.image, 1, 1, key)
  const pool = database.recommended
  const state = "state/applications/" + project
  const dir = path.join(state, id, digest)
  const app: Deployment = {
    id,
    project,
    slug: manifest.id,
    version: release.version,
    origin: "https://" + manifest.id + ".example.test",
    issuer: "https://api.example.test",
    image: release.image,
    manual: false,
    managed: true,
    database: manifest.database,
    port: 4100
  }

  yield* fs.makeDirectory(dir, { recursive: true })
  yield* fs.makeDirectory("inbox")
  yield* fs.writeFileString(path.join(dir, "..", "active"), digest)
  yield* fs.writeFileString(path.join(dir, "release.json"), JSON.stringify(signed))
  yield* fs.writeFileString(path.join(dir, "deployment.json"), JSON.stringify(app))
  yield* fs.writeFileString(
    path.join(dir, "compose.json"),
    JSON.stringify({ services: { app: { environment: { DATABASE_POOL_MAX: String(pool) } } } })
  )
  yield* fs.writeFileString("calls", "")
  yield* fs.writeFileString("docker", docker(root, pool), { mode: 0o755 })

  const calls = (command: string) =>
    Effect.map(
      fs.readFileString("calls"),
      (text) => text.split("\n").filter((call) => call.startsWith("compose") && call.includes(command)).length
    )

  return {
    app,
    dir,
    state: path.join(state, id),
    stops: calls(" stop"),
    starts: calls(" up -d"),
    wake: wakeSleeping(state, "inbox", operatorHost(project, "example.test", true)),
    layer: fakeDocker(path.join(root, "docker"))
  }
})

const idle = { busy: false, wakeAt: null }

describe("AppSleep", () => {
  it.effect("stops an eligible app once after 10 idle minutes", () =>
    Effect.gen(function*() {
      const { app, dir, state, stops, layer } = yield* host
      const refresh = (running: boolean) => settle(state, dir, app, { eligible: true, running, work: idle })

      yield* Effect.gen(function*() {
        assert.isFalse(yield* refresh(true))
        yield* TestClock.adjust(9 * minute)
        assert.isFalse(yield* refresh(true))
        assert.strictEqual(yield* stops, 0)

        yield* TestClock.adjust(minute)
        assert.isTrue(yield* refresh(true))
        assert.isTrue(yield* refresh(false))
        assert.strictEqual(yield* stops, 1)
      }).pipe(Effect.provide(layer))
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

  it.effect("keeps an app awake when a run is due within a minute", () =>
    Effect.gen(function*() {
      const { app, dir, state, stops, layer } = yield* host

      yield* Effect.gen(function*() {
        yield* settle(state, dir, app, { eligible: true, running: true, work: idle })
        yield* TestClock.adjust(10 * minute)

        const work = { busy: false, wakeAt: 11 * minute }
        assert.isFalse(yield* settle(state, dir, app, { eligible: true, running: true, work }))
        assert.strictEqual(yield* stops, 0)
      }).pipe(Effect.provide(layer))
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

  it.effect("starts a sleeping app on its wake marker and deletes the marker", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const { app, dir, state, starts, wake, layer } = yield* host

      yield* Effect.gen(function*() {
        yield* settle(state, dir, app, { eligible: true, running: true, work: idle })
        yield* TestClock.adjust(10 * minute)
        yield* settle(state, dir, app, { eligible: true, running: true, work: idle })

        yield* wake
        assert.strictEqual(yield* starts, 0)

        yield* fs.writeFileString("inbox/wake-" + id, "")
        yield* wake
        assert.strictEqual(yield* starts, 1)
        assert.isFalse(yield* fs.exists("inbox/wake-" + id))
        assert.isFalse(yield* settle(state, dir, app, { eligible: true, running: true, work: idle }))
      }).pipe(Effect.provide(layer))
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

  it.effect("starts a sleeping app five seconds before its next run is due", () =>
    Effect.gen(function*() {
      const { app, dir, state, starts, wake, layer } = yield* host

      yield* Effect.gen(function*() {
        yield* settle(state, dir, app, { eligible: true, running: true, work: idle })
        yield* TestClock.adjust(10 * minute)
        yield* settle(state, dir, app, { eligible: true, running: true, work: { busy: false, wakeAt: 20 * minute } })

        yield* TestClock.adjust(10 * minute - 6000)
        yield* wake
        assert.strictEqual(yield* starts, 0)

        yield* TestClock.adjust(1000)
        yield* wake
        assert.strictEqual(yield* starts, 1)
      }).pipe(Effect.provide(layer))
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

  it.effect("never starts a paused app from a wake marker", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const { app, dir, state, starts, wake, layer } = yield* host

      yield* Effect.gen(function*() {
        yield* settle(state, dir, app, { eligible: true, running: true, work: idle })
        yield* TestClock.adjust(10 * minute)
        yield* settle(state, dir, app, { eligible: true, running: true, work: idle })
        yield* fs.writeFileString(state + "/stopped", "stopped")
        yield* fs.writeFileString("inbox/wake-" + id, "")

        yield* wake
        assert.strictEqual(yield* starts, 0)
        assert.isFalse(yield* fs.exists("inbox/wake-" + id))
      }).pipe(Effect.provide(layer))
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
})
