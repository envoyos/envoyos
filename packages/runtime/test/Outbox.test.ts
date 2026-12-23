import { assert, it } from "@effect/vitest"
import { Command } from "@envoyos/sdk/Jobs"
import { ConfigProvider, Effect } from "effect"
import { FetchHttpClient, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { createHash, randomUUID } from "node:crypto"

import { migration } from "../src/Outbox.ts"
import { sender } from "../src/Worker.ts"

// Apps record this migration's digest, so a changed text makes every existing app database diverge.
it("keeps the outbox migration text frozen", () => {
  assert.strictEqual(
    createHash("sha256").update(migration).digest("hex"),
    "a0e0213d3d7b654df156fe9e44ddea61c3938eb7c679fea5988579150c3fe9ca"
  )
})

it.effect("binds delivery to one installation and distinguishes retryable failures from rejected intents", () =>
  Effect.gen(function*() {
    const installation = randomUUID()
    const credential = randomUUID()
    const owner = randomUUID()
    const run = randomUUID()
    const request = { job: "note.index", version: 1, key: "note:1", input: { noteId: "1" } }
    const intent = { installation, owner, revision: 9, request }
    const received: Array<typeof Command.Type["operation"]> = []
    let status = 200
    let body: unknown = run
    const { handler, dispose } = HttpRouter.toWebHandler(
      HttpRouter.add(
        "POST",
        "/installed/worker",
        Effect.gen(function*() {
          const incoming = yield* HttpServerRequest.HttpServerRequest
          assert.strictEqual(incoming.headers.authorization, "Bearer " + credential)
          const command = yield* HttpServerRequest.schemaBodyJson(Command)
          received.push(command.operation)
          return HttpServerResponse.jsonUnsafe(body, { status })
        }).pipe(Effect.orDie)
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(dispose))

    yield* Effect.gen(function*() {
      const { deliver } = yield* sender({
        id: "notes",
        version: "1.0.0",
        format: 1,
        profile: "background",
        name: "Notes",
        description: "Test",
        capabilities: { required: ["jobs.run"], optional: [] }
      })

      assert.strictEqual((yield* Effect.flip(deliver({ ...intent, installation: randomUUID() }))).reason, "Denied")
      assert.isEmpty(received)
      assert.strictEqual(yield* deliver(intent), run)
      assert.deepStrictEqual(received, [{ _tag: "Deliver", owner, revision: 9, request }])

      status = 429
      assert.strictEqual((yield* Effect.flip(deliver(intent))).reason, "Limited")
      status = 409
      assert.strictEqual((yield* Effect.flip(deliver(intent))).reason, "Conflict")
      status = 503
      assert.strictEqual((yield* Effect.flip(deliver(intent))).reason, "Unavailable")

      status = 400
      body = { _tag: "Invalid", requestId: "r" }
      assert.strictEqual((yield* Effect.flip(deliver(intent))).reason, "Invalid")
      status = 404
      body = { _tag: "Missing", requestId: "r" }
      assert.strictEqual((yield* Effect.flip(deliver(intent))).reason, "Denied")
    }).pipe(
      Effect.provideService(FetchHttpClient.Fetch, (url, init) => handler(new Request(url, init))),
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
        ENVOYOS_INSTALLATION: installation,
        ENVOYOS_CREDENTIAL: credential,
        ENVOYOS_ISSUER: "https://api.example.org"
      })))
    )
  }).pipe(Effect.provide(FetchHttpClient.layer)))
