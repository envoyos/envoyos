import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { outbox } from "@envoyos/events/Schema"
import { vault } from "@envoyos/identity/Schema"
import * as Bindings from "@envoyos/integrations/Bindings"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { list as listConnections } from "@envoyos/integrations/connections/Metadata"
import { connectToken } from "@envoyos/integrations/connections/Token"
import * as Invoke from "@envoyos/integrations/executions/Invoke"
import * as Sweep from "@envoyos/integrations/executions/Sweep"
import { probe } from "@envoyos/integrations/Health"
import { executions } from "@envoyos/integrations/Schema"
import * as Inbox from "@envoyos/notifications/Inbox"
import { save } from "@envoyos/notifications/Preferences"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { expectFailure } from "@envoyos/testing/Failures"
import { and, eq, inArray } from "drizzle-orm"
import { Clock, Deferred, Effect, Fiber, Layer, Redacted } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { credentialFields } from "../../src/modules/identity/CredentialInventory.ts"
import { callback, invocation, type Receiver, type Slot, withProviders } from "../fixtures/ConnectedAccounts.ts"
import { providerReceiver } from "../fixtures/IntegrationProviders.ts"
import { freshOwner } from "../fixtures/Owner.ts"
import { Postgres } from "../setup/Postgres.ts"

const summary = "posthog.analytics.summary"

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

layer(Postgres.layer, { timeout: "90 seconds" })("API key connections", (it) => {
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
