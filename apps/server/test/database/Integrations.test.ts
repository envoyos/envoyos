import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { Wakeups } from "@envoyos/database/Wakeups"
import { outbox } from "@envoyos/events/Schema"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { credential } from "@envoyos/integrations/Access"
import * as Bindings from "@envoyos/integrations/Bindings"
import * as Catalogue from "@envoyos/integrations/Catalogue"
import { disconnect as disconnectConnection } from "@envoyos/integrations/connections/Disconnect"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { list as listConnections } from "@envoyos/integrations/connections/Metadata"
import { connectOAuth } from "@envoyos/integrations/connections/OAuth"
import { finishImport, importOpenApi } from "@envoyos/integrations/connections/OpenApi"
import { connectToken } from "@envoyos/integrations/connections/Token"
import * as Approvals from "@envoyos/integrations/executions/Approvals"
import * as Invoke from "@envoyos/integrations/executions/Invoke"
import * as Sweep from "@envoyos/integrations/executions/Sweep"
import { probe } from "@envoyos/integrations/Health"
import { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import * as ApiAuthorization from "@envoyos/integrations/providers/ApiAuthorization"
import * as ApiClients from "@envoyos/integrations/providers/ApiClients"
import * as OAuth from "@envoyos/integrations/providers/OAuth"
import { review } from "@envoyos/integrations/Review"
import { bindings, connections, executions, syncs } from "@envoyos/integrations/Schema"
import * as Sync from "@envoyos/integrations/Sync"
import * as Inbox from "@envoyos/notifications/Inbox"
import { save } from "@envoyos/notifications/Preferences"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { type BindingId, OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { toolFlows } from "@envoyos/workflows/Schema"
import * as Flows from "@envoyos/workflows/ToolFlows"
import { tick as advanceFlows } from "@envoyos/workflows/ToolRunner"
import { and, eq, inArray } from "drizzle-orm"
import { Clock, ConfigProvider, Deferred, Effect, Fiber, Layer, Queue, Redacted } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { credentialFields } from "../../src/modules/identity/CredentialInventory.ts"
import { providerReceiver } from "../fixtures/IntegrationProviders.ts"
import { outsideTransaction } from "../fixtures/Isolation.ts"
import { freshOwner } from "../fixtures/Owner.ts"
import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

const callback = "https://api.os.localhost/integrations/google/callback"

const list = "google.calendar.events.list"

const create = "google.calendar.events.create"

const get = "google.calendar.events.get"

const summary = "posthog.analytics.summary"

type Slot = { id: BindingId; revision: number }

type Receiver = Effect.Success<ReturnType<typeof providerReceiver>>

const invocation = (slot: Slot, operation = list) => ({
  binding: slot.id,
  revision: slot.revision,
  key: randomUUID(),
  operation,
  input: {}
})

// Runs `test` against a fresh provider receiver. Sync, flow and probe passes take the due work of every owner in
// small batches, so earlier cases' syncs pause, their flows stop and their accounts count as just checked.
const withProviders = Effect.fnUntraced(function*<A, E, R>(test: (receiver: Receiver) => Effect.Effect<A, E, R>) {
  const { runtime } = yield* Postgres
  const receiver = yield* providerReceiver(callback)

  return yield* Effect.gen(function*() {
    const db = yield* Database

    yield* db.update(syncs).set({ state: "paused" })
    yield* db.update(toolFlows).set({ enabled: false })
    yield* db.update(connections).set({ checked: Number.MAX_SAFE_INTEGER })

    return yield* test(receiver)
  }).pipe(Effect.provide([runtime, receiver.services]))
})

// Starts a Google consent for the calendar operations and checks that it asks for offline access with PKCE.
const authorizeCalendar = Effect.fnUntraced(function*(receiver: Receiver, code: string, reconnect?: string) {
  const request = yield* OAuth.start(receiver.owner, callback, {
    label: "Calendar",
    operations: [list, create, "google.gmail.messages.send"],
    ...reconnect ? { reconnect } : {}
  })
  const consent = new URL(request.url)

  assert.strictEqual(consent.origin, receiver.origin)
  assert.strictEqual(consent.searchParams.get("access_type"), "offline")
  assert.strictEqual(consent.searchParams.get("code_challenge_method"), "S256")

  receiver.challenges.set(code, consent.searchParams.get("code_challenge") ?? "")

  return consent.searchParams.get("state") ?? ""
})

// Connects two Google accounts that share the label "Calendar" and binds `work` to alpha and beta and `personal` to
// alpha.
const calendars = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner } = receiver
  const work = yield* connectOAuth(owner, callback, yield* authorizeCalendar(receiver, "work"), "work")
  const personal = yield* connectOAuth(owner, callback, yield* authorizeCalendar(receiver, "personal"), "personal")

  yield* discoverTargets(owner, work.id, "calendar")
  yield* discoverTargets(owner, personal.id, "calendar")

  const bind = (app: string, connection: string, slot: string) =>
    Bindings.assign(owner, {
      app,
      connection,
      slot,
      environment: "development",
      target: "primary",
      kind: "calendar",
      operations: [list, create]
    })

  const first = yield* bind("alpha", work.id, "work")
  const second = yield* bind("alpha", personal.id, "personal")
  const shared = yield* bind("beta", work.id, "work")

  return { work, personal, first, second, shared }
})

// Asks to create an event through alpha's work binding, which waits for the owner's approval.
const pendingWrite = Effect.fnUntraced(function*(receiver: Receiver) {
  const accounts = yield* calendars(receiver)
  const input = { summary: "Planning", start: "2027-01-02T08:00:00Z", end: "2027-01-02T09:00:00Z" }
  const request = { ...invocation(accounts.first, create), input }
  const pending = yield* Invoke.invoke(receiver.owner, "alpha", request)

  return { ...accounts, input, request, pending }
})

// Approves the pending event creation without resuming it.
const approvedWrite = Effect.fnUntraced(function*(receiver: Receiver) {
  const write = yield* pendingWrite(receiver)
  const { id, digest } = write.pending.receipt

  yield* Approvals.decide(receiver.owner, id, { action: "approve", digest })

  return write
})

// Lists events as the owner through alpha's work binding, so a flow may replay the receipt.
const ownerCall = Effect.fnUntraced(function*(receiver: Receiver) {
  const accounts = yield* calendars(receiver)
  const call = yield* Invoke.invoke(receiver.owner, "alpha", invocation(accounts.first), "owner")

  return { ...accounts, source: call.receipt.id }
})

// Saves a background flow that replays the owner's call twice whenever alpha publishes `sync.updated`.
const eventFlow = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner } = receiver
  const context = yield* ownerCall(receiver)

  // An event flow starts a run for each matching app event of any owner, so earlier cases' syncs leave none behind.
  yield* (yield* Database).delete(outbox).where(eq(outbox.name, "sync.updated"))

  const flow = yield* Flows.save(owner, {
    name: "Calendar",
    id: randomUUID(),
    receipts: [context.source, context.source],
    background: true,
    onFailure: "pause",
    trigger: { kind: "event", app: "alpha", event: "sync.updated" }
  })
  const current = Flows.list(owner).pipe(Effect.map((rows) => rows.find((row) => row.id === flow.id)!))

  return { ...context, flow, current, advance: advanceFlows(owner.apps) }
})

// Subscribes alpha's work binding to a sync that pages every minute.
const calendarSync = Effect.fnUntraced(function*(receiver: Receiver) {
  const accounts = yield* calendars(receiver)
  const sync = yield* Sync.create(receiver.owner, "alpha", { ...invocation(accounts.first), interval: 60000 })

  return { ...accounts, sync, snapshot: Sync.snapshot(receiver.owner, "alpha", sync.id) }
})

// Binds alpha to send Gmail from the work account only to the owner's address.
const guardedEmail = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner } = receiver
  const accounts = yield* calendars(receiver)

  yield* discoverTargets(owner, accounts.work.id, "account")

  const email = yield* Bindings.assign(owner, {
    app: "alpha",
    environment: "development",
    slot: "updates",
    connection: accounts.work.id,
    target: "me",
    kind: "account",
    operations: ["google.gmail.messages.send"],
    policy: { destinations: ["owner@example.test"] }
  })
  const message = {
    ...invocation(email, "google.gmail.messages.send"),
    input: { to: "owner@example.test", subject: "Planning", text: "Sensitive message" }
  }

  return { ...accounts, message }
})

// Connects one Google account that may list and get events and binds it to alpha.
const calendarAccount = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner, challenges } = receiver
  const connect = Effect.fnUntraced(function*(reconnect?: string) {
    const request = yield* OAuth.start(owner, callback, {
      label: "Calendar",
      operations: [list, get],
      ...reconnect ? { reconnect } : {}
    })
    const consent = new URL(request.url)

    challenges.set("work", consent.searchParams.get("code_challenge") ?? "")

    return yield* connectOAuth(owner, callback, consent.searchParams.get("state") ?? "", "work")
  })
  const account = yield* connect()
  const connected = yield* Clock.currentTimeMillis

  yield* discoverTargets(owner, account.id, "calendar")

  const slot = yield* Bindings.assign(owner, {
    app: "alpha",
    connection: account.id,
    slot: "work",
    environment: "development",
    target: "primary",
    kind: "calendar",
    operations: [list, get]
  })
  const current = listConnections(owner.owner, account.id).pipe(Effect.map((rows) => rows[0]))
  const missingSync = Sync.create(owner, "alpha", {
    ...invocation(slot, get),
    input: { id: "deleted" },
    interval: 60000
  })

  return { connect, account, connected, slot, current, missingSync }
})

// Lets the token endpoint answer 429 from just before the token expires until a call finds it expired.
const rateLimitedToken = Effect.fnUntraced(function*(receiver: Receiver) {
  const context = yield* calendarAccount(receiver)

  receiver.failures.tokenStatus = 429

  yield* TestClock.setTime(context.connected + 3550000)
  const cached = yield* Invoke.invoke(receiver.owner, "alpha", invocation(context.slot))
  yield* TestClock.adjust("60 seconds")
  const limited = yield* Invoke.invoke(receiver.owner, "alpha", invocation(context.slot))

  return { ...context, cached, limited }
})

// Lets the provider reject the refresh grant once the rate-limit cooldown passes.
const revokedGrant = Effect.fnUntraced(function*(receiver: Receiver) {
  const context = yield* rateLimitedToken(receiver)

  receiver.failures.tokenStatus = 400
  receiver.failures.tokenError = "invalid_grant"

  yield* TestClock.adjust("121 seconds")
  const revoked = yield* Invoke.invoke(receiver.owner, "alpha", invocation(context.slot))

  return { ...context, revoked }
})

// Restores the token endpoint and reconnects the same account.
const reconnectedGrant = Effect.fnUntraced(function*(receiver: Receiver) {
  const context = yield* revokedGrant(receiver)

  receiver.failures.tokenStatus = 200
  receiver.failures.tokenError = undefined

  const reconnected = yield* context.connect(context.account.id)

  return { ...context, reconnected }
})

const library = (key: string) => ({
  namespace: "library",
  label: "Library",
  key: Redacted.make(key),
  server: "https://library.example.com/v1",
  selected: ["book", "edit"],
  document: {
    openapi: "3.1.0",
    security: [{ library: [] }],
    components: {
      securitySchemes: { library: { type: "apiKey", in: "header", name: "X-Library-Key" } },
      schemas: { update: { type: "object", required: ["title"], properties: { title: { type: "string" } } } }
    },
    paths: {
      "/books/{id}": {
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        get: { operationId: "book", parameters: [{ name: "q", in: "query", schema: { type: "string" } }] },
        patch: {
          operationId: "edit",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/update" } } }
          }
        }
      }
    }
  }
})

const libraryOperations = ["openapi.library.book", "openapi.library.edit"]

// Imports the library API with an API key.
const importedLibrary = Effect.fnUntraced(function*(receiver: Receiver) {
  const input = library(receiver.key)
  const account = yield* importOpenApi(receiver.owner, input)

  return { input, account }
})

// Binds alpha to both library operations on the reviewed server.
const boundLibrary = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner } = receiver
  const context = yield* importedLibrary(receiver)

  yield* discoverTargets(owner, context.account.id, "server")

  const grant = {
    app: "alpha",
    kind: "server",
    connection: context.account.id,
    slot: "books",
    environment: "development" as const,
    target: "https://library.example.com",
    operations: libraryOperations
  }
  const binding = yield* Bindings.assign(owner, grant)
  const read = (id: string, q: string) =>
    Invoke.invoke(owner, "alpha", { ...invocation(binding, libraryOperations[0]), input: { id, q } })
  const write = invocation(binding, libraryOperations[1])

  return { ...context, grant, binding, read, write }
})

const booksOrigin = "https://books.example.com"

const booksSource = {
  namespace: "books",
  label: "Books",
  server: booksOrigin,
  selected: ["list"],
  document: {
    openapi: "3.1.0",
    security: [{ reader: ["books"] }],
    components: {
      securitySchemes: {
        reader: {
          type: "oauth2",
          flows: {
            authorizationCode: {
              authorizationUrl: booksOrigin + "/authorize",
              tokenUrl: booksOrigin + "/token",
              scopes: { books: "List books" }
            }
          }
        }
      }
    },
    paths: { "/books": { get: { operationId: "list" } } }
  }
}

const booksDiscovery = { origin: booksOrigin, issuer: "", authorization: "", token: "", revocation: "" }

const booksManual = {
  ...booksDiscovery,
  authorization: booksOrigin + "/authorize",
  token: booksOrigin + "/token",
  revocation: booksOrigin + "/revoke"
}

// Registers an OAuth client for the books issuer. `connect` finishes an import and checks that the callback is bound
// to its redirect, uses PKCE and names the resource only on the registered callback.
const booksIssuer = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner, challenges } = receiver
  const api = new URL(callback).origin
  const setup = yield* ApiClients.setup(owner, api, booksDiscovery)
  const args = {
    source: booksSource,
    discovery: booksDiscovery,
    callback: setup.callback,
    mode: "register" as const,
    method: "none" as const,
    scopes: ["books", "offline_access"]
  }

  const connect = Effect.fnUntraced(function*(input: Parameters<typeof ApiAuthorization.start>[2]) {
    const url = new URL((yield* ApiAuthorization.start(owner, api, input)).url)
    const state = url.searchParams.get("state")!
    const code = randomUUID()
    challenges.set(code, url.searchParams.get("code_challenge")!)
    assert.equal(url.searchParams.get("code_challenge_method"), "S256")
    const redirect = url.searchParams.get("redirect_uri")!
    assert.equal(url.searchParams.get("resource"), redirect === setup.callback ? booksOrigin : null)
    const finish = (target: string) => finishImport(owner, target, state, code, booksOrigin)

    yield* finish(redirect + "/other").pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
    const account = yield* finish(redirect)
    yield* finish(redirect).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))

    return account
  })

  return { api, setup, args, connect }
})

// Imports the books API through the registered client and binds alpha to list books.
const booksAccount = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner } = receiver
  const context = yield* booksIssuer(receiver)
  const account = yield* context.connect(context.args)

  yield* discoverTargets(owner, account.id, "server")

  const operation = "openapi.books.list"
  const grant = yield* Bindings.assign(owner, {
    app: "alpha",
    kind: "server",
    connection: account.id,
    slot: "reading",
    environment: "development",
    target: booksOrigin,
    operations: [operation]
  })
  const call = () => Invoke.invoke(owner, "alpha", { ...invocation(grant, operation), input: {} })

  return { ...context, account, call }
})

// Lets the books refresh drop the API scope once the token expires.
const booksReauthorize = Effect.fnUntraced(function*(receiver: Receiver) {
  const context = yield* booksAccount(receiver)

  yield* TestClock.adjust("1 hour")
  receiver.failures.reducedScope = true
  const refused = yield* credential(receiver.owner, context.account.id).pipe(Effect.flip)
  receiver.failures.reducedScope = false

  return { ...context, refused }
})

// Connects a PostHog key and binds alpha to the projects 11 and 22.
const posthogProjects = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner, key, origin } = receiver
  const account = yield* connectToken(owner, { origin, key: Redacted.make(key), label: "Metrics" })

  yield* discoverTargets(owner, account.id, "project")

  const bind = (target: string) =>
    Bindings.assign(owner, {
      app: "alpha",
      connection: account.id,
      slot: "report-" + target,
      environment: "development",
      target,
      kind: "project",
      operations: [summary]
    })

  const first = yield* bind("11")
  const second = yield* bind("22")
  const report = (slot: Slot) => Invoke.invoke(owner, "alpha", invocation(slot, summary))
  const reconnect = connectToken(owner, { origin, label: "Metrics", key: Redacted.make(key), reconnect: account.id })

  return { account, bind, first, second, report, reconnect }
})

// Holds `request`'s provider call until the test answers it with `reply`.
const held = Effect.fnUntraced(function*<A, E, R>(request: Effect.Effect<A, E, R>) {
  const sent = yield* Deferred.make<(response: Response) => void>()
  const delayedFetch: typeof fetch = () =>
    new Promise<Response>((resolve) => {
      Deferred.doneUnsafe(sent, Effect.succeed(resolve))
    })
  const delayed = yield* Effect.forkChild(request.pipe(Effect.provideService(FetchHttpClient.Fetch, delayedFetch)))

  return { delayed, reply: yield* Deferred.await(sent) }
})

// Rate-limits both projects, then revokes the key while a call through project 11 is still in flight, and probes.
const revokedPosthog = Effect.fnUntraced(function*(receiver: Receiver) {
  const context = yield* posthogProjects(receiver)
  const { first, second, report } = context

  yield* report(first)
  yield* report(second)

  receiver.failures.reportStatus = 429

  yield* report(first)
  yield* report(second).pipe(Effect.ignore)

  receiver.failures.reportStatus = 401

  yield* TestClock.adjust("61 seconds")

  const inFlight = yield* held(report(first))
  const unauthorized = [yield* report(second), yield* report(second)]
  const beforeProbe = (yield* listConnections(receiver.owner.owner, context.account.id))[0]

  yield* probe(receiver.owner.apps)

  return { ...context, inFlight, unauthorized, beforeProbe }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Connected accounts", (it) => {
  it.effect("lists GitHub as configured and Vercel as missing its client ID", () =>
    withProviders(() =>
      Effect.gen(function*() {
        const clients = yield* OAuth.inventory("https://api.os.localhost")

        assert.isEmpty(clients.find((item) => item.provider === "github")?.missing)
        assert.include(clients.find((item) => item.provider === "vercel")?.missing ?? [], "VERCEL_CLIENT_ID")
      })
    ))

  it.effect("connects a GitHub App and discovers its repositories", () =>
    withProviders(({ owner, challenges }) =>
      Effect.gen(function*() {
        const consent = new URL(
          (yield* OAuth.start(owner, callback, { label: "GitHub App", provider: "github", operations: [] })).url
        )
        challenges.set("github", consent.searchParams.get("code_challenge") ?? "")
        const github = yield* connectOAuth(owner, callback, consent.searchParams.get("state") ?? "", "github", "github")

        const repositories = yield* discoverTargets(owner, github.id, "repository")

        assert.strictEqual(repositories.targets[0]?.id, "123")
        yield* disconnectConnection(owner, github.id)
      })
    ))

  it.effect("refuses an OAuth callback after its consent expires", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const expired = yield* authorizeCalendar(receiver, "expired")

        yield* TestClock.adjust("5 minutes")

        yield* connectOAuth(receiver.owner, callback, expired, "expired").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
      })
    ))

  it.effect("accepts an OAuth state only at its own redirect and only once", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const state = yield* authorizeCalendar(receiver, "work")
        const connect = (redirect: string) => connectOAuth(receiver.owner, redirect, state, "work")

        yield* connect(callback.replace("google", "github")).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        yield* connect(callback)
        yield* connect(callback).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
      })
    ))

  it.effect("refuses a reconnect that signs in as a different account", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const work = yield* connectOAuth(receiver.owner, callback, yield* authorizeCalendar(receiver, "work"), "work")

        const replace = yield* authorizeCalendar(receiver, "personal", work.id)

        yield* connectOAuth(receiver.owner, callback, replace, "personal").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "IdentityChanged" })
        )
      })
    ))

  it.effect("keeps two accounts with the same label as separate connections", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { work, personal } = yield* calendars(receiver)

        assert.strictEqual(work.label, personal.label)
        assert.notStrictEqual(work.id, personal.id)
      })
    ))

  it.effect("refreshes a shared token once for concurrent calls from two apps", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, refreshes } = receiver
        const { first, shared } = yield* calendars(receiver)

        yield* TestClock.adjust("1 hour")
        const results = yield* TestClock.withLive(Effect.all([
          Invoke.invoke(owner, "alpha", invocation(first)),
          Invoke.invoke(owner, "beta", invocation(shared))
        ], { concurrency: 2 }))

        assert.deepStrictEqual(refreshes, ["work"])
        assert.deepStrictEqual(results.map((result) => result.data), [
          { items: [{ id: "work" }] },
          { items: [{ id: "work" }] }
        ])
      })
    ))

  it.effect("denies calls through a revoked binding", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { shared } = yield* calendars(receiver)

        yield* Bindings.revoke(receiver.owner, shared.id, shared.revision)

        yield* Invoke.invoke(receiver.owner, "beta", invocation(shared)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
      })
    ))

  it.effect("denies an app a binding that belongs to another app", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { first } = yield* calendars(receiver)

        yield* Invoke.invoke(receiver.owner, "beta", invocation(first)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
      })
    ))

  it.effect("holds a write for approval without calling the provider", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { request, pending } = yield* pendingWrite(receiver)

        assert.strictEqual(pending.receipt.state, "pending")
        assert.deepStrictEqual(receiver.writes, [])
        assert.deepStrictEqual((yield* review(receiver.owner, pending.receipt.id)).request, request)
      })
    ))

  it.effect("accepts one approval and then closes the review", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { pending } = yield* pendingWrite(receiver)
        const { id, digest } = pending.receipt
        const approve = Approvals.decide(owner, id, { action: "approve", digest })

        yield* approve

        yield* approve.pipe(expectFailure({ _tag: "IntegrationError", reason: "Conflict" }))
        yield* review(owner, id).pipe(expectFailure({ _tag: "IntegrationError", reason: "Missing" }))
      })
    ))

  it.effect("refuses a different input under an approved write's key", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { request, input } = yield* approvedWrite(receiver)
        const changed = { ...request, input: { ...input, summary: "Different" } }

        yield* Invoke.invoke(receiver.owner, "alpha", changed).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
        )
      })
    ))

  it.effect("resumes an approved write only for its app and source, and replays its receipt", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, writes } = receiver
        const { first, request, pending } = yield* approvedWrite(receiver)
        const { id } = pending.receipt

        yield* Approvals.resume(owner, "beta", first.id, id, "app").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Missing" })
        )
        yield* Approvals.resume(owner, "alpha", first.id, id, "mcp").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Missing" })
        )
        const completed = yield* Approvals.resume(owner, "alpha", first.id, id, "app")
        const replay = yield* Invoke.invoke(owner, "alpha", request)

        assert.strictEqual(completed.receipt.id, id)
        assert.strictEqual(replay.receipt.state, "completed")
        assert.deepStrictEqual(writes, ["work"])
      })
    ))

  it.effect("shows an owner call's request only to a freshly signed-in owner", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { first, source } = yield* ownerCall(receiver)

        assert.strictEqual((yield* Flows.inspect(owner, source)).request.binding, first.id)
        yield* Flows.inspect({ ...owner, fresh: false }, source).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Reauthorize" })
        )
      })
    ))

  it.effect("does not inspect an app's call as a flow source", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { pending } = yield* pendingWrite(receiver)

        yield* Flows.inspect(receiver.owner, pending.receipt.id).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Missing" })
        )
      })
    ))

  it.effect("creates one sync for concurrent subscriptions", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { first } = yield* calendars(receiver)
        const subscribe = Sync.create(receiver.owner, "alpha", { ...invocation(first), interval: 60000 })

        const [sync, replacement] = yield* Effect.all([subscribe, subscribe], { concurrency: 2 })

        assert.strictEqual(sync.id, replacement.id)
        assert.deepStrictEqual([sync.generation, replacement.generation].sort(), [1, 2])
      })
    ))

  it.effect("publishes a sync snapshot once every page has arrived", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { snapshot } = yield* calendarSync(receiver)

        yield* Sync.tick(owner.apps)
        assert.deepStrictEqual(yield* snapshot, [])

        yield* Sync.tick(owner.apps)
        assert.deepStrictEqual(yield* snapshot, [{ items: [{ id: "work" }] }, { items: [{ id: "work-2" }] }])
      })
    ))

  // A pause that commits while the next page is sealed wins, so that page is discarded.
  it.effect("discards the page a sync was sealing when a pause commits", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { sync, snapshot } = yield* calendarSync(receiver)
        yield* Sync.tick(owner.apps)
        yield* Sync.tick(owner.apps)

        const client = yield* PgClient.PgClient
        const credentials = yield* Credentials
        const scope = yield* Effect.context<Database>()
        const pause = Sync.change(owner, sync.id, "pause").pipe(Effect.provide(scope), Effect.orDie)
        let seals = 0
        const pausing = Credentials.of({
          ...credentials,
          seal: (record, value) =>
            outsideTransaction(client, "seal").pipe(
              Effect.andThen(seals++ === 0 ? pause : Effect.void),
              Effect.andThen(credentials.seal(record, value))
            )
        })
        yield* Sync.change(owner, sync.id, "refresh")
        yield* Sync.tick(owner.apps).pipe(Effect.provideService(Credentials, pausing))

        assert.strictEqual(seals, 1)
        assert.include((yield* Sync.list(owner.owner)).find((item) => item.id === sync.id), {
          state: "paused",
          pages: 2
        })
        assert.deepStrictEqual(yield* snapshot, [{ items: [{ id: "work" }] }, { items: [{ id: "work-2" }] }])
      })
    ))

  it.effect("starts one event-triggered flow run when two passes race", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { first, current, advance } = yield* eventFlow(receiver)
        yield* TestClock.adjust("1 second")
        const sync = yield* Sync.create(owner, "alpha", { ...invocation(first), interval: 60000 })
        yield* Sync.tick(owner.apps)
        yield* Sync.tick(owner.apps)
        yield* Sync.change(owner, sync.id, "pause")

        yield* Effect.all([advance, advance], { concurrency: 2 })
        yield* advance
        yield* advance

        const { runs } = yield* current
        assert.lengthOf(runs, 1)
        assert.strictEqual(runs[0].status, "completed")
        assert.lengthOf(runs[0].receipts, 2)
      })
    ))

  it.effect("starts one manual flow run per request key, even once the flow pauses", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { flow, current, advance } = yield* eventFlow(receiver)
        const manual = Flows.control(owner, { action: "run", key: randomUUID(), id: flow.id })

        yield* manual
        yield* manual
        yield* Flows.control(owner, { action: "pause", id: flow.id, key: randomUUID() })
        yield* advance

        assert.lengthOf((yield* current).runs, 1)
      })
    ))

  it.effect("runs an interval flow only once its interval has passed", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { source } = yield* ownerCall(receiver)
        const advance = advanceFlows(owner.apps)
        const schedule = yield* Flows.save(owner, {
          name: "Scheduled calendar",
          id: randomUUID(),
          receipts: [source],
          background: true,
          onFailure: "pause",
          trigger: { kind: "interval", everyMs: 60000 }
        })
        const scheduled = Flows.list(owner).pipe(Effect.map((rows) => rows.find((row) => row.id === schedule.id)!))

        yield* advance
        assert.isEmpty((yield* scheduled).runs)

        yield* TestClock.adjust("3 minutes")
        yield* advance
        yield* advance

        const after = yield* scheduled
        assert.lengthOf(after.runs, 1)
        assert.strictEqual(after.runs[0].status, "completed")
        assert.strictEqual(after.nextAt, (yield* Clock.currentTimeMillis) + 60000)
      })
    ))

  it.effect("previews an email for approval without its body", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { message } = yield* guardedEmail(receiver)

        const inspection = yield* Invoke.preview(receiver.owner, "alpha", message)

        assert.isTrue(inspection.approval)
        assert.notInclude(JSON.stringify(inspection), message.input.text)
      })
    ))

  it.effect("denies an email to a recipient outside the binding's destinations", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { message } = yield* guardedEmail(receiver)
        const redirected = { ...message, input: { ...message.input, to: "other@example.test" } }

        yield* Invoke.invoke(receiver.owner, "alpha", redirected).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
      })
    ))

  it.effect("holds an email to an allowed recipient for approval", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { message } = yield* guardedEmail(receiver)

        assert.strictEqual((yield* Invoke.invoke(receiver.owner, "alpha", message)).receipt.state, "pending")
      })
    ))

  it.effect("confirms the provider revoked the token when an account disconnects", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { work } = yield* calendars(receiver)

        const disconnected = yield* disconnectConnection(receiver.owner, work.id)

        assert.strictEqual(disconnected.revocation, "confirmed")
      })
    ))

  it.effect("denies approving a write after its account disconnects", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { work, pending } = yield* pendingWrite(receiver)

        yield* disconnectConnection(owner, work.id)

        yield* Approvals.decide(owner, pending.receipt.id, { action: "approve", digest: pending.receipt.digest }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        assert.deepStrictEqual(receiver.writes, [])
      })
    ))

  it.effect("pauses a flow whose run fails because its account disconnected", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { work, flow, current, advance } = yield* eventFlow(receiver)
        yield* Flows.control(owner, { action: "run", key: randomUUID(), id: flow.id })
        yield* Flows.control(owner, { action: "pause", id: flow.id, key: randomUUID() })
        yield* disconnectConnection(owner, work.id)

        yield* Flows.control(owner, { action: "enable", id: flow.id, key: randomUUID() })
        yield* advance

        assert.isFalse((yield* current).enabled)
        assert.isTrue((yield* current).runs.some((run) => run.status === "failed" && run.reason === "Denied"))
      })
    ))

  it.effect("denies a sync snapshot after its account disconnects", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { work, snapshot } = yield* calendarSync(receiver)
        yield* Sync.tick(receiver.owner.apps)
        yield* Sync.tick(receiver.owner.apps)

        yield* disconnectConnection(receiver.owner, work.id)

        yield* snapshot.pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
      })
    ))

  it.effect("denies calls through a disconnected account and keeps its namesake working", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { work, first, second } = yield* calendars(receiver)

        yield* disconnectConnection(owner, work.id)

        yield* Invoke.invoke(owner, "alpha", invocation(first)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        assert.deepStrictEqual((yield* Invoke.invoke(owner, "alpha", invocation(second))).data, {
          items: [{ id: "personal" }]
        })
      })
    ))

  it.effect("asks to reauthorize once a refresh returns less scope, then denies calls", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { second } = yield* calendars(receiver)

        receiver.failures.reducedScope = true
        yield* TestClock.adjust("1 hour")

        const reduced = yield* Invoke.invoke(owner, "alpha", invocation(second))

        assert.strictEqual(reduced.receipt.reason, "Reauthorize")
        yield* Invoke.invoke(owner, "alpha", invocation(second)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
      })
    ))

  it.effect("keeps a connection healthy when the provider reports missing records", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { slot, current } = yield* calendarAccount(receiver)

        for (let attempt = 0; attempt < 3; attempt++) {
          const missing = yield* Invoke.invoke(receiver.owner, "alpha", {
            ...invocation(slot, get),
            input: { id: "deleted" }
          })

          assert.strictEqual(missing.receipt.reason, "Missing")
        }

        assert.include(yield* current, { state: "active", health: "healthy", cooldown: null, revision: 1 })
      })
    ))

  it.effect("backs off a failing sync exponentially from its interval", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { missingSync } = yield* calendarAccount(receiver)
        const sync = yield* missingSync
        const retry = Effect.fnUntraced(function*() {
          yield* Sync.tick(owner.apps)

          const row = (yield* Sync.list(owner.owner)).find((item) => item.id === sync.id)!

          return { wait: row.due - (yield* Clock.currentTimeMillis), row }
        })

        const first = yield* retry()
        yield* TestClock.setTime(first.row.due)
        const second = yield* retry()

        assert.deepStrictEqual([first.wait, second.wait], [60000, 120000])
        assert.include(second.row, { state: "ready", reason: "Retry", failures: 2 })
      })
    ))

  it.effect("requires a fresh sign-in to pause a sync", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { missingSync } = yield* calendarAccount(receiver)
        const sync = yield* missingSync

        yield* Sync.change({ ...receiver.owner, fresh: false }, sync.id, "pause").pipe(
          expectFailure({ _tag: "FreshSignInRequired" })
        )
      })
    ))

  // A refresh out of a pause wakes the sync task at once. The task's own pass plans its next due time instead.
  it.effect("wakes the sync task when a sync refreshes but not when it pauses or runs", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { missingSync } = yield* calendarAccount(receiver)
        const sync = yield* missingSync

        assert.notInclude(yield* wakes(Sync.change(owner, sync.id, "pause")), "sync")
        assert.include(yield* wakes(Sync.change(owner, sync.id, "refresh")), "sync")
        assert.notInclude(yield* wakes(Sync.tick(owner.apps)), "sync")
      })
    ))

  it.effect("keeps using an unexpired token while the token endpoint rate-limits", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { cached } = yield* rateLimitedToken(receiver)

        assert.deepStrictEqual(cached.data, { items: [{ id: "work" }] })
      })
    ))

  it.effect("degrades a rate-limited connection once its token expires and waits out the cooldown", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { limited, current } = yield* rateLimitedToken(receiver)

        assert.strictEqual(limited.receipt.reason, "Limited")
        assert.include(yield* current, {
          state: "active",
          health: "degraded",
          cooldown: (yield* Clock.currentTimeMillis) + 120000,
          revision: 1
        })
      })
    ))

  it.effect("asks to reauthorize when the provider rejects the refresh grant", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { revoked, current } = yield* revokedGrant(receiver)

        assert.strictEqual(revoked.receipt.reason, "Reauthorize")
        assert.include(yield* current, { state: "reauthorize", health: "consent", revision: 2 })
      })
    ))

  it.effect("restores a connection that needed consent by reconnecting the same account", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, reconnected, slot } = yield* reconnectedGrant(receiver)

        assert.strictEqual(reconnected.id, account.id)
        assert.deepStrictEqual((yield* Invoke.invoke(receiver.owner, "alpha", invocation(slot))).data, {
          items: [{ id: "work" }]
        })
      })
    ))

  it.effect("deactivates a binding when a reconnect grants less scope", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, connect, slot } = yield* reconnectedGrant(receiver)

        receiver.failures.reducedScope = true
        yield* connect(account.id)

        yield* Invoke.invoke(receiver.owner, "alpha", invocation(slot)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        const [stored] = yield* (yield* Database).select().from(bindings).where(eq(bindings.id, slot.id))
        assert.include(stored, { active: false, connectionRevision: 3 })
      })
    ))

  it.effect("uses the valid token during another refresh and wakes waiters when the refresh ends", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services, challenges, refreshes } = yield* providerReceiver(callback)

      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = yield* PgClient.PgClient
        const request = yield* OAuth.start(owner, callback, { label: "Calendar", operations: [list] })
        const consent = new URL(request.url)

        challenges.set("work", consent.searchParams.get("code_challenge") ?? "")

        const account = yield* connectOAuth(
          owner,
          callback,
          consent.searchParams.get("state") ?? "",
          "work"
        )
        const lease = (patch: { refreshUntil: number | null; expires: number }) =>
          db.update(connections).set(patch).where(eq(connections.id, account.id))
        const issued = refreshes.length
        const listening = yield* Deferred.make<void>()
        let waits = 0

        // Waits only for a real NOTIFY. Under the test clock a sleep never ends, so a polling waiter would hang.
        const wakeups = Layer.succeed(Wakeups, {
          subscribe: () => Effect.die("unused"),
          connected: Effect.die("unused"),
          listening: Effect.succeed(true),
          await: Effect.fnUntraced(
            function*(key) {
              waits++

              const messages = yield* client.listen("envoyos_work")

              yield* Deferred.succeed(listening, undefined)

              while ((yield* Queue.take(messages)).payload !== key) continue

              return true
            },
            Effect.scoped,
            Effect.orDie
          )
        })
        const now = yield* Clock.currentTimeMillis

        yield* lease({ refreshUntil: now + 15000, expires: now + 30000 })

        const valid = yield* credential(owner, account.id).pipe(Effect.provide(wakeups))

        assert.strictEqual(waits, 0)
        assert.strictEqual(refreshes.length, issued)

        yield* lease({ refreshUntil: now + 15000, expires: now - 1 })

        const waiter = yield* credential(owner, account.id).pipe(
          Effect.provide(wakeups),
          Effect.forkChild
        )

        yield* Deferred.await(listening)
        yield* lease({ refreshUntil: null, expires: now + 3600000 })

        const woken = yield* Fiber.join(waiter)

        assert.strictEqual(waits, 1)
        assert.strictEqual(Redacted.value(woken.token), Redacted.value(valid.token))
        assert.strictEqual(refreshes.length, issued)
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("rotates an Anthropic key by reconnecting and lets a long Claude reply run", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services } = yield* providerReceiver(callback)

      yield* Effect.gen(function*() {
        const first = yield* connectToken(owner, {
          provider: "anthropic",
          label: "Claude",
          key: Redacted.make("sk-ant-first")
        })
        const rotated = yield* connectToken(owner, {
          provider: "anthropic",
          label: "Claude",
          key: Redacted.make("sk-ant-second"),
          reconnect: first.id
        })

        assert.strictEqual(rotated.id, first.id)
        assert.include(rotated, { state: "active", revision: 2 })
        assert.notStrictEqual(rotated.subject, first.subject)

        yield* discoverTargets(owner, first.id, "model")

        const slot = yield* Bindings.assign(owner, {
          app: "alpha",
          connection: first.id,
          slot: "claude",
          environment: "development",
          target: "model-id",
          kind: "model",
          operations: ["anthropic.messages.create"]
        })
        const db = yield* Database
        const now = yield* Clock.currentTimeMillis
        const [running] = yield* db.insert(executions).values({
          owner: owner.owner,
          app: "alpha",
          binding: slot.id,
          revision: slot.revision,
          connection: first.id,
          target: "model-id",
          operation: "anthropic.messages.create",
          key: randomUUID(),
          digest: randomUUID(),
          state: "running",
          source: "app",
          started: now,
          updated: now,
          trace: randomUUID(),
          attempts: 1
        }).returning()
        const state = db.select({ state: executions.state }).from(executions).where(eq(executions.id, running.id))

        yield* TestClock.adjust("5 minutes")
        yield* Sweep.sweep

        assert.deepStrictEqual(yield* state, [{ state: "running" }])

        yield* TestClock.adjust("6 minutes")
        yield* Sweep.sweep

        assert.deepStrictEqual(yield* state, [{ state: "unknown" }])
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("requires a fresh sign-in to import an API", () =>
    withProviders(({ owner, key }) =>
      importOpenApi({ ...owner, fresh: false }, library(key)).pipe(
        expectFailure({ _tag: "FreshSignInRequired" })
      )
    ))

  it.effect("refuses an imported API on a loopback server", () =>
    withProviders(({ owner, key }) =>
      importOpenApi(owner, { ...library(key), server: "https://127.0.0.1" }).pipe(
        expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
      )
    ))

  it.effect("refuses an import that selects an operation the document lacks", () =>
    withProviders(({ owner, key }) =>
      importOpenApi(owner, { ...library(key), selected: ["missing"] }).pipe(
        expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
      )
    ))

  it.effect("refuses importing the same API twice", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { input } = yield* importedLibrary(receiver)

        yield* importOpenApi(receiver.owner, input).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
        )
      })
    ))

  it.effect("lists imported operations only to their owner and never shows the key", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, key } = receiver
        yield* importedLibrary(receiver)

        const catalogue = yield* Catalogue.imported(owner.owner)

        assert.lengthOf(catalogue, 2)
        assert.isEmpty(yield* Catalogue.imported(OwnerId.make(randomUUID())))
        assert.notInclude(JSON.stringify(yield* listConnections(owner.owner)), key)
        assert.include(
          JSON.stringify(yield* Catalogue.describe(libraryOperations[0], undefined, catalogue)),
          "properties"
        )
      })
    ))

  it.effect("offers the selected operations on the reviewed server", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account } = yield* importedLibrary(receiver)

        const page = yield* discoverTargets(receiver.owner, account.id, "server")

        assert.sameMembers(page.targets[0].allowedOperations!, libraryOperations)
      })
    ))

  it.effect("refuses to bind an operation the import does not define", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { grant } = yield* boundLibrary(receiver)

        yield* Bindings.assign(receiver.owner, { ...grant, slot: "forged", operations: ["openapi.library.forged"] })
          .pipe(expectFailure({ _tag: "IntegrationError", reason: "UnsupportedScope" }))
      })
    ))

  it.effect("refuses path parameters that leave their segment", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { read } = yield* boundLibrary(receiver)

        yield* read("..", "").pipe(expectFailure({ _tag: "ProviderError", reason: "Invalid" }))
        yield* read("42/../admin", "").pipe(expectFailure({ _tag: "ProviderError", reason: "Invalid" }))
      })
    ))

  it.effect("sends query values encoded to the reviewed host", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { read } = yield* boundLibrary(receiver)

        assert.deepStrictEqual((yield* read("42", "author & title")).data, { book: "Dune", query: "author & title" })
      })
    ))

  it.effect("fails a call that the server redirects", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { read } = yield* boundLibrary(receiver)

        assert.strictEqual((yield* read("42", "redirect")).receipt.state, "failed")
      })
    ))

  it.effect("refuses a request body that misses a required field", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { write } = yield* boundLibrary(receiver)

        yield* Invoke.invoke(receiver.owner, "alpha", { ...write, input: { id: "42", body: {} } }).pipe(
          expectFailure({ _tag: "ProviderError", reason: "Invalid" })
        )
      })
    ))

  it.effect("sends an imported write only after its approval", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, writes } = receiver
        const { write, binding } = yield* boundLibrary(receiver)

        const { receipt } = yield* Invoke.invoke(owner, "alpha", {
          ...write,
          input: { id: "42", body: { title: "New title" } }
        })

        assert.strictEqual(receipt.state, "pending")
        assert.isEmpty(writes)

        yield* Approvals.decide(owner, receipt.id, { digest: receipt.digest, action: "approve" })
        yield* Approvals.resume(owner, "alpha", binding.id, receipt.id, "app")

        assert.deepStrictEqual(writes, [JSON.stringify({ title: "New title" })])
      })
    ))

  it.effect("fails an imported call that was interrupted while running", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, grant, binding } = yield* boundLibrary(receiver)
        const db = yield* Database
        const started = yield* Clock.currentTimeMillis
        const [interrupted] = yield* db.insert(executions).values({
          owner: receiver.owner.owner,
          app: "alpha",
          binding: binding.id,
          revision: binding.revision,
          connection: account.id,
          target: grant.target,
          operation: libraryOperations[0],
          key: randomUUID(),
          digest: randomUUID(),
          state: "running",
          source: "app",
          started,
          updated: started,
          trace: randomUUID(),
          attempts: 1
        }).returning()

        yield* TestClock.adjust("121 seconds")
        yield* Sweep.sweep

        const [swept] = yield* db.select({ state: executions.state }).from(executions).where(
          eq(executions.id, interrupted.id)
        )
        assert.strictEqual(swept.state, "failed")
      })
    ))

  it.effect("removes the imported catalogue and denies calls once the API disconnects", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { account, read } = yield* boundLibrary(receiver)

        yield* disconnectConnection(owner, account.id)

        assert.isEmpty(yield* Catalogue.imported(owner.owner))
        yield* read("42", "").pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
      })
    ))

  it.effect("refuses an OAuth authorization without scopes or at another callback", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { api, setup, args } = yield* booksIssuer(receiver)

        assert.isTrue(setup.metadata)
        yield* ApiAuthorization.start(owner, api, { ...args, scopes: [] }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
        )
        yield* ApiAuthorization.start(owner, api, { ...args, callback }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
        )
      })
    ))

  it.effect("refuses importing an OAuth API without its authorization", () =>
    withProviders(({ owner }) =>
      importOpenApi(owner, booksSource).pipe(expectFailure({ _tag: "IntegrationError", reason: "Invalid" }))
    ))

  it.effect("finishes an OAuth import only at its redirect and only once", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { connect, args } = yield* booksIssuer(receiver)

        const account = yield* connect(args)

        assert.isTrue(account.oauth)
      })
    ))

  it.effect("refuses an OAuth callback that does not name the issuer", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, challenges } = receiver
        const { api, args } = yield* booksIssuer(receiver)
        const unsigned = new URL(
          (yield* ApiAuthorization.start(owner, api, { ...args, source: { ...booksSource, namespace: "unsigned" } }))
            .url
        )
        const code = randomUUID()
        challenges.set(code, unsigned.searchParams.get("code_challenge")!)

        yield* finishImport(
          owner,
          unsigned.searchParams.get("redirect_uri")!,
          unsigned.searchParams.get("state")!,
          code
        ).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
      })
    ))

  it.effect("calls an imported OAuth API with the account's token", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { call } = yield* booksAccount(receiver)

        assert.deepStrictEqual((yield* call()).data, { title: "Ocean" })
      })
    ))

  it.effect("refreshes an imported OAuth token once before it expires and reuses it", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, refreshes } = receiver
        const { account } = yield* booksAccount(receiver)

        yield* TestClock.adjust("3541 seconds")
        yield* probe(owner.apps, 8)

        assert.include((yield* listConnections(owner.owner, account.id))[0], { health: "healthy" })
        assert.lengthOf(refreshes, 1)
        yield* credential(owner, account.id)
        assert.lengthOf(refreshes, 1)
      })
    ))

  it.effect("reuses a saved OAuth client for another account", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { api, args, account, connect } = yield* booksAccount(receiver)

        assert.isTrue((yield* ApiClients.setup(receiver.owner, api, booksDiscovery)).saved)
        const other = yield* connect({ ...args, source: { ...booksSource, namespace: "second" }, mode: "saved" })

        assert.notEqual(other.id, account.id)
      })
    ))

  it.effect("connects through the issuer's published metadata", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { args, connect } = yield* booksAccount(receiver)

        const metadata = yield* connect({ ...args, source: { ...booksSource, namespace: "third" }, mode: "metadata" })

        assert.isTrue(metadata.oauth)
      })
    ))

  it.effect("refuses a manual issuer whose authorization URL carries a scope", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { api } = yield* booksIssuer(receiver)

        yield* ApiClients.setup(receiver.owner, api, {
          ...booksManual,
          authorization: booksOrigin + "/authorize?scope=admin"
        }).pipe(expectFailure({ _tag: "IntegrationError", reason: "Invalid" }))
      })
    ))

  it.effect("registers a separate unsaved callback for a manual issuer", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { api, setup } = yield* booksIssuer(receiver)

        const registration = yield* ApiClients.setup(receiver.owner, api, booksManual)

        assert.notEqual(registration.callback, setup.callback)
        assert.isFalse(registration.saved)
      })
    ))

  it.effect("authenticates a configured OAuth client with its secret in the token request body", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { api, args, connect } = yield* booksIssuer(receiver)
        const registration = yield* ApiClients.setup(receiver.owner, api, booksManual)
        const secret = randomUUID()
        const configured = Layer.fresh(IntegrationsConfig.layer).pipe(
          Layer.provide(ConfigProvider.layerAdd(ConfigProvider.fromUnknown({
            OPENAPI_OAUTH_CLIENTS: JSON.stringify({
              [registration.callback]: { id: "configured", secret, method: "client_secret_post" }
            })
          })))
        )

        yield* connect({
          ...args,
          callback: registration.callback,
          discovery: booksManual,
          source: { ...booksSource, namespace: "configured" },
          mode: "saved"
        }).pipe(Effect.provide(configured))

        assert.include(receiver.clientAuth, "configured:" + secret)
      })
    ))

  it.effect("authenticates a manual OAuth client with basic auth and never lists its secret", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, clientAuth } = receiver
        const { api, args, connect } = yield* booksIssuer(receiver)
        const registration = yield* ApiClients.setup(owner, api, booksManual)
        const secret = randomUUID()

        yield* connect({
          ...args,
          callback: registration.callback,
          discovery: booksManual,
          source: { ...booksSource, namespace: "manual" },
          mode: "manual",
          clientId: "manual",
          method: "client_secret_basic",
          clientSecret: Redacted.make(secret)
        })

        assert.include(clientAuth, "Basic " + Buffer.from("manual:" + secret).toString("base64"))
        assert.notInclude(JSON.stringify(yield* listConnections(owner.owner)), secret)
      })
    ))

  it.effect("refreshes an imported OAuth token the API rejects as expired and retries", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { call } = yield* booksAccount(receiver)

        receiver.failures.expireRead = true

        assert.deepStrictEqual((yield* call()).data, { title: "Ocean" })
        assert.lengthOf(receiver.refreshes, 1)
      })
    ))

  it.effect("asks to reauthorize an imported account whose refresh drops the API scope", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, refused } = yield* booksReauthorize(receiver)

        assert.include(refused, { _tag: "IntegrationError", reason: "Reauthorize" })
        assert.equal((yield* listConnections(receiver.owner.owner, account.id))[0].state, "reauthorize")
      })
    ))

  it.effect("reconnects an imported account that needs consent in place", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, connect, call } = yield* booksReauthorize(receiver)

        const renewed = yield* connect({ reconnect: account.id })

        assert.equal(renewed.id, account.id)
        assert.deepStrictEqual((yield* call()).data, { title: "Ocean" })
      })
    ))

  it.effect("revokes only the imported account that disconnects", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { args, account, connect } = yield* booksAccount(receiver)
        const other = yield* connect({ ...args, source: { ...booksSource, namespace: "second" }, mode: "saved" })

        assert.equal((yield* disconnectConnection(owner, account.id)).revocation, "confirmed")

        assert.equal((yield* listConnections(owner.owner, other.id))[0].state, "active")
      })
    ))

  it.effect("checks per-file Google access when granting, listing and using Drive operations", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services, challenges, drive } = yield* providerReceiver(callback)

      yield* Effect.gen(function*() {
        const rename = "google.drive.files.rename"
        const metadata = "google.drive.files.get"
        const connect = Effect.fnUntraced(function*(code: string) {
          const request = yield* OAuth.start(owner, callback, {
            label: "Drive",
            operations: [rename, metadata]
          })
          const params = new URL(request.url).searchParams

          assert.notInclude(params.get("scope")?.split(" ") ?? [], "https://www.googleapis.com/auth/drive")
          challenges.set(code, params.get("code_challenge") ?? "")

          const account = yield* connectOAuth(owner, callback, params.get("state") ?? "", code)

          const { targets } = yield* discoverTargets(owner, account.id, "file")

          assert.include(targets[0].allowedOperations ?? [], rename)
          assert.include(targets[1].allowedOperations ?? [], metadata)
          assert.strictEqual(targets[1].allowedOperations?.includes(rename), code === "full-drive")
          return account.id
        })
        const grant = (connection: string, target: string, operation = rename) => Bindings.assign(owner, {
          app: "alpha",
          connection,
          slot: target + (operation === rename ? "-edit" : "-read"),
          environment: "development",
          target,
          kind: "file",
          operations: [operation]
        })

        const connection = yield* connect("drive")
        yield* grant(connection, "other").pipe(expectFailure({ _tag: "IntegrationError", reason: "UnsupportedScope" }))
        yield* grant(connection, "unknown").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "UnsupportedScope" })
        )
        yield* grant(connection, "other", metadata)
        const file = yield* grant(connection, "opened")
        const edit = { ...invocation(file, rename), input: { name: "New name" } }
        yield* Invoke.preview(owner, "alpha", edit)

        drive.authorized = false
        yield* discoverTargets(owner, connection, "file")
        yield* Invoke.preview(owner, "alpha", edit).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "UnsupportedScope" })
        )
        assert.deepStrictEqual((yield* Bindings.list(owner, "alpha")).map((row) => row.operations), [[metadata]])
        const ownerSlots = yield* Bindings.list(owner)
        assert.notInclude(ownerSlots.find((row) => row.id === file.id)?.allowedOperations ?? [], rename)

        yield* grant(yield* connect("full-drive"), "other")
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("enforces a slot ceiling across concurrent requests and expires projected access", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, key, origin, services, reports } = yield* providerReceiver(callback)

      yield* Effect.gen(function*() {
        const account = yield* connectToken(owner, { origin, key: Redacted.make(key), label: "Metrics" })

        yield* connectToken(owner, { origin, key: Redacted.make(key), label: "Again" }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
        )
        yield* discoverTargets(owner, account.id, "project")

        const slot = yield* Bindings.assign(owner, {
          app: "alpha",
          environment: "development",
          slot: "private",
          connection: account.id,
          kind: "project",
          target: "11",
          operations: [summary, "posthog.flags.create"],
          policy: {
            inputFields: [],
            outputFields: [],
            dailyCalls: 1,
            expiresAt: (yield* Clock.currentTimeMillis) + 86400001
          }
        })
        const rejected = {
          ...invocation(slot, "posthog.flags.create"),
          input: { key: "feature", name: "Experiment", rollout: 10 }
        }
        const preview = Invoke.preview(owner, "alpha", invocation(slot, summary))
        const report = () => Invoke.invoke(owner, "alpha", invocation(slot, summary))

        yield* Invoke.invoke(owner, "alpha", rejected).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        assert.strictEqual((yield* preview).dailyRemaining, 1)

        const results = yield* Effect.all([Effect.result(report()), Effect.result(report())], { concurrency: 2 })

        assert.deepStrictEqual(reports, ["11"])
        assert.deepStrictEqual(results.find((result) => result._tag === "Success")?.success.data, {})
        assert.include(results.find((result) => result._tag === "Failure")?.failure, { reason: "Limited" })
        assert.strictEqual((yield* preview).dailyRemaining, 0)
        const db = yield* Database
        const inventory = yield* db.select(credentialFields).from(vault)
        assert.isTrue(inventory.some((row) => row.dependents.includes("App alpha (private)")))
        assert.notInclude(JSON.stringify(inventory), key)

        yield* TestClock.adjust("1 day")
        assert.strictEqual((yield* preview).dailyRemaining, 1)
        yield* TestClock.adjust("1 milli")
        yield* report().pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
        assert.deepStrictEqual(yield* Bindings.list(owner, "alpha"), [])
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("refuses to bind a PostHog project that discovery did not find", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { bind } = yield* posthogProjects(receiver)

        yield* bind("33").pipe(expectFailure({ _tag: "IntegrationError", reason: "Missing" }))
      })
    ))

  it.effect("pins each PostHog report to its bound project", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { first, second, report } = yield* posthogProjects(receiver)

        yield* Invoke.invoke(receiver.owner, "alpha", { ...invocation(first, summary), input: { project: "22" } }).pipe(
          expectFailure({ _tag: "ProviderError", reason: "Invalid" })
        )
        assert.deepStrictEqual((yield* report(first)).data, { results: ["11"] })
        assert.deepStrictEqual((yield* report(second)).data, { results: ["22"] })
      })
    ))

  it.effect("stops every PostHog call for the account after a rate limit", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { first, second, report } = yield* posthogProjects(receiver)

        receiver.failures.reportStatus = 429

        assert.strictEqual((yield* report(first)).receipt.reason, "Limited")
        yield* report(second).pipe(expectFailure({ _tag: "IntegrationError", reason: "Limited" }))
        assert.deepStrictEqual(receiver.reports, ["11"])
      })
    ))

  it.effect("keeps a rejected PostHog key active until a probe confirms it, then denies calls", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, first, report, unauthorized, beforeProbe } = yield* revokedPosthog(receiver)

        assert.deepStrictEqual(unauthorized.map((call) => call.receipt.reason), ["Unauthorized", "Unauthorized"])
        assert.strictEqual(beforeProbe.state, "active")
        assert.strictEqual((yield* listConnections(receiver.owner.owner, account.id))[0].state, "reauthorize")
        yield* report(first).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
        assert.deepStrictEqual(receiver.reports, ["11", "22", "11", "22", "22"])
      })
    ))

  it.effect("keeps a reconnected PostHog key when a call from before the reconnect fails late", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, reconnect, inFlight } = yield* revokedPosthog(receiver)

        receiver.failures.reportStatus = 200
        const replacement = yield* reconnect
        inFlight.reply(new Response(null, { status: 401 }))

        assert.strictEqual((yield* Fiber.join(inFlight.delayed)).receipt.reason, "Unauthorized")
        assert.deepStrictEqual((yield* listConnections(receiver.owner.owner, account.id))[0], replacement)
      })
    ))

  it.effect("refuses a PostHog reconnect that a newer reconnect overtook", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, reconnect } = yield* posthogProjects(receiver)

        const stale = yield* held(reconnect)
        const latest = yield* reconnect
        stale.reply(Response.json({ uuid: receiver.owner.owner, organization: { id: "org" } }))

        yield* Fiber.join(stale.delayed).pipe(expectFailure({ _tag: "IntegrationError", reason: "Conflict" }))
        assert.deepStrictEqual((yield* listConnections(receiver.owner.owner, account.id))[0], latest)
      })
    ))

  // Each binding failed twice. Repeats share an item and page the owner once.
  it.effect("groups repeated integration failures into one inbox item per binding", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, reconnect, inFlight } = yield* revokedPosthog(receiver)
        receiver.failures.reportStatus = 200
        yield* reconnect
        inFlight.reply(new Response(null, { status: 401 }))
        yield* Fiber.join(inFlight.delayed)

        const db = yield* Database
        const { id: recipient } = yield* freshOwner
        const failed = yield* db.select({ id: executions.id }).from(executions).where(
          and(eq(executions.connection, account.id), eq(executions.state, "failed"))
        )
        const events = yield* db.select().from(outbox).where(and(
          eq(outbox.name, "integration.failed"),
          inArray(outbox.resourceId, failed.map((row) => row.id))
        )).orderBy(outbox.occurred, outbox.revision)
        const invitation = yield* Pairing.invite(recipient).pipe(Effect.provide(Layer.fresh(TelegramConfig.layer)))
        const code = new URL(invitation!.url).searchParams.get("start")!
        const chat = { chatId: "123", telegramUserId: "123", name: null }

        assert.strictEqual(yield* Pairing.redeem(code, chat), "linked")
        yield* db.transaction((tx) =>
          save(tx, recipient, {
            app: "*",
            category: "*",
            rule: { channels: ["telegram"], timezone: "UTC", urgentBypass: false }
          })
        )

        yield* Effect.forEach(events, (event) => db.transaction((tx) => Inbox.enqueue(tx, event)), { concurrency: 3 })

        const items = yield* Inbox.list(recipient, { app: "alpha", category: "integration" })
        const repeated = items.find((item) => item.count === 2)!
        const { history } = yield* Inbox.inspect(recipient, repeated.id)
        assert.lengthOf(events, 4)
        assert.sameMembers(items.map((item) => item.count), [2, 2])
        assert.sameMembers(history.map((row) => row.reason), ["Grouped with an unread alert", "Ready"])
      })
    ))
})
