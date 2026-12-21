import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { Wakeups } from "@envoyos/database/Wakeups"
import { outbox } from "@envoyos/events/Schema"
import { Credentials } from "@envoyos/identity/Credentials"
import { owner as passkeyOwner } from "@envoyos/identity/passkeys/Schema"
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
import { bindings, connections, executions } from "@envoyos/integrations/Schema"
import * as Sync from "@envoyos/integrations/Sync"
import * as Inbox from "@envoyos/notifications/Inbox"
import { save } from "@envoyos/notifications/Preferences"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { type BindingId, OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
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
import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

const callback = "https://api.os.localhost/integrations/google/callback"

const list = "google.calendar.events.list"

const create = "google.calendar.events.create"

const summary = "posthog.analytics.summary"

type Slot = { id: BindingId; revision: number }

const invocation = (slot: Slot, operation = list) => ({
  binding: slot.id,
  revision: slot.revision,
  key: randomUUID(),
  operation,
  input: {}
})

layer(Postgres.layer, { timeout: "90 seconds" })("Connected accounts", (it) => {
  it.effect("keeps identically named accounts separate across refresh, approval and disconnect", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services, challenges, origin, refreshes, writes, failures } = yield* providerReceiver(
        callback
      )

      const authorize = Effect.fnUntraced(function*(code: string, reconnect?: string) {
        const request = yield* OAuth.start(owner, callback, {
          label: "Calendar",
          operations: [list, create, "google.gmail.messages.send"],
          ...reconnect ? { reconnect } : {}
        })
        const consent = new URL(request.url)

        assert.strictEqual(consent.origin, origin)
        assert.strictEqual(consent.searchParams.get("access_type"), "offline")
        assert.strictEqual(consent.searchParams.get("code_challenge_method"), "S256")

        challenges.set(code, consent.searchParams.get("code_challenge") ?? "")

        return consent.searchParams.get("state") ?? ""
      })

      yield* Effect.gen(function*() {
        const clients = yield* OAuth.inventory("https://api.os.localhost")
        assert.isEmpty(clients.find((item) => item.provider === "github")?.missing)
        assert.include(clients.find((item) => item.provider === "vercel")?.missing ?? [], "VERCEL_CLIENT_ID")
        const consent = new URL(
          (yield* OAuth.start(owner, callback, { label: "GitHub App", provider: "github", operations: [] }))
            .url
        )
        challenges.set("github", consent.searchParams.get("code_challenge") ?? "")
        const github = yield* connectOAuth(
          owner,
          callback,
          consent.searchParams.get("state") ?? "",
          "github",
          "github"
        )
        const repositories = yield* discoverTargets(owner, github.id, "repository")
        assert.strictEqual(repositories.targets[0]?.id, "123")
        yield* disconnectConnection(owner, github.id)

        const expired = yield* authorize("expired")

        yield* TestClock.adjust("5 minutes")

        const late = connectOAuth(owner, callback, expired, "expired")

        yield* late.pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))

        const state = yield* authorize("work")
        const connect = (redirect: string) => connectOAuth(owner, redirect, state, "work")

        yield* connect(callback.replace("google", "github")).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )

        const work = yield* connect(callback)

        yield* connect(callback).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))

        const replace = yield* authorize("personal", work.id)
        const wrong = connectOAuth(owner, callback, replace, "personal")

        yield* wrong.pipe(expectFailure({ _tag: "IntegrationError", reason: "IdentityChanged" }))

        const personal = yield* connectOAuth(
          owner,
          callback,
          yield* authorize("personal"),
          "personal"
        )

        assert.strictEqual(work.label, personal.label)
        assert.notStrictEqual(work.id, personal.id)

        yield* discoverTargets(owner, work.id, "calendar")
        yield* discoverTargets(owner, personal.id, "calendar")

        const bind = (app: string, connection: string, slot: string) => Bindings.assign(owner, {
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

        yield* Bindings.revoke(owner, shared.id, shared.revision)

        yield* Invoke.invoke(owner, "beta", invocation(shared)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        yield* Invoke.invoke(owner, "beta", invocation(first)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )

        const input = { summary: "Planning", start: "2027-01-02T08:00:00Z", end: "2027-01-02T09:00:00Z" }
        const request = { ...invocation(first, create), input }
        const pending = yield* Invoke.invoke(owner, "alpha", request)
        const { id, digest } = pending.receipt

        assert.strictEqual(pending.receipt.state, "pending")
        assert.deepStrictEqual(writes, [])
        assert.deepStrictEqual((yield* review(owner, id)).request, request)

        const approve = Approvals.decide(owner, id, { action: "approve", digest })

        yield* approve

        yield* approve.pipe(expectFailure({ _tag: "IntegrationError", reason: "Conflict" }))
        yield* review(owner, id).pipe(expectFailure({ _tag: "IntegrationError", reason: "Missing" }))

        const changed = { ...request, input: { ...input, summary: "Different" } }

        yield* Invoke.invoke(owner, "alpha", changed).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
        )

        const resume = Invoke.invoke(owner, "alpha", request)
        yield* Approvals.resume(owner, "beta", first.id, id, "app").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Missing" })
        )
        yield* Approvals.resume(owner, "alpha", first.id, id, "mcp").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Missing" })
        )
        const completed = yield* Approvals.resume(owner, "alpha", first.id, id, "app")
        const replay = yield* resume

        assert.strictEqual(completed.receipt.id, id)
        assert.strictEqual(replay.receipt.state, "completed")
        assert.deepStrictEqual(writes, ["work"])

        const call = yield* Invoke.invoke(owner, "alpha", invocation(first), "owner")
        const source = call.receipt.id
        assert.strictEqual((yield* Flows.inspect(owner, source)).request.binding, first.id)
        yield* Flows.inspect({ ...owner, fresh: false }, source).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Reauthorize" })
        )
        yield* Flows.inspect(owner, id).pipe(expectFailure({ _tag: "IntegrationError", reason: "Missing" }))
        const flow = yield* Flows.save(owner, {
          name: "Calendar",
          id: randomUUID(),
          receipts: [source, source],
          background: true,
          onFailure: "pause",
          trigger: { kind: "event", app: "alpha", event: "sync.updated" }
        })
        const advance = advanceFlows(owner.apps)
        const current = Flows.list(owner).pipe(Effect.map((rows) => rows.find((row) => row.id === flow.id)!))
        yield* TestClock.adjust("1 second")
        const subscribe = Sync.create(owner, "alpha", { ...invocation(first), interval: 60000 })
        const [sync, replacement] = yield* Effect.all([subscribe, subscribe], { concurrency: 2 })

        assert.strictEqual(sync.id, replacement.id)
        assert.deepStrictEqual([sync.generation, replacement.generation].sort(), [1, 2])

        const snapshot = Sync.snapshot(owner, "alpha", sync.id)

        yield* Sync.tick(owner.apps)

        assert.deepStrictEqual(yield* snapshot, [])

        yield* Sync.tick(owner.apps)

        assert.deepStrictEqual(yield* snapshot, [{ items: [{ id: "work" }] }, { items: [{ id: "work-2" }] }])

        // A pause that commits while the next page is sealed wins, so that page is discarded.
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

        yield* Effect.all([advance, advance], { concurrency: 2 })
        yield* advance
        yield* advance
        assert.lengthOf((yield* current).runs, 1)
        assert.strictEqual((yield* current).runs[0].status, "completed")
        assert.lengthOf((yield* current).runs[0].receipts, 2)
        const manual = Flows.control(owner, { action: "run", key: randomUUID(), id: flow.id })
        yield* manual
        yield* manual
        yield* Flows.control(owner, { action: "pause", id: flow.id, key: randomUUID() })
        yield* advance
        assert.lengthOf((yield* current).runs, 2)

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
        yield* Flows.control(owner, { action: "delete", id: schedule.id, key: randomUUID() })

        yield* discoverTargets(owner, work.id, "account")

        const email = yield* Bindings.assign(owner, {
          app: "alpha",
          environment: "development",
          slot: "updates",
          connection: work.id,
          target: "me",
          kind: "account",
          operations: ["google.gmail.messages.send"],
          policy: { destinations: ["owner@example.test"] }
        })
        const message = {
          ...invocation(email, "google.gmail.messages.send"),
          input: { to: "owner@example.test", subject: "Planning", text: "Sensitive message" }
        }
        const inspection = yield* Invoke.preview(owner, "alpha", message)
        assert.isTrue(inspection.approval)
        assert.notInclude(JSON.stringify(inspection), message.input.text)

        const redirected = { ...message, input: { ...message.input, to: "other@example.test" } }
        yield* Invoke.invoke(owner, "alpha", redirected).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        assert.strictEqual((yield* Invoke.invoke(owner, "alpha", message)).receipt.state, "pending")

        const waiting = yield* Invoke.invoke(owner, "alpha", { ...request, key: randomUUID() })
        const disconnected = yield* disconnectConnection(owner, work.id)
        const stale = Approvals.decide(owner, waiting.receipt.id, {
          action: "approve",
          digest: waiting.receipt.digest
        })

        yield* Flows.control(owner, { action: "enable", id: flow.id, key: randomUUID() })
        yield* advance
        assert.isFalse((yield* current).enabled)
        assert.isTrue((yield* current).runs.some((run) => run.status === "failed" && run.reason === "Denied"))
        yield* Flows.control(owner, { action: "delete", id: flow.id, key: randomUUID() })
        assert.strictEqual(disconnected.revocation, "confirmed")
        yield* stale.pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
        yield* snapshot.pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
        yield* Invoke.invoke(owner, "alpha", invocation(first)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )

        const other = yield* Invoke.invoke(owner, "alpha", invocation(second))

        assert.deepStrictEqual(other.data, { items: [{ id: "personal" }] })

        failures.reducedScope = true

        yield* TestClock.adjust("1 hour")

        const reduced = yield* Invoke.invoke(owner, "alpha", invocation(second))

        assert.strictEqual(reduced.receipt.reason, "Reauthorize")
        yield* Invoke.invoke(owner, "alpha", invocation(second)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        assert.deepStrictEqual(writes, ["work"])
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("keeps a connection through token rate limits and missing records until consent is lost", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services, challenges, failures } = yield* providerReceiver(callback)
      const get = "google.calendar.events.get"

      yield* Effect.gen(function*() {
        const connect = Effect.fnUntraced(function*(reconnect?: string) {
          const request = yield* OAuth.start(owner, callback, {
            label: "Calendar",
            operations: [list, get],
            ...reconnect ? { reconnect } : {}
          })
          const consent = new URL(request.url)

          challenges.set("work", consent.searchParams.get("code_challenge") ?? "")

          return yield* connectOAuth(
            owner,
            callback,
            consent.searchParams.get("state") ?? "",
            "work"
          )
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

        for (let attempt = 0; attempt < 3; attempt++) {
          const missing = yield* Invoke.invoke(owner, "alpha", {
            ...invocation(slot, get),
            input: { id: "deleted" }
          })

          assert.strictEqual(missing.receipt.reason, "Missing")
        }

        assert.include(yield* current, { state: "active", health: "healthy", cooldown: null, revision: 1 })

        const sync = yield* Sync.create(owner, "alpha", {
          ...invocation(slot, get),
          input: { id: "deleted" },
          interval: 60000
        })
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

        yield* Sync.change({ ...owner, fresh: false }, sync.id, "pause").pipe(
          expectFailure({ _tag: "FreshSignInRequired" })
        )
        // A refresh out of a pause wakes the sync task at once. The task's own pass plans its next due time instead.
        assert.notInclude(yield* wakes(Sync.change(owner, sync.id, "pause")), "sync")
        assert.include(yield* wakes(Sync.change(owner, sync.id, "refresh")), "sync")
        assert.notInclude(yield* wakes(Sync.tick(owner.apps)), "sync")
        yield* Sync.change(owner, sync.id, "pause")

        failures.tokenStatus = 429

        yield* TestClock.setTime(connected + 3550000)

        assert.deepStrictEqual((yield* Invoke.invoke(owner, "alpha", invocation(slot))).data, {
          items: [{ id: "work" }]
        })

        yield* TestClock.adjust("60 seconds")

        const limited = yield* Invoke.invoke(owner, "alpha", invocation(slot))

        assert.strictEqual(limited.receipt.reason, "Limited")
        assert.include(yield* current, {
          state: "active",
          health: "degraded",
          cooldown: (yield* Clock.currentTimeMillis) + 120000,
          revision: 1
        })

        failures.tokenStatus = 400
        failures.tokenError = "invalid_grant"

        yield* TestClock.adjust("121 seconds")

        const revoked = yield* Invoke.invoke(owner, "alpha", invocation(slot))

        assert.strictEqual(revoked.receipt.reason, "Reauthorize")
        assert.include(yield* current, { state: "reauthorize", health: "consent", revision: 2 })

        failures.tokenStatus = 200
        failures.tokenError = undefined

        assert.strictEqual((yield* connect(account.id)).id, account.id)
        assert.deepStrictEqual((yield* Invoke.invoke(owner, "alpha", invocation(slot))).data, {
          items: [{ id: "work" }]
        })

        failures.reducedScope = true

        yield* connect(account.id)

        yield* Invoke.invoke(owner, "alpha", invocation(slot)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        const [stored] = yield* (yield* Database).select().from(bindings).where(eq(bindings.id, slot.id))

        assert.include(stored, { active: false, connectionRevision: 3 })
      }).pipe(Effect.provide([runtime, services]))
    }))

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

  it.effect("binds imported OpenAPI routes to their reviewed host, input and approval", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    const { owner, services, key, writes } = yield* providerReceiver(callback)
    const input = {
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
    }
    yield* Effect.gen(function*() {
      yield* importOpenApi({ ...owner, fresh: false }, input).pipe(
        expectFailure({ _tag: "FreshSignInRequired" })
      )
      yield* importOpenApi(owner, { ...input, server: "https://127.0.0.1" }).pipe(
        expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
      )
      yield* importOpenApi(owner, { ...input, selected: ["missing"] }).pipe(
        expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
      )
      const account = yield* importOpenApi(owner, input)
      yield* importOpenApi(owner, input).pipe(
        expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
      )
      const operations = ["openapi.library.book", "openapi.library.edit"]
      const catalogue = yield* Catalogue.imported(owner.owner)
      assert.lengthOf(catalogue, 2)
      assert.isEmpty(yield* Catalogue.imported(OwnerId.make(randomUUID())))
      assert.notInclude(JSON.stringify(yield* listConnections(owner.owner)), key)
      assert.include(JSON.stringify(yield* Catalogue.describe(operations[0], undefined, catalogue)), "properties")
      const page = yield* discoverTargets(owner, account.id, "server")
      assert.sameMembers(page.targets[0].allowedOperations!, operations)
      const grant = {
        app: "alpha",
        kind: "server",
        connection: account.id,
        slot: "books",
        environment: "development" as const,
        target: "https://library.example.com",
        operations
      }
      yield* Bindings.assign(owner, { ...grant, operations: ["openapi.library.forged"] }).pipe(
        expectFailure({ _tag: "IntegrationError", reason: "UnsupportedScope" })
      )
      const binding = yield* Bindings.assign(owner, grant)
      const read = (id: string, q: string) =>
        Invoke.invoke(owner, "alpha", { ...invocation(binding, operations[0]), input: { id, q } })
      yield* read("..", "").pipe(expectFailure({ _tag: "ProviderError", reason: "Invalid" }))
      yield* read("42/../admin", "").pipe(expectFailure({ _tag: "ProviderError", reason: "Invalid" }))
      assert.deepStrictEqual((yield* read("42", "author & title")).data, { book: "Dune", query: "author & title" })
      assert.strictEqual((yield* read("42", "redirect")).receipt.state, "failed")
      const write = invocation(binding, operations[1])
      yield* Invoke.invoke(owner, "alpha", { ...write, input: { id: "42", body: {} } }).pipe(
        expectFailure({ _tag: "ProviderError", reason: "Invalid" })
      )
      const { receipt } = yield* Invoke.invoke(owner, "alpha", {
        ...write,
        input: { id: "42", body: { title: "New title" } }
      })
      assert.strictEqual(receipt.state, "pending")
      assert.isEmpty(writes)
      yield* Approvals.decide(owner, receipt.id, { digest: receipt.digest, action: "approve" })
      yield* Approvals.resume(owner, "alpha", binding.id, receipt.id, "app")
      assert.deepStrictEqual(writes, [JSON.stringify({ title: "New title" })])

      const db = yield* Database
      const started = yield* Clock.currentTimeMillis
      const [interrupted] = yield* db.insert(executions).values({
        owner: owner.owner,
        app: "alpha",
        binding: binding.id,
        revision: binding.revision,
        connection: account.id,
        target: grant.target,
        operation: operations[0],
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
      yield* disconnectConnection(owner, account.id)
      assert.isEmpty(yield* Catalogue.imported(owner.owner))
      yield* read("42", "").pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
    }).pipe(Effect.provide([runtime, services]))
  }))

  it.effect("binds imported OAuth to the reviewed issuer and rotates only the selected account", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services, challenges, refreshes, failures, clientAuth } = yield* providerReceiver(
        callback
      )
      const api = new URL(callback).origin
      const origin = "https://books.example.com"
      const discovery = { origin, issuer: "", authorization: "", token: "", revocation: "" }
      const source = {
        namespace: "books",
        label: "Books",
        server: origin,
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
                    authorizationUrl: origin + "/authorize",
                    tokenUrl: origin + "/token",
                    scopes: { books: "List books" }
                  }
                }
              }
            }
          },
          paths: { "/books": { get: { operationId: "list" } } }
        }
      }

      yield* Effect.gen(function*() {
        const setup = yield* ApiClients.setup(owner, api, discovery)
        assert.isTrue(setup.metadata)
        const args = {
          source,
          discovery,
          callback: setup.callback,
          mode: "register" as const,
          method: "none" as const,
          scopes: ["books", "offline_access"]
        }
        yield* ApiAuthorization.start(owner, api, { ...args, scopes: [] }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
        )
        yield* ApiAuthorization.start(owner, api, { ...args, callback }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
        )
        yield* importOpenApi(owner, source).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
        )

        const connect = Effect.fnUntraced(function*(input: Parameters<typeof ApiAuthorization.start>[2]) {
          const url = new URL((yield* ApiAuthorization.start(owner, api, input)).url)
          const state = url.searchParams.get("state")!
          const code = randomUUID()
          challenges.set(code, url.searchParams.get("code_challenge")!)
          assert.equal(url.searchParams.get("code_challenge_method"), "S256")
          const redirect = url.searchParams.get("redirect_uri")!
          assert.equal(url.searchParams.get("resource"), redirect === setup.callback ? origin : null)
          const finish = (target: string) => finishImport(owner, target, state, code, origin)
          yield* finish(redirect + "/other").pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
          const account = yield* finish(redirect)
          yield* finish(redirect).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
          return account
        })
        const account = yield* connect(args)
        const unsigned = new URL(
          (yield* ApiAuthorization.start(owner, api, {
            ...args,
            source: { ...source, namespace: "unsigned" }
          }))
            .url
        )
        const unsignedCode = randomUUID()

        challenges.set(unsignedCode, unsigned.searchParams.get("code_challenge")!)

        yield* finishImport(
          owner,
          unsigned.searchParams.get("redirect_uri")!,
          unsigned.searchParams.get("state")!,
          unsignedCode
        ).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
        yield* discoverTargets(owner, account.id, "server")
        const operation = "openapi.books.list"
        const grant = yield* Bindings.assign(owner, {
          app: "alpha",
          kind: "server",
          connection: account.id,
          slot: "reading",
          environment: "development",
          target: origin,
          operations: [operation]
        })
        const call = () => Invoke.invoke(owner, "alpha", { ...invocation(grant, operation), input: {} })
        assert.deepStrictEqual((yield* call()).data, { title: "Ocean" })
        yield* TestClock.adjust("3541 seconds")
        yield* probe(owner.apps, 8)
        assert.include((yield* listConnections(owner.owner, account.id))[0], { health: "healthy" })
        assert.lengthOf(refreshes, 1)
        yield* credential(owner, account.id)
        assert.lengthOf(refreshes, 1)
        assert.isTrue((yield* ApiClients.setup(owner, api, discovery)).saved)
        const other = yield* connect({ ...args, source: { ...source, namespace: "second" }, mode: "saved" })
        assert.notEqual(other.id, account.id)
        const metadata = yield* connect({ ...args, source: { ...source, namespace: "third" }, mode: "metadata" })
        assert.isTrue(metadata.oauth)
        const manual = {
          ...discovery,
          authorization: origin + "/authorize",
          token: origin + "/token",
          revocation: origin + "/revoke"
        }
        yield* ApiClients.setup(owner, api, { ...manual, authorization: origin + "/authorize?scope=admin" }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
        )
        const registration = yield* ApiClients.setup(owner, api, manual)
        assert.notEqual(registration.callback, setup.callback)
        assert.isFalse(registration.saved)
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
          discovery: manual,
          source: { ...source, namespace: "configured" },
          mode: "saved"
        }).pipe(Effect.provide(configured))
        assert.include(clientAuth, "configured:" + secret)

        yield* connect({
          ...args,
          callback: registration.callback,
          discovery: manual,
          source: { ...source, namespace: "manual" },
          mode: "manual",
          clientId: "manual",
          method: "client_secret_basic",
          clientSecret: Redacted.make(secret)
        })
        assert.include(clientAuth, "Basic " + Buffer.from("manual:" + secret).toString("base64"))
        assert.notInclude(JSON.stringify(yield* listConnections(owner.owner)), secret)
        failures.expireRead = true
        assert.deepStrictEqual((yield* call()).data, { title: "Ocean" })
        assert.lengthOf(refreshes, 2)
        yield* TestClock.adjust("59 minutes")
        failures.reducedScope = true
        yield* credential(owner, account.id).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Reauthorize" })
        )
        assert.equal((yield* listConnections(owner.owner, account.id))[0].state, "reauthorize")
        failures.reducedScope = false
        const renewed = yield* connect({ reconnect: account.id })
        assert.equal(renewed.id, account.id)
        assert.deepStrictEqual((yield* call()).data, { title: "Ocean" })
        assert.equal((yield* disconnectConnection(owner, account.id)).revocation, "confirmed")
        assert.equal((yield* listConnections(owner.owner, other.id))[0].state, "active")
      }).pipe(Effect.provide([runtime, services]))
    }))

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

  it.effect("pins PostHog reports to discovered projects and stops calls after a rate limit or revoked key", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, key, origin, services, reports, failures } = yield* providerReceiver(callback)

      yield* Effect.gen(function*() {
        const account = yield* connectToken(owner, { origin, key: Redacted.make(key), label: "Metrics" })

        yield* discoverTargets(owner, account.id, "project")

        const bind = (target: string) => Bindings.assign(owner, {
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
        const override = Invoke.invoke(owner, "alpha", { ...invocation(first, summary), input: { project: "22" } })

        yield* bind("33").pipe(expectFailure({ _tag: "IntegrationError", reason: "Missing" }))
        yield* override.pipe(expectFailure({ _tag: "ProviderError", reason: "Invalid" }))
        assert.deepStrictEqual((yield* report(first)).data, { results: ["11"] })
        assert.deepStrictEqual((yield* report(second)).data, { results: ["22"] })

        failures.reportStatus = 429

        assert.strictEqual((yield* report(first)).receipt.reason, "Limited")
        yield* report(second).pipe(expectFailure({ _tag: "IntegrationError", reason: "Limited" }))

        failures.reportStatus = 401

        yield* TestClock.adjust("61 seconds")

        const pause = Effect.fnUntraced(function*<A, E, R>(request: Effect.Effect<A, E, R>) {
          const sent = yield* Deferred.make<(response: Response) => void>()
          const delayedFetch: typeof fetch = () =>
            new Promise<Response>((resolve) => {
              Deferred.doneUnsafe(sent, Effect.succeed(resolve))
            })
          const delayed = yield* Effect.forkChild(
            request.pipe(Effect.provideService(FetchHttpClient.Fetch, delayedFetch))
          )
          return { delayed, reply: yield* Deferred.await(sent) }
        })
        const { delayed, reply } = yield* pause(report(first))

        assert.strictEqual((yield* report(second)).receipt.reason, "Unauthorized")
        assert.strictEqual((yield* report(second)).receipt.reason, "Unauthorized")
        assert.strictEqual((yield* listConnections(owner.owner, account.id))[0].state, "active")

        yield* probe(owner.apps)

        assert.strictEqual((yield* listConnections(owner.owner, account.id))[0].state, "reauthorize")
        yield* report(first).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
        assert.deepStrictEqual(reports, ["11", "22", "11", "22", "22"])

        failures.reportStatus = 200

        const reconnect = connectToken(owner, {
          origin,
          label: "Metrics",
          key: Redacted.make(key),
          reconnect: account.id
        })

        const replacement = yield* reconnect
        reply(new Response(null, { status: 401 }))

        assert.strictEqual((yield* Fiber.join(delayed)).receipt.reason, "Unauthorized")
        assert.deepStrictEqual((yield* listConnections(owner.owner, account.id))[0], replacement)

        const stale = yield* pause(reconnect)
        const latest = yield* reconnect
        stale.reply(Response.json({ uuid: owner.owner, organization: { id: "org" } }))
        yield* Fiber.join(stale.delayed).pipe(expectFailure({ _tag: "IntegrationError", reason: "Conflict" }))
        assert.deepStrictEqual((yield* listConnections(owner.owner, account.id))[0], latest)

        // Each binding failed twice. Repeats share an item and page the owner once.
        const db = yield* Database

        yield* db.insert(passkeyOwner).values({ id: owner.owner }).onConflictDoNothing()

        const [recipient] = yield* db.select({ id: passkeyOwner.id }).from(passkeyOwner)
        const failed = yield* db.select({ id: executions.id }).from(executions).where(
          and(eq(executions.connection, account.id), eq(executions.state, "failed"))
        )
        const events = yield* db.select().from(outbox).where(and(
          eq(outbox.name, "integration.failed"),
          inArray(outbox.resourceId, failed.map((row) => row.id))
        )).orderBy(outbox.occurred, outbox.revision)

        const invitation = yield* Pairing.invite(recipient.id).pipe(Effect.provide(Layer.fresh(TelegramConfig.layer)))
        const code = new URL(invitation!.url).searchParams.get("start")!
        const chat = { chatId: "123", telegramUserId: "123", name: null }

        assert.strictEqual(yield* Pairing.redeem(code, chat), "linked")
        yield* db.transaction((tx) =>
          save(tx, recipient.id, {
            app: "*",
            category: "*",
            rule: { channels: ["telegram"], timezone: "UTC", urgentBypass: false }
          })
        )

        yield* Effect.forEach(events, (event) => db.transaction((tx) => Inbox.enqueue(tx, event)), { concurrency: 3 })

        const items = yield* Inbox.list(recipient.id, { app: "alpha", category: "integration" })
        const repeated = items.find((item) => item.count === 2)!
        const { history } = yield* Inbox.inspect(recipient.id, repeated.id)

        assert.lengthOf(events, 4)
        assert.sameMembers(items.map((item) => item.count), [2, 2])
        assert.sameMembers(history.map((row) => row.reason), ["Grouped with an unread alert", "Ready"])
      }).pipe(Effect.provide([runtime, services]))
    }))
})
