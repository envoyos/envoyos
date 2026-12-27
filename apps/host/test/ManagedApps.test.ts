/**
 * Tests that managed app inspection reuses one usage sample and republishes routes only when needed.
 */
import { NodeHttpClient, NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem, Layer, Path } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { generateKeyPairSync } from "node:crypto"
import process from "node:process"

import { operatorHost } from "../src/AppOperator.ts"
import { readSigned, signRelease } from "../src/AppRelease.ts"
import { containerUsage, diagnostics } from "../src/DiagnosticsHost.ts"
import { inspectManaged } from "../src/ManagedInspection.ts"
import { tideCatalog } from "./fixtures/Tide.ts"

const project = "os-0123456789abcdef"
const id = "0c63f4d7-f189-4cb1-a25c-11d1e7cee90e"
const app = "0c63f4d7f1894cb1a25c11d1e7cee90e".repeat(2)
const edge = "e".repeat(64)
const postgres = "d".repeat(64)
const server = "c".repeat(64)

// Route every docker call to a script that logs it and answers like one running managed app.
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

const docker = (root: string, rows: string) => `#!/bin/sh
# psql reads its SQL from stdin, so match on it too.
request="$*"
if [ "$4" = psql ]; then request="$request $(cat)"; fi
printf '%s\\n' "$(echo "$*" | tr '\\n' ' ')" >>"${root}/calls"
case "$request" in
  *service=edge*) echo ${edge} ;;
  *service=postgres*) echo ${postgres} ;;
  *service=server*) echo ${server} ;;
  *service=app*) echo ${app} ;;
  "ps --no-trunc"*) printf '%s|edge|Up 1 hour (healthy)\\n%s|postgres|Up 1 hour (healthy)\\n' ${edge} ${postgres} ;;
  "network ls"*) echo network ;;
  *envoyos.project*) echo ${project} ;;
  *"{{.Internal}}") echo true ;;
  *"{{if .Internal}}"*) echo 10.1.0.0/24 ;;
  *_front*) echo '{"${edge}":{},"${app}":{}}' ;;
  *_private*) echo '{"${postgres}":{},"${app}":{}}' ;;
  "inspect "*) cat "${root}/edge" ;;
  stats*) printf '%s|0.10%%|10MiB / 1GiB\\n%s|0.20%%|20MiB / 256MiB\\n' ${edge} ${app} ;;
  *Operator*) read -r body; case "$body" in *'"list"'*) echo '${rows}' ;; *) echo '{}' ;; esac ;;
  *"to_jsonb(budget)"*) echo '{"sessions":1,"active":0,"idle":1,"migrating":0,"blocked":0,"maximum":100,"reserved":3,"platform":20,"migrations":2,"applications":10,"available":60}' ;;
  *"json_build_object("*) echo '{"sessions":1,"active":0,"idle":1,"migrating":0,"blocked":0,"name":"app","workload":"app","bytes":1,"runtimeSessions":0,"runtimeActive":0,"longQueries":0,"idleTransactions":0,"deadlocks":0,"limit":null,"indexes":0,"deadRows":0}' ;;
  *"SELECT available"*) echo 60 ;;
  *pg_database_size*) echo 1000 ;;
  *meminfo*) printf '4096\\n2048\\n0.5\\n4\\n10000 8000\\n' ;;
  "exec -i ${edge}"*) cat >/dev/null ;;
  *envoyos-health) exit 1 ;;
esac
`

it.effect("refreshes an unchanged app with one usage sample and republishes its route only after the edge restarts", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const cwd = process.cwd()
    const { release } = yield* readSigned(path.resolve(tideCatalog))
    yield* fs.makeDirectory("research/scratchpad", { recursive: true })
    const root = path.resolve(yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad", prefix: "agent-" }))
    yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))

    const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
    const { signed, digest } = yield* signRelease(release.manifest, release.image, 1, 1, key)
    const origin = "https://" + release.manifest.id + ".example.test"
    const dir = path.join("state/applications", project, id, digest)
    yield* fs.makeDirectory(dir, { recursive: true })
    yield* fs.writeFileString(path.join(dir, "..", "active"), digest)
    yield* fs.writeFileString(path.join(dir, "release.json"), JSON.stringify(signed))
    yield* fs.writeFileString(
      path.join(dir, "deployment.json"),
      JSON.stringify({
        id,
        project,
        slug: release.manifest.id,
        version: release.version,
        origin,
        issuer: "https://api.example.test",
        image: release.image,
        manual: false,
        managed: true,
        port: 4100
      })
    )
    const rows = JSON.stringify([{
      id,
      slug: release.manifest.id,
      status: "active",
      healthy: false,
      digest,
      revision: 1,
      version: release.version,
      image: release.image,
      origin
    }])
    yield* fs.writeFileString("docker", docker(root, rows), { mode: 0o755 })
    yield* fs.writeFileString("edge", edge + " 2026-12-21T00:00:00Z\n")

    const refresh = Effect.gen(function*() {
      yield* fs.writeFileString("calls", "")
      const host = yield* operatorHost(project, "example.test", true)
      const usage = yield* containerUsage
      const info = yield* inspectManaged(host, usage)
      const snapshot = yield* diagnostics(host, info.managed, usage)
      const calls = (yield* fs.readFileString("calls")).split("\n")

      return {
        memory: info.managed[0]?.memory,
        apps: snapshot.apps.length,
        stats: calls.filter((call) => call.startsWith("stats")).length,
        routes: calls.filter((call) => call.startsWith("exec -i " + edge)).length
      }
    }).pipe(Effect.provide(fakeDocker(path.join(root, "docker"))))

    const first = yield* refresh
    assert.strictEqual(first.stats, 1)
    assert.isAbove(first.routes, 0)

    assert.deepStrictEqual(yield* refresh, { memory: "20MiB / 256MiB", apps: 1, stats: 1, routes: 0 })

    yield* fs.writeFileString("edge", edge + " 2026-12-21T01:00:00Z\n")
    assert.isAbove((yield* refresh).routes, 0)
  }).pipe(Effect.scoped, Effect.provide([NodeServices.layer, NodeHttpClient.layerNodeHttp])))
