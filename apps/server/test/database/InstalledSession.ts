import { assert } from "@effect/vitest"
import { Reply } from "@envoyos/api/Installed"
import { allowsLogin, decide, listActive, requireCredential } from "@envoyos/applications/Registry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { invitationAccess, invite } from "@envoyos/identity/access/Invitations"
import { Credentials } from "@envoyos/identity/Credentials"
import { issueCode, login, resolve } from "@envoyos/identity/Sessions"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Clock, Effect, FileSystem, Layer, Schema } from "effect"
import { HttpRouter } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import { installedProviders } from "../../src/modules/workspace/InstalledSearch.ts"

import { installedRoutes } from "../../src/modules/identity/Installed.ts"

type Client = { id: string; credential: string }

export const exerciseSession = Effect.fnUntraced(function*(db: Database["Service"], journal: Client, tasks: Client) {
  const host = "api.os.localhost"
  const binding = {
    installation: journal.id,
    application: "journal",
    origin: "https://journal.os.localhost",
    issuer: "https://" + host
  }
  const routes = installedRoutes({ domain: "os.localhost", suffix: "" }).pipe(
    Layer.provideMerge([
      Layer.succeed(Database, db),
      Layer.succeed(StorageProvider, yield* StorageProvider),
      Credentials.optionalLayer.pipe(Layer.provide(FileSystem.layerNoop({})))
    ])
  )
  const api = HttpRouter.toWebHandler(routes, { disableLogger: true })
  yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))

  const send = (input: object, secret = journal.credential, headers: Record<string, string> = {}) =>
    Effect.promise(() => api.handler(new Request(binding.issuer + "/installed/session", {
      method: "POST",
      headers: { host, authorization: "Bearer " + secret, "content-type": "application/json", ...headers },
      body: JSON.stringify({ ...binding, ...input })
    })))
  const post = Effect.fnUntraced(function*(input: object) {
    const response = yield* send(input)
    assert.strictEqual(response.status, 200)
    return yield* Schema.decodeUnknownEffect(Reply)(yield* Effect.promise(() => response.json()))
  })

  const verifier = opaqueToken()
  const begin = { _tag: "Begin", challenge: sha256Base64Url(verifier) }
  assert.strictEqual((yield* send(begin, tasks.credential)).status, 401)
  assert.strictEqual((yield* send(begin, journal.credential, { origin: binding.origin })).status, 401)
  assert.strictEqual((yield* send({ ...begin, installation: tasks.id })).status, 401)
  assert.strictEqual((yield* send({ ...begin, origin: "https://tasks.os.localhost" })).status, 401)
  const flow = yield* post(begin)
  if (flow._tag !== "Begin") return assert.fail("Expected an authorization redirect")
  const actor = { id: randomUUID(), kind: "owner", fresh: true } as const
  const code = yield* db.transaction((tx) => Effect.gen(function*() {
    const call = {
      tx,
      now: yield* TestClock.withLive(Clock.currentTimeMillis),
      actor,
      traceId: randomUUID(),
      origin: flow.home,
      apps: []
    }
    const family = yield* resolve(call, yield* login(call, actor, undefined))
    assert.isDefined(family)
    const url = new URL((yield* issueCode(call, flow.state, family.id)).location)
    assert.strictEqual(url.origin + url.pathname, binding.origin + "/auth/callback")
    return url.searchParams.get("code")
  }))
  const exchange = { _tag: "Exchange", state: flow.state, code, verifier }
  const result = yield* post(exchange)
  if (result._tag !== "Exchange") return assert.fail("Expected an app token")
  assert.strictEqual((yield* send(exchange)).status, 401)
  const session = yield* post({ _tag: "Session", token: result.token })
  if (session._tag !== "Session") return assert.fail("Expected an app session")
  assert.strictEqual(session.actor.id, actor.id)
  const read = { _tag: "Check", token: result.token, operation: "entries.read", resource: "entry" }
  const projection = {
    kind: "entry",
    id: "private",
    revision: 2,
    title: "First",
    text: "private content",
    path: "/?entry=private",
    deleted: false
  }
  const index = { ...read, _tag: "Data", operation: "search.index", payload: projection }
  assert.containsSubset(yield* post(index), { allowed: true, value: true })
  const source = (yield* installedProviders).find((item) => item.app === journal.id)!
  const viewer = { owner: actor.id, audience: "owner" as const, grantRevision: "1", environment: "private" }
  assert.containsSubset(yield* source.resolve(viewer, "private"), {
    title: "First",
    text: "",
    link: binding.origin + projection.path
  })
  assert.isUndefined(yield* source.resolve({ ...viewer, audience: "guest" }, "private"))
  assert.strictEqual((yield* send({ ...index, payload: { ...projection, path: "//example.org" } })).status, 401)
  yield* post({ ...index, payload: { ...projection, deleted: true } })
  yield* post(index)
  assert.isUndefined(yield* source.resolve(viewer, "private"))
  assert.containsSubset(yield* post(read), { decision: "allow" })
  assert.containsSubset(yield* post({ ...read, operation: "entries.write" }), { decision: "deny" })
  assert.strictEqual(
    (yield* send(
      { ...read, installation: tasks.id, application: "tasks", origin: "https://tasks.os.localhost" },
      tasks.credential
    )).status,
    401
  )
  yield* db.transaction((tx) => Effect.gen(function*() {
    const base = {
      tx,
      now: yield* TestClock.withLive(Clock.currentTimeMillis),
      actor,
      traceId: randomUUID(),
      origin: flow.home,
      apps: []
    }
    const owner = { ...base, installed: yield* listActive(base) }
    const row = yield* requireCredential(owner, journal.id, journal.credential)
    const guest = { ...owner, actor: { kind: "guest" as const, id: randomUUID(), fresh: true } }
    const invitation = yield* invite(owner, { app: "journal", role: "reader", days: 1, redeemHours: 1, label: "Guest" })
    yield* invitationAccess(guest, "claim", { invitation: invitation.invitation })
    assert.isFalse(yield* allowsLogin(guest, row))
    yield* invitationAccess(owner, "confirm", { id: invitation.id })
    const list = yield* invitationAccess(owner, "invitations", {})
    assert.containsSubset(list, { invitations: [{ app: "journal", label: "Guest", confirmed: true }] })
    assert.isTrue(yield* allowsLogin(guest, row))
    assert.strictEqual((yield* decide(guest, row, read)).decision, "allow")
    assert.strictEqual((yield* decide(guest, row, { ...read, operation: "entries.write" })).decision, "deny")
    yield* invitationAccess(owner, "cancel", { id: invitation.id })
    assert.isFalse(yield* allowsLogin(guest, row))
  }))
  return Effect.gen(function*() {
    assert.strictEqual((yield* send({ _tag: "Session", token: result.token })).status, 401)
    assert.strictEqual((yield* send(read)).status, 401)
  })
})
