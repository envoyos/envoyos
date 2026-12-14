import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { database, migrate } from "@envoyos/runtime/Database"
import { Effect, Schedule } from "effect"
import { FetchHttpClient, HttpClient } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import assert from "node:assert/strict"
import { application } from "./app.ts"
import { Api } from "./shared/Api.ts"

const baseUrl = "http://127.0.0.1:4100"

const serve = (test) => Effect.scoped(Effect.gen(function*() {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  yield* spawner.spawn(ChildProcess.make("node", ["dist/server/Main.js"], { stderr: "inherit", stdout: "inherit" }))
  const client = yield* HttpClient.HttpClient
  const response = yield* client.get(baseUrl + "/health").pipe(
    Effect.retry({ times: 100, schedule: Schedule.spaced("100 millis") })
  )
  assert.equal((yield* response.json).id, application.id)

  const { entries } = yield* HttpApiClient.make(Api, { baseUrl })
  return yield* test(entries)
}))

const program = Effect.gen(function*() {
  const step = { version: 1, sql: "CREATE TABLE rollback_probe (id integer)" }
  const failure = yield* Effect.flip(migrate(application.id, [step, { version: 2, sql: "SELECT 1/0" }]))
  assert.equal(failure.reason, "Database")
  assert.equal(yield* migrate(application.id, []), 0)

  const first = yield* serve((entries) => entries.create({ payload: { title: "First", content: "Example" } }))
  yield* serve(Effect.fnUntraced(function*(entries) {
    assert.deepEqual(yield* entries.list(), [first])
    const params = { id: first.id }
    const updated = yield* entries.update({ params, payload: { title: "Updated", content: "Example" } })
    assert.equal(updated.title, "Updated")
    yield* entries.remove({ params })
    assert.deepEqual(yield* entries.list(), [])
  }))
  assert.equal((yield* Effect.flip(migrate(application.id, [step]))).reason, "Divergent")
})

program.pipe(Effect.provide([database, FetchHttpClient.layer, NodeServices.layer]), NodeRuntime.runMain)
