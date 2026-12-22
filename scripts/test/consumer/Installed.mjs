import { installed } from "@envoyos/runtime/Installed"
import { pack, plan } from "@envoyos/runtime/Portability"
import { discover } from "@envoyos/sdk/Application"
import { decisionDomain } from "@envoyos/sdk/Installation"
import { fixtures } from "@envoyos/testing/Fixtures"
import { ConfigProvider, Effect, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter } from "effect/http"
import { SqlClient } from "effect/sql"
import assert from "node:assert/strict"
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto"

import { application } from "./app.ts"
import { routes } from "./server/Notes.ts"
import { resolveNote } from "./server/Sharing.ts"
import { expireTrials, scope } from "./server/Workspace.ts"

// Only the issuer transport is simulated. Run the generated API with the packed middleware and real database.
export const walkthrough = Effect.scoped(Effect.gen(function*() {
  const installation = randomUUID()
  const actor = randomUUID()
  const origin = "https://notes.example.test"
  const issuer = "https://api.example.test"
  // Core pushes a revocation when a grant or session changes. The walkthrough signs in again instead, with a new session
  // token, so the next request authorizes afresh without racing the push.
  let token
  const signIn = () => {
    token = randomBytes(32).toString("base64url")
  }
  signIn()
  const credential = randomBytes(32).toString("base64url")
  const category = "review"
  const operation = "notifications.send"
  let state = "Disabled"
  let revoked = false
  let identity = { actor: { kind: "owner", id: actor, fresh: true } }
  const receipts = new Map()
  const shareId = randomUUID()
  const urlForRecipient = "https://share.example.test/#" + shareId + ".example"
  let published
  const binding = { installation, origin, issuer, application: application.id }
  const decisionKey = createHash("sha256").update(credential).digest("base64url")
  const declared = [...application.capabilities.required, ...application.capabilities.optional]
  const fetch = async (url, init) => {
    const req = new Request(url, init)
    assert.equal(req.headers.get("authorization"), "Bearer " + credential)
    const input = await req.json()
    // The revocation watch stays silent and telemetry is not inspected, so neither ever answers.
    if (input._tag === "Watch" || input._tag === "Telemetry") return new Promise(() => {})
    assert.equal(input.token, token)
    if (revoked) return new Response(null, { status: 401 })
    const reply = (value) => Response.json({ ...binding, _tag: input._tag, ...value })
    if (input._tag === "Authorize") {
      const operations = declared.filter((name) => !identity.grant || identity.grant.actions.includes(name)).sort()
      const body = JSON.stringify({
        ...binding,
        ...identity,
        token: createHash("sha256").update(token).digest("base64url"),
        csrf: "proof",
        revision: 1,
        name: "Notes",
        operations,
        issued: Date.now(),
        ttl: 15000
      })
      const proof = createHmac("sha256", decisionKey).update(decisionDomain + body).digest("base64url")
      return reply({ body, proof })
    }
    if (input.operation === "sharing.documents") {
      assert.equal(input.resource, "note")
      assert.equal(input._tag, "Data")
      if (input.payload.action === "list") {
        return reply({
          allowed: true,
          value: published ?
            [{
              id: shareId,
              live: false,
              expiresAt: published.options.expiresAt,
              uses: 1,
              actions: published.options.actions,
              comments: ["Looks good."]
            }] :
            []
        })
      }
      if (input.payload.action === "publish") {
        published = input.payload
        return reply({ allowed: true, value: { id: shareId, token: shareId + ".example", url: urlForRecipient } })
      }
      assert.equal(input.payload.action, "revoke")
      assert.equal(input.payload.shareId, shareId)
      assert.equal(input.payload.id, published.id)
      published = undefined
      return reply({ allowed: true, value: true })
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

  const path = "notes/" + note.id + "/shares"
  const revision = createHash("sha256").update(JSON.stringify(["Imported", "Example"])).digest("hex")
  const view = { title: "Imported", content: "Example", revision }
  const options = { actions: ["preview", "comment"], expiresAt: Date.now() + 60000 }

  assert.deepEqual(yield* request(path), { view, shares: [] })
  assert.deepEqual(yield* resolveNote("note", note.id), view)
  assert.equal(yield* resolveNote("note", shared.id), undefined)
  assert.equal(yield* resolveNote("other", note.id), undefined)
  yield* request("notes/" + shared.id + "/shares", undefined, 404)
  yield* request(path + "?workspace=family", undefined, 403)
  yield* request(path, { revision: "a".repeat(64), options }, 409)
  assert.equal(published, undefined)
  assert.deepEqual(yield* request(path, { revision, options }), { id: shareId, url: urlForRecipient })
  assert.deepEqual(published, { action: "publish", id: note.id, revision, options })
  assert.deepEqual((yield* request(path)).shares[0].comments, ["Looks good."])

  const grant = {
    id: randomUUID(),
    workspace: "family",
    actions: ["notes.read", "notes.write"],
    revision: 1,
    tester: false,
    expires: Date.now() + 7 * 86400000
  }
  identity = { actor: { kind: "guest", id: randomUUID(), fresh: true }, grant }
  signIn()
  state = "Available"
  assert.deepEqual(yield* request("archive"), [shared])
  yield* request(path, undefined, 403)
  yield* request(path, { revision, options }, 403)
  yield* request(path + "/" + shareId, undefined, 403, "DELETE")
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
  signIn()
  yield* request("notes", draft, 403)
  yield* request("preferences", { compact: true }, 200, "PUT")
  const limited = yield* request("workspace")
  assert.equal(limited.writable, false)
  assert.equal(limited.compact, true)
  assert.equal((yield* request("notes")).items.length, 2)

  const id = randomUUID()
  const trial = { ...grant, id, workspace: "test-" + id, tester: true, actions: ["notes.read", "notes.write"] }
  identity = { actor: { kind: "guest", id: randomUUID(), fresh: true }, grant: trial }
  signIn()
  const seed = yield* request("archive")
  assert.deepEqual(seed.map((row) => row.title), ["Sample itinerary"])
  yield* request("archive?workspace=family", undefined, 403)
  yield* request("notes/" + shared.id, undefined, 404, "DELETE")
  yield* request("notes", draft)
  yield* request("preferences", { compact: true }, 200, "PUT")
  assert.equal((yield* request("archive")).length, 2)
  trial.expires = Date.now() - 1
  signIn()
  yield* request("archive", undefined, 403)
  const sql = yield* SqlClient.SqlClient
  yield* sql`UPDATE trials SET expires=0 WHERE workspace=${trial.workspace}`
  yield* expireTrials
  for (const table of ["notes", "saves", "preferences", "trials"]) {
    assert.deepEqual(yield* sql`SELECT workspace FROM ${sql(table)} WHERE workspace=${trial.workspace}`, [])
  }
  identity = owner
  signIn()
  yield* request("archive?workspace=" + trial.workspace, undefined, 403)
  assert.equal((yield* request("workspace?workspace=family")).compact, false)
  assert.equal((yield* request("notes?workspace=family")).items.length, 2)
  assert.deepEqual(yield* request("archive"), [note])
  yield* request(path + "/" + shareId, undefined, 200, "DELETE")
  assert.deepEqual((yield* request(path)).shares, [])
  const removed = yield* request("notes", { ...draft, operation: randomUUID() })
  yield* request("notes/" + removed.id, undefined, 200, "DELETE")
  assert.equal(yield* resolveNote("note", removed.id), undefined)
  revoked = true
  signIn()
  yield* request("archive", undefined, 401)
}))
