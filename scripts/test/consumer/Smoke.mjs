import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { database, migrate, verify } from "@envoyos/runtime/Database"
import { server, web } from "@envoyos/runtime/Server"
import * as Sync from "@envoyos/runtime/Sync"
import { Effect, Layer, Schedule } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { application } from "./app.ts"
import { verifySchema } from "./server/Migrations.ts"
import { Api } from "./shared/Api.ts"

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

  const { entries } = yield* HttpApiClient.make(Api, { baseUrl })
  return yield* test(entries)
}))

const program = Effect.gen(function*() {
  yield* Effect.scoped(Effect.gen(function*() {
    const client = yield* HttpClient.HttpClient
    yield* HttpRouter.serve(web(application), { disableLogger: true }).pipe(
      Layer.provide(server),
      Layer.launch,
      Effect.forkScoped
    )
    const index = yield* client.get(baseUrl + "/").pipe(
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

  const step = { version: 1, sql: "CREATE TABLE rollback_probe (id integer)" }
  const failure = yield* Effect.flip(migrate(application.id, [step, { version: 2, sql: "SELECT 1/0" }]))
  assert.equal(failure.reason, "Database")
  assert.equal(yield* migrate(application.id, []), 0)

  assert.equal((yield* Effect.flip(verifySchema)).reason, "Divergent")
  const first = yield* serve((entries) => entries.create({ payload: { title: "First", content: "Example" } }))
  yield* serve(Effect.fnUntraced(function*(entries) {
    assert.deepEqual(yield* entries.list(), [first])
    const params = { id: first.id }
    const updated = yield* entries.update({ params, payload: { title: "Updated", content: "Example" } })
    assert.equal(updated.title, "Updated")
    yield* entries.remove({ params })
    assert.deepEqual(yield* entries.list(), [])
  }))

  yield* verifySchema
  assert.equal((yield* Effect.flip(verify(application.id, []))).reason, "Divergent")
  const laptop = randomUUID()
  const phone = randomUUID()
  const id = randomUUID()

  const original = yield* serve(Effect.fnUntraced(function*(entries) {
    const before = yield* entries.pull({ payload: { device: laptop, cursor: null } })
    yield* entries.pull({ payload: { device: phone, cursor: null } })
    const attachment = yield* entries.upload({
      payload: {
        key: randomUUID(),
        name: "proof.txt",
        mediaType: "text/plain",
        base64: "cHJvb2Y="
      }
    })
    const edit = {
      id,
      device: laptop,
      operation: randomUUID(),
      base: 0,
      value: { title: "Field notes", content: "Before", attachment, updatedAt: 100 }
    }
    const accepted = yield* entries.push({ payload: edit })
    assert.equal(accepted._tag, "Accepted")
    const delta = yield* entries.pull({ payload: { device: phone, cursor: before.cursor } })
    assert.equal(delta.reset, false)
    assert.deepEqual(delta.documents, [{ id, revision: accepted.revision, value: edit.value }])
    return { edit, accepted, cursor: delta.cursor }
  }))

  yield* serve(Effect.fnUntraced(function*(entries) {
    const { edit, accepted, cursor } = original
    const update = {
      ...edit,
      base: accepted.revision,
      operation: randomUUID(),
      value: { ...edit.value, content: "After" }
    }
    const next = yield* entries.push({ payload: update })
    assert.deepEqual(yield* entries.push({ payload: edit }), accepted)
    const mismatch = yield* Effect.flip(entries.push({ payload: { ...edit, value: update.value } }))
    assert.equal(mismatch.reason, "ReusedOperation")
    const deletion = { id, device: phone, operation: randomUUID(), base: accepted.revision, value: null }
    const conflict = yield* entries.push({ payload: deletion })
    assert.deepEqual(conflict, {
      _tag: "Conflict",
      attempted: deletion,
      current: { id, revision: next.revision, value: update.value }
    })

    const archive = yield* entries.backup()
    assert.equal(archive.manifest.objects[0].base64, "cHJvb2Y=")
    const plan = yield* entries.restore({ payload: { archive, review: null } })
    assert.deepEqual(plan.conflicts, [])
    assert.equal((yield* entries.list()).length, 1)
    const [mapped] = plan.records
    assert.notEqual(mapped.id, id)
    const damaged = structuredClone(archive)
    damaged.manifest.objects[0].base64 = "eA=="
    assert.equal(
      (yield* Effect.flip(entries.restore({ payload: { archive: damaged, review: plan.review } }))).reason,
      "Integrity"
    )
    yield* entries.restore({ payload: { archive, review: plan.review } })
    const duplicate = yield* entries.restore({ payload: { archive, review: null } })
    assert.equal(duplicate.conflicts.length, 1)
    assert.equal(
      (yield* Effect.flip(entries.restore({ payload: { archive, review: plan.review } }))).reason,
      "ReviewRequired"
    )
    const restored = (yield* entries.list()).find((entry) => entry.id === mapped.id)
    assert.equal(restored.content, "After")
    assert.notEqual(restored.attachment.id, edit.value.attachment.id)
    assert.equal((yield* entries.download({ params: { id: restored.attachment.id } })).base64, "cHJvb2Y=")

    const removed = yield* entries.push({ payload: { ...deletion, operation: randomUUID(), base: next.revision } })
    const delta = yield* entries.pull({ payload: { device: laptop, cursor } })
    assert.deepEqual(delta.documents.find((item) => item.id === id), { id, revision: removed.revision, value: null })
    const expired = yield* entries.pull({
      payload: { device: laptop, cursor: { ...cursor, generation: randomUUID() } }
    })
    assert.equal(expired.reset, true)
    assert.equal(expired.documents.some((row) => row.id === mapped.id), true)
    yield* entries.revoke({ params: { id: phone } })
    assert.equal((yield* Effect.flip(entries.push({ payload: deletion }))).reason, "Revoked")
    assert.equal((yield* Effect.flip(entries.pull({ payload: { device: phone, cursor: null } }))).reason, "Revoked")
  }))

  const board = yield* Sync.pull("kanban", "alex", { device: laptop, cursor: null })
  assert.deepEqual(board.documents, [])
  const card = { id, device: laptop, operation: randomUUID(), base: 0, value: { lane: "ready", tags: ["one", "two"] } }
  yield* Sync.push("kanban", "alex", card)
  const reset = yield* Sync.pull("kanban", "alex", { device: laptop, cursor: board.cursor }, 0)
  assert.equal(reset.reset, true)
  assert.deepEqual(reset.documents, [{ id, revision: 1, value: card.value }])
  assert.equal((yield* Effect.flip(Sync.push("kanban", "bob", card))).reason, "UnknownDevice")
  assert.equal((yield* Effect.flip(migrate(application.id, [step]))).reason, "Divergent")
})

program.pipe(Effect.provide([database, FetchHttpClient.layer, NodeServices.layer]), NodeRuntime.runMain)
