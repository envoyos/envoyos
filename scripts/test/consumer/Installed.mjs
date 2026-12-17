import { installed } from "@envoyos/runtime/Installed"
import { pack, plan } from "@envoyos/runtime/Portability"
import { discover } from "@envoyos/sdk/Application"
import { fixtures } from "@envoyos/testing/Fixtures"
import { ConfigProvider, Effect, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter } from "effect/http"
import { SqlClient } from "effect/sql"
import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"

import { application } from "./app.ts"
import { routes } from "./server/Notes.ts"

// Only the issuer transport is simulated. Run the generated API with the packed middleware and real database.
export const walkthrough = Effect.scoped(Effect.gen(function*() {
  const installation = randomUUID()
  const actor = randomUUID()
  const origin = "https://notes.example.test"
  const issuer = "https://api.example.test"
  const token = randomBytes(32).toString("base64url")
  const credential = randomBytes(32).toString("base64url")
  const category = "review"
  const operation = "notifications.send"
  let state = "Disabled"
  let revoked = false
  const receipts = new Map()
  const fetch = async (url, init) => {
    const req = new Request(url, init)
    assert.equal(req.headers.get("authorization"), "Bearer " + credential)
    const input = await req.json()
    assert.equal(input.token, token)
    if (revoked) return new Response(null, { status: 401 })
    const reply = (value) =>
      Response.json({ installation, origin, issuer, application: application.id, _tag: input._tag, ...value })
    if (input._tag === "Session") {
      return reply({ actor: { kind: "owner", id: actor, fresh: true }, csrf: "proof", revision: 1, name: "Notes" })
    }
    if (input._tag === "Check") return reply({ decision: "allow", reason: "owner", source: "policy" })
    assert.equal(input.operation, operation)
    assert.equal(input.resource, category)
    if (input._tag === "Discover") return reply({ availability: { _tag: state } })
    assert.equal(input._tag, "Data")
    if (state !== "Available") return reply({ allowed: false, value: null })
    const key = input.payload.dedupe
    if (!receipts.has(key)) receipts.set(key, { id: randomUUID(), occurrence: randomUUID(), recordedAt: 123 })
    return reply({ allowed: true, value: receipts.get(key) })
  }
  const client = HttpClient.transformResponse(
    yield* HttpClient.HttpClient,
    (response) => Effect.provideService(response, FetchHttpClient.Fetch, fetch)
  )
  const auth = yield* installed(application).pipe(
    Effect.provideService(HttpClient.HttpClient, client),
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
      ENVOYOS_INSTALLATION: installation,
      ENVOYOS_ISSUER: issuer,
      ENVOYOS_ORIGIN: origin,
      ENVOYOS_CREDENTIAL: credential
    })))
  )
  const api = HttpRouter.toWebHandler(
    routes.pipe(
      Layer.provide(Layer.succeed(SqlClient.SqlClient, yield* SqlClient.SqlClient)),
      Layer.provide(auth.protectWith((req) => ({
        operation: req.method === "GET" ? "notes.read" : "notes.write",
        resource: req.url
      })))
    ),
    { disableLogger: true }
  )
  yield* Effect.addFinalizer(() => Effect.promise(api.dispose))
  const context = yield* Effect.context()
  const request = Effect.fnUntraced(function*(path, body, status = 200) {
    const response = yield* Effect.promise(() =>
      api.handler(
        new Request(origin + "/api/" + path, {
          method: body ? "POST" : "GET",
          headers: {
            host: "notes.example.test",
            origin,
            "x-csrf": "proof",
            cookie: "__Host-installed=" + token,
            "content-type": "application/json"
          },
          body: body ? JSON.stringify(body) : undefined
        }),
        context
      )
    )
    assert.equal(response.status, status, path)
    if (status === 200) return yield* Effect.promise(() => response.json())
  })
  const fake = yield* fixtures({ installation, actor, app: application.id })
  const check = Effect.fnUntraced(function*(tag) {
    state = tag
    yield* fake.set(operation, { _tag: tag })
    const local = yield* discover(application, operation, category).pipe(Effect.provide(fake.layer))
    assert.deepEqual(yield* request("reminders"), local)
  })

  yield* check("Disabled")
  const note = yield* request("notes", { title: "Imported", content: "Example", operation: randomUUID() })
  const remind = "notes/" + note.id + "/remind"
  const input = { operation: randomUUID() }
  for (const tag of ["NotConfigured", "QuotaExceeded", "Expired", "Unavailable"]) yield* check(tag)
  yield* check("Available")
  const receipt = yield* request(remind, input)
  assert.ok(receipt.occurrence)
  assert.deepEqual(yield* request(remind, input), receipt)
  yield* check("Denied")
  assert.deepEqual(yield* request(remind, input), { _tag: "Denied" })
  assert.equal(receipts.size, 1)
  const records = yield* request("archive")
  assert.deepEqual(records, [note])
  const archive = yield* pack({
    format: 1,
    application: application.id,
    installation,
    objects: [],
    records: records.map(({ id, title, content }) => ({
      origin: { installation, kind: "note", id, revision: 1, sensitivity: "private" },
      content: { title, content },
      attachments: [],
      links: []
    }))
  })
  const report = yield* plan(archive, {
    application: application.id,
    installation: randomUUID(),
    occupied: new Set(),
    availableBytes: 0,
    allowImport: true,
    accepts: (kind, value) => kind === "note" && typeof value.title === "string" && typeof value.content === "string"
  })
  assert.deepEqual(report.conflicts, [])
  revoked = true
  yield* request("archive", undefined, 401)
}))
