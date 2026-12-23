/**
 * A Journal app signed in through the installed session protocol, and a Tasks app beside it with fewer grants.
 */
import { NodeServices } from "@effect/platform-node"
import { assert } from "@effect/vitest"
import { Reply } from "@envoyos/api/Installed"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { issueCode, login, resolve } from "@envoyos/identity/Sessions"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { resolveBranding } from "@envoyos/protocol/Branding"
import { Decision } from "@envoyos/sdk/Installation"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { StorageConfig } from "@envoyos/storage/StorageConfig"
import { Clock, Effect, Layer, Result, Schema } from "effect"
import { FetchHttpClient, HttpRouter } from "effect/http"
import { TestClock } from "effect/testing"
import { createHmac, randomUUID } from "node:crypto"

import { AccessRevocations } from "../../src/modules/identity/AccessRevocations.ts"
import { installedRoutes } from "../../src/modules/identity/Installed.ts"
import { type Seed, seedInstallation } from "./Installation.ts"
import { receiver } from "./Model.ts"
import { asRequest } from "./Request.ts"
import { serverServices } from "./ServerServices.ts"

const grants = [
  "entries.read",
  "search.index",
  "intelligence.use",
  "connections.list",
  "connections.execute",
  "notifications.send",
  "agents.run",
  "sharing.documents"
]

const manifest = {
  profile: "data",
  description: "Test application",
  surfaces: ["web", "api"],
  resources: [{ name: "entry", label: "Entry" }],
  connections: [{
    slot: "inbox",
    provider: "google",
    kind: "account",
    purpose: "Read unread messages and prepare drafts for review",
    required: true,
    multiple: false,
    scope: "user",
    operations: ["google.gmail.messages.list", "google.gmail.messages.get"],
    optionalOperations: ["google.gmail.drafts.create"]
  }],
  agents: [{ name: "assistant", description: "Draft a summary", instructions: "Summarize the task" }],
  notifications: ["review"],
  intelligence: [{ role: "summary", title: "Summarize", modes: ["text", "structured"], streaming: true, tools: false }],
  capabilities: {
    required: ["entries.read"],
    optional: [
      "services.background",
      "entries.write",
      "search.index",
      "intelligence.use",
      "connections.list",
      "connections.execute",
      "notifications.send",
      "agents.run",
      "sharing.documents"
    ]
  },
  access: { actions: ["entries.read", "entries.write"], tester: true }
} as const

/** Seeds a data app with sessions for `owner`, or a fresh one. Journal also holds `services.background`; Tasks does not. */
export const seedDataApp = (slug: "journal" | "tasks", owner?: Seed["owner"]) =>
  seedInstallation({
    slug,
    name: slug,
    grants: slug === "journal" ? [...grants, "services.background"] : grants,
    features: ["http", "postgres", "sessions"],
    manifest,
    ...(owner ? { owner } : {})
  })

/**
 * Seeds Journal and Tasks, serves the installed session routes and signs the owner in to Journal. `send` and `post`
 * speak for Journal unless a case passes another credential; `authorize` checks the signed decision as Journal would.
 */
export const journalSession = Effect.gen(function*() {
  const journal = yield* seedDataApp("journal")
  const tasks = yield* seedDataApp("tasks", journal.owner)
  const { db, actor } = journal
  const host = "api.os.localhost"
  const binding = {
    installation: journal.installation.id,
    application: journal.installation.slug,
    origin: journal.installation.origin,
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
      ReadCache.layer.pipe(Layer.provide(NodeServices.layer)),
      serverServices,
      TelegramConfig.layer,
      services
    ])
  )
  const api = HttpRouter.toWebHandler(routes, { disableLogger: true })
  yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))

  const send = (input: object, secret = journal.token, headers: Record<string, string> = {}) =>
    Effect.promise(() =>
      api.handler(
        new Request(binding.issuer + "/installed/session", {
          method: "POST",
          headers: { host, authorization: "Bearer " + secret, "content-type": "application/json", ...headers },
          body: JSON.stringify({ ...binding, protocol: 1, ...input })
        })
      )
    )
  const post = Effect.fnUntraced(function*(input: object) {
    const response = yield* send(input)
    assert.strictEqual(response.status, 200)

    return yield* Schema.decodeUnknownEffect(Reply)(yield* Effect.promise(() => response.json()))
  })

  // Each decision must verify with the key the app derives from its own credential.
  const authorize = Effect.fnUntraced(function*(token: string) {
    const reply = yield* post({ _tag: "Authorize", token })
    if (reply._tag !== "Authorize") return assert.fail("Expected a signed decision")
    const key = createHmac("sha256", journal.token).update("envoyos:proof-key:1").digest("base64url")
    const expected = createHmac("sha256", key)
      .update("envoyos:decision:1:" + reply.body)
      .digest("base64url")
    assert.strictEqual(reply.proof, expected)
    const decision = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Decision))(reply.body)
    assert.strictEqual(decision.token, sha256Base64Url(token))

    return decision
  })

  const verifier = opaqueToken()
  const begin = { _tag: "Begin", challenge: sha256Base64Url(verifier) }
  const flow = yield* post(begin)
  if (flow._tag !== "Begin") return yield* Effect.die("Expected an authorization redirect")

  // The home app signs the owner in and redirects back with a code, as a browser would.
  const code = yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const call = {
        tx,
        now: yield* TestClock.withLive(Clock.currentTimeMillis),
        actor,
        traceId: randomUUID(),
        origin: flow.home,
        apps: []
      }
      const family = yield* resolve(yield* login(actor, undefined).pipe(asRequest(call))).pipe(asRequest(call))
      if (!family) return yield* Effect.die("Expected a session family")
      const url = new URL((yield* issueCode(flow.state, family.id).pipe(asRequest(call))).location)

      return { url, code: url.searchParams.get("code") }
    })
  )
  const exchange = { _tag: "Exchange", state: flow.state, code: code.code, verifier }
  const result = yield* post(exchange)
  if (result._tag !== "Exchange") return yield* Effect.die("Expected an app token")

  const read = { _tag: "Discover", token: result.token, operation: "entries.read", resource: "entry" }
  const query = { ...read, _tag: "Data", operation: "intelligence.use", resource: "summary" }
  const prompt = { role: "summary", key: randomUUID(), input: "Private entry", privacy: "private" }
  const generate = { ...query, payload: { action: "generate", prompt } }
  const background = { ...generate, token: { backend: actor.id, release: "1.0.0" } }
  const principal = { owner: actor.id, apps: [journal.installation.id], trace: randomUUID(), fresh: true }

  return {
    db,
    actor,
    journal,
    tasks,
    binding,
    services,
    calls,
    send,
    post,
    authorize,
    begin,
    flow,
    callback: code.url,
    exchange,
    token: result.token,
    read,
    query,
    prompt,
    generate,
    background,
    principal
  }
})
