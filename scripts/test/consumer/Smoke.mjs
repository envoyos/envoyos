import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { database, migrate, verify } from "@envoyos/runtime/Database"
import * as Outbox from "@envoyos/runtime/Outbox"
import { server, web } from "@envoyos/runtime/Server"
import { runAuthorized } from "@envoyos/runtime/Session"
import * as Sync from "@envoyos/runtime/Sync"
import { discover } from "@envoyos/sdk/Application"
import { grantUntil } from "@envoyos/testing/Access"
import { fixtures } from "@envoyos/testing/Fixtures"
import { Effect, FileSystem, Layer, Schedule } from "effect"
import { FetchHttpClient, HttpBody, HttpClient, HttpRouter } from "effect/http"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { SqlClient } from "effect/sql"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { application } from "./app.ts"
import { steps, verifySchema } from "./server/Migrations.ts"

const baseUrl = "http://127.0.0.1:4100"

const serve = (test) => Effect.scoped(Effect.gen(function*() {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  yield* spawner.spawn(ChildProcess.make("node", ["dist/server/Main.js"], { stderr: "inherit", stdout: "inherit" }))
  const client = yield* HttpClient.HttpClient
  const response = yield* client.get(baseUrl + "/health").pipe(
    Effect.retry({ times: 100, schedule: Schedule.spaced("100 millis") })
  )
  assert.equal(response.status, 200)
  assert.deepEqual(yield* response.json, { id: application.id, version: application.version, format: 1, ready: true })

  const request = Effect.fnUntraced(function*(method, path, body, status = 200) {
    const result = yield* client[method](baseUrl + "/api/" + path, body ? { body: HttpBody.jsonUnsafe(body) } : {})
    assert.equal(result.status, status, method + " " + path)
    return yield* result.json
  })
  return yield* test(request)
}))

const program = Effect.gen(function*() {
  if (application.surfaces.includes("web")) {
    yield* Effect.scoped(Effect.gen(function*() {
      const client = yield* HttpClient.HttpClient
      yield* HttpRouter.serve(web(application), { disableLogger: true }).pipe(
        Layer.provide(server),
        Layer.launch,
        Effect.forkScoped
      )
      // The server answers 503 while it listens but has no routes yet.
      const index = yield* client.get(baseUrl + "/").pipe(
        Effect.filterOrFail((response) => response.status !== 503),
        Effect.retry({ times: 50, schedule: Schedule.spaced("100 millis") })
      )
      assert.equal(index.headers["cache-control"], "no-cache")
      const script = (yield* index.text).match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
      assert.ok(script)
      const asset = yield* client.get(baseUrl + script)
      assert.match(asset.headers["cache-control"], /immutable/)
      assert.equal(asset.headers["x-asset-release"], index.headers["x-asset-release"])
      const unchanged = yield* client.get(baseUrl + script, { headers: { "if-none-match": asset.headers.etag } })
      assert.equal(unchanged.status, 304)
      const part = yield* client.get(baseUrl + script, { headers: { range: "bytes=2-9" } })
      assert.equal(part.status, 206)
      assert.equal(yield* part.text, (yield* asset.text).slice(2, 10))
      assert.equal((yield* client.get(baseUrl + "/assets/missing.js")).status, 404)
    }))
  }

  const step = { version: 1, sql: "CREATE TABLE rollback_probe (id integer)" }
  const failure = yield* Effect.flip(migrate(application.id, [step, { version: 2, sql: "SELECT 1/0" }]))
  assert.equal(failure.reason, "Database")
  assert.equal(yield* migrate(application.id, []), 0)
  assert.equal((yield* Effect.flip(verifySchema)).reason, "Divergent")

  const edit = { operation: randomUUID(), title: "First", content: "Example" }
  const first = yield* serve(Effect.fnUntraced(function*(request) {
    yield* request("put", "preferences", { compact: true })
    return yield* request("post", "notes", edit)
  }))

  yield* serve(Effect.fnUntraced(function*(request) {
    assert.deepEqual(yield* request("get", "notes"), { items: [first], next: null })
    assert.equal((yield* request("get", "workspace")).compact, true)
    assert.deepEqual(yield* request("post", "notes", edit), first)
    yield* request("post", "notes", { ...edit, title: "different" }, 409)
    const updated = yield* request("put", "notes/" + first.id, { ...edit, operation: randomUUID(), title: "Updated" })
    assert.equal(updated.title, "Updated")
    assert.deepEqual(yield* request("get", "archive"), [updated])
    yield* request("del", "notes/" + first.id)
    assert.deepEqual((yield* request("get", "notes")).items, [])
  }))

  {
    const { walkthrough } = yield* Effect.promise(() => import("./Installed.mjs"))
    yield* walkthrough
  }

  const principal = { installation: randomUUID(), actor: randomUUID(), app: application.id }
  const grant = grantUntil({ ...principal, capability: "notes.write", resource: "note" }, Number.MAX_SAFE_INTEGER)
  const issuer = yield* fixtures(principal, [grant])
  const write = runAuthorized(application, "notes.write", "note", Effect.void)
  yield* Effect.gen(function*() {
    yield* issuer.set("telemetry.emit", { _tag: "Denied" })
    assert.equal((yield* discover(application, "telemetry.emit"))._tag, "Denied")
    yield* write
    yield* issuer.revoke
    assert.equal((yield* Effect.flip(write))._tag, "AccessDenied")
  }).pipe(Effect.provide(issuer.layer))

  yield* verifySchema
  assert.equal((yield* Effect.flip(verify(application.id, []))).reason, "Divergent")

  const sql = yield* SqlClient.SqlClient
  if (application.profile === "background") {
    const { intent, cleanup } = yield* Effect.promise(() => import("./server/Automation.ts"))
    const pending = yield* serve((request) => request("post", "notes", { ...edit, operation: randomUUID() }))
    const job = intent(principal.installation, principal.actor, 1, pending.id, "_private")
    yield* sql.withTransaction(Effect.gen(function*() {
      yield* sql`UPDATE notes SET trashed=true WHERE id=${pending.id}`
      yield* Outbox.enqueue(job)
    }))
    const run = randomUUID()
    assert.equal((yield* Outbox.inspect(job)).status, "pending")
    assert.equal(yield* Outbox.dispatch(principal.installation, () => Effect.succeed(run)), 1)
    assert.equal((yield* Outbox.inspect(job)).run, run)
    assert.equal(yield* Outbox.dispatch(principal.installation, () => Effect.die("duplicate delivery")), 0)
    yield* cleanup(pending.id, "_private")
    assert.deepEqual(yield* sql`SELECT id FROM notes WHERE id=${pending.id}`, [])
    return
  }

  // Generate a second schema revision against the current database and run the compiled migration twice.
  const fs = yield* FileSystem.FileSystem
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const file = "server/Migrations.ts"
  const revision = [...steps, { version: steps.length + 1, sql: Sync.migration }]
  yield* fs.writeFileString(
    file,
    `import { migrate, verify } from "@envoyos/runtime/Database"
import { application } from "../app.ts"
export const steps = ${JSON.stringify(revision)}
export const migrations = migrate(application.id, steps)
export const verifySchema = verify(application.id, steps)
`
  )
  assert.equal(
    yield* spawner.exitCode(ChildProcess.make("pnpm", ["build"], { stderr: "inherit", stdout: "inherit" })),
    0
  )
  const upgrade = ChildProcess.make("node", ["dist/server/Migrate.js"], { stderr: "inherit", stdout: "inherit" })
  assert.equal(yield* spawner.exitCode(upgrade), 0)
  assert.equal(yield* spawner.exitCode(upgrade), 0)
  yield* verify(application.id, revision)

  yield* serve(Effect.fnUntraced(function*(request) {
    assert.equal((yield* request("get", "workspace")).compact, true)
    for (let note = 0; note < 20; note++) yield* request("post", "notes", { ...edit, operation: randomUUID() })
    const page = yield* request("get", "notes")
    assert.equal(page.items.length, 20)
    assert.ok(page.next)
    const more = yield* request("get", "notes?before=" + page.next)
    assert.equal(more.next, null)
    assert.equal(more.items.length, 1)
    assert.equal(new Set([...page.items, ...more.items].map((row) => row.id)).size, 21)
  }))

  const laptop = randomUUID()
  const id = randomUUID()
  const board = yield* Sync.pull("kanban", "alex", { device: laptop, cursor: null })
  assert.deepEqual(board.documents, [])
  const card = { id, device: laptop, operation: randomUUID(), base: 0, value: { lane: "ready", tags: ["one", "two"] } }
  const receipt = yield* Sync.push("kanban", "alex", card)
  assert.equal(receipt._tag, "Accepted")
  assert.deepEqual(yield* Sync.push("kanban", "alex", card), receipt)
  const changed = { ...card, value: null }
  assert.equal((yield* Effect.flip(Sync.push("kanban", "alex", changed))).reason, "ReusedOperation")
  const stale = { ...changed, operation: randomUUID() }
  assert.equal((yield* Sync.push("kanban", "alex", stale))._tag, "Conflict")
  const reset = yield* Sync.pull("kanban", "alex", { device: laptop, cursor: board.cursor }, { window: 0 })
  assert.equal(reset.reset, true)
  assert.deepEqual(reset.documents, [{ id, revision: 1, value: card.value }])
  assert.equal((yield* Effect.flip(Sync.push("kanban", "bob", card))).reason, "UnknownDevice")
  // A conflicting operation ID stays a conflict, so the retry on the current head needs a new one.
  const deletion = { ...stale, operation: randomUUID(), base: receipt.revision }
  const removed = yield* Sync.push("kanban", "alex", deletion)
  const delta = yield* Sync.pull("kanban", "alex", { device: laptop, cursor: reset.cursor })
  assert.deepEqual(delta.documents, [{ id, revision: removed.revision, value: null }])
  yield* Sync.revoke("kanban", "alex", laptop)
  assert.equal((yield* Effect.flip(Sync.push("kanban", "alex", deletion))).reason, "Revoked")
  assert.equal((yield* Effect.flip(Sync.pull("kanban", "alex", { device: laptop, cursor: null }))).reason, "Revoked")
  assert.equal((yield* Effect.flip(migrate(application.id, [step]))).reason, "Divergent")
})

program.pipe(Effect.scoped, Effect.provide([database, FetchHttpClient.layer, NodeServices.layer]), NodeRuntime.runMain)
