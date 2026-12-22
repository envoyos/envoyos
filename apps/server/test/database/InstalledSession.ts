import { NodeServices } from "@effect/platform-node"
import { assert } from "@effect/vitest"
import { save } from "@envoyos/agents/Definitions"
import { worker } from "@envoyos/agents/Runner"
import * as Budgets from "@envoyos/ai/Budgets"
import { configure } from "@envoyos/ai/Models"
import { Reply } from "@envoyos/api/Installed"
import { allowsLogin, decide, guestLauncher } from "@envoyos/applications/Access"
import { listActive, requireCredential } from "@envoyos/applications/Registry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { invitationAccess, invite } from "@envoyos/identity/access/Invitations"
import { owner as ownerTable } from "@envoyos/identity/passkeys/Schema"
import { issueCode, login, resolve } from "@envoyos/identity/Sessions"
import { denySetup, requestSetup } from "@envoyos/integrations/Setup"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { resolveBranding } from "@envoyos/protocol/Branding"
import { OwnerId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { Decision } from "@envoyos/sdk/Installation"
import { Receipt } from "@envoyos/sdk/Notifications"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { StorageConfig } from "@envoyos/storage/StorageConfig"
import { expectFailure } from "@envoyos/testing/Failures"
import { Clock, Effect, Layer, Result, Schema } from "effect"
import { FetchHttpClient, HttpRouter } from "effect/http"
import { TestClock } from "effect/testing"
import { WorkflowEngine } from "effect/workflow"
import { createHmac, randomUUID } from "node:crypto"

import { installedProviders } from "../../src/modules/workspace/InstalledSearch.ts"
import { agentPass } from "../fixtures/AgentStages.ts"
import { receiver } from "../fixtures/Model.ts"
import { asRequest } from "../fixtures/Request.ts"
import { serverServices } from "../fixtures/ServerServices.ts"
import { verifyInbox } from "./InstalledInbox.ts"

import { AccessRevocations } from "../../src/modules/identity/AccessRevocations.ts"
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
  const { services, calls } = yield* receiver
  const branding = Result.getOrThrow(resolveBranding({ OS_HOME_SUBDOMAIN: "home" }))
  const routes = installedRoutes({ branding }).pipe(
    Layer.provideMerge([
      Layer.succeed(Database, db),
      Layer.succeed(StorageProvider, yield* StorageProvider),
      Layer.succeed(StorageConfig, yield* StorageConfig),
      Layer.succeed(TelegramConfig, yield* TelegramConfig),
      AccessRevocations.layer,
      FetchHttpClient.layer,
      NodeServices.layer,
      serverServices,
      TelegramConfig.layer,
      services
    ])
  )
  const api = HttpRouter.toWebHandler(routes, { disableLogger: true })
  yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))

  const send = (input: object, secret = journal.credential, headers: Record<string, string> = {}) =>
    Effect.promise(() => api.handler(new Request(binding.issuer + "/installed/session", {
      method: "POST",
      headers: { host, authorization: "Bearer " + secret, "content-type": "application/json", ...headers },
      body: JSON.stringify({ ...binding, protocol: 1, ...input })
    })))
  const post = Effect.fnUntraced(function*(input: object) {
    const response = yield* send(input)
    assert.strictEqual(response.status, 200)
    return yield* Schema.decodeUnknownEffect(Reply)(yield* Effect.promise(() => response.json()))
  })

  // Each decision must verify with the key the app derives from its own credential.
  const authorize = Effect.fnUntraced(function*(token: string) {
    const reply = yield* post({ _tag: "Authorize", token })
    if (reply._tag !== "Authorize") return assert.fail("Expected a signed decision")
    const expected = createHmac("sha256", sha256Base64Url(journal.credential))
      .update("envoyos:decision:1:" + reply.body)
      .digest("base64url")
    assert.strictEqual(reply.proof, expected)
    const decision = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Decision))(reply.body)
    assert.strictEqual(decision.token, sha256Base64Url(token))
    return decision
  })

  const verifier = opaqueToken()
  const begin = { _tag: "Begin", challenge: sha256Base64Url(verifier) }
  assert.strictEqual((yield* send(begin, tasks.credential)).status, 401)
  assert.strictEqual((yield* send(begin, journal.credential, { origin: binding.origin })).status, 401)
  assert.strictEqual((yield* send({ ...begin, installation: tasks.id })).status, 401)
  assert.strictEqual((yield* send({ ...begin, origin: "https://tasks.os.localhost" })).status, 401)
  const flow = yield* post(begin)
  if (flow._tag !== "Begin") return assert.fail("Expected an authorization redirect")
  assert.strictEqual(flow.home, "https://home.os.localhost")

  const actor = { id: OwnerId.make(randomUUID()), kind: "owner", fresh: true } as const
  const code = yield* db.transaction((tx) => Effect.gen(function*() {
    const call = {
      tx,
      now: yield* TestClock.withLive(Clock.currentTimeMillis),
      actor,
      traceId: randomUUID(),
      origin: flow.home,
      apps: []
    }
    const family = yield* resolve(yield* login(actor, undefined).pipe(asRequest(call))).pipe(asRequest(call))
    assert.isDefined(family)
    const url = new URL((yield* issueCode(flow.state, family.id).pipe(asRequest(call))).location)
    assert.strictEqual(url.origin + url.pathname, binding.origin + "/auth/callback")
    return url.searchParams.get("code")
  }))
  const exchange = { _tag: "Exchange", state: flow.state, code, verifier }
  const result = yield* post(exchange)
  if (result._tag !== "Exchange") return assert.fail("Expected an app token")
  assert.strictEqual((yield* send(exchange)).status, 401)
  const session = yield* authorize(result.token)
  assert.containsSubset(session, { ...binding, actor })
  assert.deepStrictEqual(session.operations, [
    "agents.run",
    "connections.execute",
    "connections.list",
    "entries.read",
    "intelligence.use",
    "notifications.send",
    "search.index",
    "services.background",
    "sharing.documents"
  ])
  assert.isAtMost(session.ttl, 15000)
  assert.isAbove(session.ttl, 0)
  const authorizeOwner = { _tag: "Authorize", token: result.token }

  // The watch answers after the credential check commits and starts with an Alive frame.
  const watch = yield* send({ _tag: "Watch" })
  assert.strictEqual(watch.headers.get("content-type"), "application/x-ndjson")
  const signals = watch.body!.getReader()
  const first = new TextDecoder().decode((yield* Effect.promise(() => signals.read())).value)
  assert.deepStrictEqual(JSON.parse(first), { ...binding, _tag: "Alive", generation: 0 })
  yield* Effect.promise(() => signals.cancel())
  assert.strictEqual((yield* send({ _tag: "Watch" }, tasks.credential)).status, 401)
  // Journal does not declare telemetry.emit, so its measurements are refused with the credential alone.
  const measurement = { operation: "document.read", durationMs: 3, outcome: "Success" }
  assert.strictEqual((yield* send({ _tag: "Telemetry", measurements: [measurement] })).status, 403)
  const read = { _tag: "Discover", token: result.token, operation: "entries.read", resource: "entry" }
  const discovery = read
  assert.containsSubset(yield* post(discovery), { availability: { _tag: "Available" } })
  assert.containsSubset(yield* post({ ...discovery, operation: "entries.write" }), { availability: { _tag: "Denied" } })
  assert.containsSubset(yield* post({ ...discovery, operation: "connections.list" }), {
    availability: { _tag: "Available" }
  })
  assert.strictEqual((yield* send(discovery, tasks.credential)).status, 401)

  const query = { ...read, _tag: "Data", operation: "intelligence.use", resource: "summary" }
  const prompt = { role: "summary", key: randomUUID(), input: "Private entry", privacy: "private" }
  const generate = { ...query, payload: { action: "generate", prompt } }
  yield* db.insert(ownerTable).values({ id: actor.id })

  const inbox = {
    ...query,
    operation: "notifications.send",
    resource: "review",
    payload: {
      category: "review",
      title: "Review",
      summary: "Open Notes.",
      urgency: "normal",
      dedupe: "review1",
      group: "notes"
    }
  }
  const receipt = yield* post(inbox)
  if (receipt._tag !== "Data") return assert.fail("Expected a notification receipt")
  assert.isTrue(Schema.is(Receipt)(receipt.value))
  assert.deepEqual(yield* post(inbox), receipt)

  const token = { backend: actor.id, release: "1.0.0" }
  const background = { ...generate, token }
  const revision = { ...background, operation: "services.background", resource: "revision", payload: null }
  assert.containsSubset(yield* post(revision), { allowed: true, value: session.revision })
  assert.strictEqual((yield* send({ ...revision, resource: "other" })).status, 403)
  assert.strictEqual((yield* send({ ...revision, token: { ...token, backend: randomUUID() } })).status, 401)
  assert.containsSubset(yield* post(background), { allowed: true, value: { failure: "NotConfigured" } })
  assert.strictEqual((yield* send({ ...background, token: { ...token, backend: randomUUID() } })).status, 401)
  assert.strictEqual((yield* send({ ...background, token: { ...token, release: "1.1.0" } })).status, 401)
  assert.strictEqual(
    (yield* send({ ...background, operation: "connections.list", resource: "bindings", payload: {} })).status,
    403
  )
  assert.containsSubset(yield* post({ ...background, operation: "telegram.commands" }), {
    allowed: false,
    value: null
  })

  // The same signed capability is optional and ungranted in the second installation.
  const ungranted = {
    ...background,
    application: "tasks",
    origin: "https://tasks.os.localhost",
    installation: tasks.id
  }
  assert.strictEqual((yield* send(ungranted, tasks.credential)).status, 403)

  assert.containsSubset(yield* post(generate), { value: { failure: "NotConfigured" } })
  assert.containsSubset(yield* post({ ...query, operation: "connections.list", resource: "bindings", payload: {} }), {
    value: []
  })
  assert.containsSubset(
    yield* post({ ...query, operation: "agents.run", resource: "definitions", payload: { action: "list" } }),
    { value: [] }
  )
  const principal = { owner: actor.id, apps: [journal.id], trace: randomUUID(), fresh: true }
  const pendingSetup = yield* TestClock.withLive(requestSetup(principal, journal.id, { setup: "inbox" }))
  assert.containsSubset(
    yield* post({ ...query, operation: "connections.list", resource: "bindings", payload: { setup: "inbox" } }),
    { value: { state: "pending", id: pendingSetup.id } }
  )
  assert.include(pendingSetup.url, "/applications/journal#setup=")
  yield* requestSetup({ ...principal, owner: OwnerId.make(randomUUID()) }, journal.id, { status: pendingSetup.id })
    .pipe(
      expectFailure({ _tag: "IntegrationError", reason: "Missing" })
    )
  yield* denySetup(principal, pendingSetup.id)
  assert.strictEqual((yield* requestSetup(principal, journal.id, { status: pendingSetup.id })).state, "denied")
  yield* denySetup(principal, pendingSetup.id).pipe(expectFailure({ _tag: "IntegrationError", reason: "Conflict" }))
  yield* requestSetup(principal, journal.id, { setup: "inbox" }, session.revision + 1).pipe(
    expectFailure({ _tag: "IntegrationError", reason: "Denied" })
  )
  const expiring = yield* requestSetup(principal, journal.id, { setup: "inbox" })
  yield* TestClock.adjust("16 minutes")
  assert.strictEqual((yield* requestSetup(principal, journal.id, { status: expiring.id })).state, "expired")

  yield* verifyInbox(principal, journal.id)
  const config = {
    name: "local",
    model: "test",
    provider: "ollama",
    enabled: true,
    apps: [],
    aliases: [],
    roles: [{ app: journal.id, role: "summary" }],
    modes: ["text", "structured"],
    privacy: ["private"],
    context: 4096,
    maxTokens: 100,
    streaming: true,
    pricing: { revision: 1, input: 1000000, output: 1000000 }
  } as const
  const discoverModel = { ...query, _tag: "Discover" }
  assert.containsSubset(yield* post(discoverModel), { availability: { _tag: "NotConfigured" } })
  yield* configure(principal, config).pipe(Effect.provide(services))
  assert.containsSubset(yield* post(discoverModel), { availability: { _tag: "Available" } })
  const cap = yield* Budgets.configure(principal, { period: "day", app: journal.id, limit: 100000, requests: 0 })
  assert.containsSubset(yield* post(discoverModel), { availability: { _tag: "QuotaExceeded" } })
  assert.containsSubset(yield* post(generate), { value: { failure: "Budget", charge: "uncharged" } })
  yield* Budgets.remove(principal, cap.id)
  assert.containsSubset(yield* post({ ...generate, resource: "other" }), { value: { failure: "Denied" } })
  assert.containsSubset(yield* post(generate), { value: { text: "Done", cost: 8, model: "test", charge: "settled" } })
  assert.containsSubset(yield* post(generate), { value: { failure: "Conflict" } })

  const stream = yield* send({ ...query, payload: { action: "stream", prompt: { ...prompt, key: randomUUID() } } })
  assert.strictEqual(stream.headers.get("content-type"), "application/x-ndjson")
  const frames = (yield* Effect.promise(() => stream.text())).trim().split("\n").map((line) =>
    Schema.decodeUnknownSync(Schema.fromJsonString(Reply))(line)
  )
  assert.containsSubset(frames.at(-1), {
    value: { type: "completed", result: { cost: 11, model: "test", charge: "settled" } }
  })
  assert.deepStrictEqual(calls, ["test", "test"])

  yield* configure(principal, { ...config, model: "test-agent", revision: 1 }).pipe(Effect.provide(services))
  const agent = yield* save(principal, {
    app: journal.id,
    definition: {
      name: "assistant",
      profile: "summary",
      instructions: "Private instructions",
      privacy: "private",
      skills: [],
      grants: [],
      maxTurns: 2,
      maxTools: 0,
      maxCost: 50000,
      maxTokens: 100,
      timeout: 120000,
      retention: 60000
    }
  })
  const command = { ...query, operation: "agents.run" }
  const preflight = yield* post({ ...command, resource: "definitions", payload: { action: "list" } })
  assert.notInclude(JSON.stringify(preflight), "Private instructions")
  assert.containsSubset(preflight, { value: [{ maxCost: 50000, paused: false, revision: 1 }] })
  const submitted = yield* post({
    ...command,
    resource: agent.id,
    payload: {
      action: "submit",
      input: { key: randomUUID(), revision: 1, task: "Get started" }
    }
  })
  const { value: { id } } = yield* Schema.decodeUnknownEffect(
    Schema.Struct({ value: Schema.Struct({ id: Schema.String }) })
  )(submitted)
  yield* TestClock.withLive(agentPass([])).pipe(
    Effect.provide(worker([]).pipe(Layer.provideMerge(WorkflowEngine.layerMemory), Layer.provideMerge(services)))
  )
  assert.containsSubset(yield* post({ ...command, resource: id, payload: { action: "inspect" } }), {
    value: { answer: "Ready", cost: 8 }
  })

  yield* configure(principal, { ...config, roles: [], revision: 2 }).pipe(Effect.provide(services))
  assert.containsSubset(yield* post(generate), { value: { failure: "NotConfigured" } })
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
  const guest = { ...viewer, audience: "guest" as const }
  const lookup = (who: typeof viewer | typeof guest) =>
    Effect.map(source.resolveMany(who, ["private"]), (found) => found.get("private"))
  assert.containsSubset(yield* lookup(viewer), {
    title: "First",
    text: "",
    link: binding.origin + projection.path
  })
  assert.isUndefined(yield* lookup(guest))
  assert.strictEqual((yield* send({ ...index, payload: { ...projection, path: "//example.org" } })).status, 400)
  yield* post({ ...index, payload: { ...projection, deleted: true } })
  yield* post(index)
  assert.isUndefined(yield* lookup(viewer))

  const revoke = { action: "revoke", id: randomUUID(), shareId: randomUUID() }
  const missing = yield* send({ ...read, _tag: "Data", operation: "sharing.documents", payload: revoke })
  assert.strictEqual(missing.status, 404)
  assert.containsSubset(yield* Effect.promise(() => missing.json()), { _tag: "Missing" })

  assert.strictEqual(
    (yield* send(
      { ...authorizeOwner, installation: tasks.id, application: "tasks", origin: "https://tasks.os.localhost" },
      tasks.credential
    )).status,
    401
  )
  const pending = yield* post(begin)
  if (pending._tag !== "Begin") return assert.fail("Expected a guest login")
  const claimed = yield* db.transaction((tx) => Effect.gen(function*() {
    const base = {
      tx,
      now: yield* TestClock.withLive(Clock.currentTimeMillis),
      actor,
      traceId: randomUUID(),
      origin: flow.home,
      apps: []
    }
    const owner = { ...base, installed: yield* listActive().pipe(asRequest(base)) }
    const row = yield* requireCredential(journal.id, journal.credential).pipe(asRequest(owner))
    const guest = { ...owner, actor: { kind: "guest" as const, id: PrincipalId.make(randomUUID()), fresh: true } }
    const invitation = yield* invite({
      app: "journal",
      role: "reader",
      workspace: "family",
      actions: ["entries.read"],
      days: 1,
      redeemHours: 1,
      label: "Guest"
    }).pipe(asRequest(owner))
    yield* invitationAccess("claim", { invitation: invitation.invitation }).pipe(asRequest(guest))
    assert.isFalse(yield* allowsLogin(row).pipe(asRequest(guest)))
    assert.deepStrictEqual(yield* guestLauncher().pipe(asRequest(guest)), [])
    yield* invitationAccess("confirm", { id: invitation.id, guestId: guest.actor.id }).pipe(asRequest(owner))
    const list = yield* invitationAccess("invitations", {}).pipe(asRequest(owner))
    assert.containsSubset(list, { invitations: [{ app: "journal", label: "Guest", confirmed: true }] })
    assert.isTrue(yield* allowsLogin(row).pipe(asRequest(guest)))
    assert.deepStrictEqual((yield* guestLauncher().pipe(asRequest(guest))).map((app) => app.id), [journal.id])
    assert.strictEqual((yield* decide(row, read).pipe(asRequest(guest))).decision, "allow")
    assert.strictEqual(
      (yield* decide(row, { ...read, operation: "entries.write" }).pipe(asRequest(guest))).decision,
      "deny"
    )
    const family = yield* resolve(yield* login(guest.actor, undefined).pipe(asRequest(guest))).pipe(asRequest(guest))
    assert.isDefined(family)
    const url = new URL((yield* issueCode(pending.state, family.id).pipe(asRequest(guest))).location)
    return { code: url.searchParams.get("code"), now: base.now, actor: guest.actor, id: invitation.id }
  }))
  const opened = yield* post({ ...exchange, state: pending.state, code: claimed.code })
  if (opened._tag !== "Exchange") return assert.fail("Expected guest token")
  const guestToken = { _tag: "Authorize", token: opened.token }
  const guestDecision = yield* authorize(opened.token)
  assert.containsSubset(guestDecision, { grant: { workspace: "family", actions: ["entries.read"], tester: false } })
  assert.deepStrictEqual(guestDecision.operations, ["entries.read"])
  assert.isAtMost(guestDecision.ttl, guestDecision.grant!.expires - guestDecision.issued)
  yield* db.transaction((tx) => Effect.gen(function*() {
    const current = { tx, now: claimed.now, actor, traceId: randomUUID(), origin: flow.home, apps: [] }
    const owner = { ...current, installed: yield* listActive().pipe(asRequest(current)) }
    yield* invitationAccess("cancel", { id: claimed.id }).pipe(asRequest(owner))
    const next = yield* invite({
      app: "journal",
      role: "tester",
      days: 7,
      redeemHours: 1,
      label: "Sandbox",
      actions: ["entries.read"]
    }).pipe(asRequest(owner))
    yield* invitationAccess("claim", { invitation: next.invitation }).pipe(
      asRequest({ ...owner, actor: claimed.actor })
    )
    yield* invitationAccess("confirm", { id: next.id, guestId: claimed.actor.id }).pipe(asRequest(owner))
  }))
  assert.strictEqual((yield* send(guestToken)).status, 401)
  assert.strictEqual((yield* send({ ...read, token: opened.token })).status, 401)
  assert.strictEqual((yield* send(authorizeOwner)).status, 200)
  return {
    disabled: Effect.gen(function*() {
      assert.strictEqual((yield* send(background)).status, 401)
      assert.strictEqual((yield* send(authorizeOwner)).status, 401)
    }),
    reenabled: Effect.gen(function*() {
      assert.strictEqual((yield* send(authorizeOwner)).status, 401)
      assert.strictEqual((yield* send(read)).status, 401)
      assert.containsSubset(yield* post(background), { allowed: true, value: { failure: "NotConfigured" } })
    })
  }
})
