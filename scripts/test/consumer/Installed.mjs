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
import { expireTrials, scope } from "./server/Workspace.ts"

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
  let identity = { actor: { kind: "owner", id: actor, fresh: true } }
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
      return reply({ ...identity, csrf: "proof", revision: 1, name: "Notes" })
    }
    if (input._tag === "Check") {
      const allowed = !identity.grant || identity.grant.actions.includes(input.operation)
      return reply({ decision: allowed ? "allow" : "deny", reason: "scope", source: "policy" })
    }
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
  const auth = yield* installed(application, { allowGuests: true }).pipe(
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
      Layer.provide(auth.protectWith(scope))
    ),
    { disableLogger: true }
  )
  yield* Effect.addFinalizer(() => Effect.promise(api.dispose))
  const context = yield* Effect.context()
  const request = Effect.fnUntraced(function*(path, body, status = 200, method = body ? "POST" : "GET") {
    const response = yield* Effect.promise(() =>
      api.handler(
        new Request(origin + "/api/" + path, {
          method,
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
  const owner = identity
  const draft = { title: "List", content: "Oats", operation: randomUUID() }
  const shared = yield* request("notes?workspace=family", draft)
  assert.deepEqual(yield* request("archive"), [note])

  const grant = {
    id: randomUUID(),
    workspace: "family",
    actions: ["notes.read", "notes.write"],
    revision: 1,
    tester: false,
    expires: Date.now() + 7 * 86400000
  }
  identity = { actor: { kind: "guest", id: randomUUID(), fresh: true }, grant }
  state = "Available"
  assert.deepEqual(yield* request("archive"), [shared])
  yield* request("archive?workspace=_private", undefined, 403)
  yield* request("notes/" + note.id, { ...draft, operation: randomUUID() }, 404, "PUT")
  yield* request("notes/" + note.id, undefined, 404, "DELETE")
  assert.deepEqual(yield* request("reminders"), { _tag: "Denied" })
  assert.deepEqual(yield* request("notes/" + shared.id + "/remind", input), { _tag: "Denied" })
  assert.equal(receipts.size, 1)

  // Operation IDs are private to the actor and workspace even when the payload is identical.
  const contribution = yield* request("notes", draft)
  assert.notEqual(shared.id, contribution.id)
  assert.deepEqual(yield* request("notes", draft), contribution)
  grant.revision++
  grant.actions = ["notes.read"]
  yield* request("notes", draft, 403)
  yield* request("preferences", { compact: true }, 200, "PUT")
  const limited = yield* request("bootstrap")
  assert.equal(limited.writable, false)
  assert.equal(limited.compact, true)
  assert.equal(limited.notes.items.length, 2)

  const id = randomUUID()
  const trial = { ...grant, id, workspace: "test-" + id, tester: true, actions: ["notes.read", "notes.write"] }
  identity = { actor: { kind: "guest", id: randomUUID(), fresh: true }, grant: trial }
  const seed = yield* request("archive")
  assert.deepEqual(seed.map((row) => row.title), ["Sample itinerary"])
  yield* request("archive?workspace=family", undefined, 403)
  yield* request("notes/" + shared.id, undefined, 404, "DELETE")
  yield* request("notes", draft)
  yield* request("preferences", { compact: true }, 200, "PUT")
  assert.equal((yield* request("archive")).length, 2)
  trial.expires = Date.now() - 1
  yield* request("archive", undefined, 403)
  const sql = yield* SqlClient.SqlClient
  yield* sql`UPDATE trials SET expires=0 WHERE workspace=${trial.workspace}`
  yield* expireTrials
  for (const table of ["notes", "saves", "preferences", "trials"]) {
    assert.deepEqual(yield* sql`SELECT workspace FROM ${sql(table)} WHERE workspace=${trial.workspace}`, [])
  }
  identity = owner
  yield* request("archive?workspace=" + trial.workspace, undefined, 403)
  const family = yield* request("bootstrap?workspace=family")
  assert.equal(family.compact, false)
  assert.equal(family.notes.items.length, 2)
  assert.deepEqual(yield* request("archive"), [note])
  revoked = true
  yield* request("archive", undefined, 401)
}))
