import { assert, layer } from "@effect/vitest"
import * as Bindings from "@envoyos/integrations/Bindings"
import * as Connections from "@envoyos/integrations/Connections"
import * as Executions from "@envoyos/integrations/Executions"
import * as OAuth from "@envoyos/integrations/providers/google/OAuth"
import { review } from "@envoyos/integrations/Review"
import * as Sync from "@envoyos/integrations/Sync"
import { Deferred, Effect, Fiber, Redacted } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { providerReceiver } from "../fixtures/IntegrationProviders.ts"
import { Postgres } from "../setup/Postgres.ts"

const callback = "https://api.os.localhost/integrations/google/callback"

const list = "google.calendar.events.list"

const create = "google.calendar.events.create"

const summary = "posthog.analytics.summary"

type Slot = { id: string; revision: number }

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
      const { owner, session, services, challenges, origin, refreshes, writes, failures } = yield* providerReceiver(
        callback
      )

      const authorize = Effect.fnUntraced(function*(code: string, reconnect?: string) {
        const request = yield* OAuth.start(owner, session, callback, {
          label: "Calendar",
          operations: [list, create],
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
        const expired = yield* authorize("expired")

        yield* TestClock.adjust("5 minutes")

        const late = Connections.connectGoogle(owner, session, callback, expired, "expired")

        assert.include(yield* Effect.flip(late), { reason: "Denied" })

        const state = yield* authorize("work")
        const connect = (sessionId: string) => Connections.connectGoogle(owner, sessionId, callback, state, "work")

        assert.include(yield* Effect.flip(connect(randomUUID())), { reason: "Denied" })

        const work = yield* connect(session)

        assert.include(yield* Effect.flip(connect(session)), { reason: "Denied" })

        const replace = yield* authorize("personal", work.id)
        const wrong = Connections.connectGoogle(owner, session, callback, replace, "personal")

        assert.include(yield* Effect.flip(wrong), { reason: "IdentityChanged" })

        const personal = yield* Connections.connectGoogle(
          owner,
          session,
          callback,
          yield* authorize("personal"),
          "personal"
        )

        assert.strictEqual(work.label, personal.label)
        assert.notStrictEqual(work.id, personal.id)

        yield* Connections.discoverTargets(owner, work.id, "calendar")
        yield* Connections.discoverTargets(owner, personal.id, "calendar")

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

        const results = yield* Effect.all([
          Executions.invoke(owner, "alpha", invocation(first)),
          Executions.invoke(owner, "beta", invocation(shared))
        ], { concurrency: 2 })

        assert.deepStrictEqual(refreshes, ["work"])
        assert.deepStrictEqual(results.map((result) => result.data), [
          { items: [{ id: "work" }] },
          { items: [{ id: "work" }] }
        ])

        yield* Bindings.revoke(owner, shared.id, shared.revision)

        assert.include(yield* Effect.flip(Executions.invoke(owner, "beta", invocation(shared))), { reason: "Denied" })
        assert.include(yield* Effect.flip(Executions.invoke(owner, "beta", invocation(first))), { reason: "Denied" })

        const input = { summary: "Planning", start: "2027-01-02T08:00:00Z", end: "2027-01-02T09:00:00Z" }
        const request = { ...invocation(first, create), input }
        const pending = yield* Executions.invoke(owner, "alpha", request)
        const { id, digest } = pending.receipt

        assert.strictEqual(pending.receipt.state, "pending")
        assert.deepStrictEqual(writes, [])
        assert.deepStrictEqual((yield* review(owner, id)).request, request)

        const approve = Executions.decide(owner, id, { action: "approve", digest })

        yield* approve

        assert.include(yield* Effect.flip(approve), { reason: "Conflict" })
        assert.include(yield* Effect.flip(review(owner, id)), { reason: "Missing" })

        const changed = { ...request, input: { ...input, summary: "Different" } }

        assert.include(yield* Effect.flip(Executions.invoke(owner, "alpha", changed)), { reason: "Conflict" })

        const resume = Executions.invoke(owner, "alpha", request)
        const completed = yield* resume
        const replay = yield* resume

        assert.strictEqual(completed.receipt.id, id)
        assert.strictEqual(replay.receipt.state, "completed")
        assert.deepStrictEqual(writes, ["work"])

        const sync = yield* Sync.create(owner, "alpha", { ...invocation(first), interval: 60000 })
        const snapshot = Sync.snapshot(owner, "alpha", sync.id)

        yield* Sync.tick(owner.apps)

        assert.deepStrictEqual(yield* snapshot, [])

        yield* Sync.tick(owner.apps)

        assert.deepStrictEqual(yield* snapshot, [{ items: [{ id: "work" }] }, { items: [{ id: "work-2" }] }])

        const waiting = yield* Executions.invoke(owner, "alpha", { ...request, key: randomUUID() })
        const disconnected = yield* Connections.disconnect(owner, work.id)
        const stale = Executions.decide(owner, waiting.receipt.id, {
          action: "approve",
          digest: waiting.receipt.digest
        })

        assert.strictEqual(disconnected.revocation, "confirmed")
        assert.include(yield* Effect.flip(stale), { reason: "Denied" })
        assert.include(yield* Effect.flip(snapshot), { reason: "Denied" })
        assert.include(yield* Effect.flip(Executions.invoke(owner, "alpha", invocation(first))), { reason: "Denied" })

        const other = yield* Executions.invoke(owner, "alpha", invocation(second))

        assert.deepStrictEqual(other.data, { items: [{ id: "personal" }] })

        failures.reducedScope = true

        yield* TestClock.adjust("1 hour")

        const reduced = yield* Executions.invoke(owner, "alpha", invocation(second))

        assert.strictEqual(reduced.receipt.reason, "Reauthorize")
        assert.include(yield* Effect.flip(Executions.invoke(owner, "alpha", invocation(second))), { reason: "Denied" })
        assert.deepStrictEqual(writes, ["work"])
      }).pipe(Effect.provide([services, runtime]))
    }))

  it.effect("pins PostHog reports to discovered projects and stops calls after a rate limit or revoked key", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, key, origin, services, reports, failures } = yield* providerReceiver(callback)

      yield* Effect.gen(function*() {
        const account = yield* Connections.connectToken(owner, { origin, key: Redacted.make(key), label: "Metrics" })

        yield* Connections.discoverTargets(owner, account.id, "project")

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

        const report = (slot: Slot) => Executions.invoke(owner, "alpha", invocation(slot, summary))
        const override = Executions.invoke(owner, "alpha", { ...invocation(first, summary), input: { project: "22" } })

        assert.include(yield* Effect.flip(bind("33")), { reason: "Missing" })
        assert.include(yield* Effect.flip(override), { reason: "Invalid" })
        assert.deepStrictEqual((yield* report(first)).data, { results: ["11"] })
        assert.deepStrictEqual((yield* report(second)).data, { results: ["22"] })

        failures.reportStatus = 429

        assert.strictEqual((yield* report(first)).receipt.reason, "Limited")
        assert.include(yield* Effect.flip(report(second)), { reason: "Limited" })

        failures.reportStatus = 401

        yield* TestClock.adjust("61 seconds")

        const sent = yield* Deferred.make<(response: Response) => void>()
        const delayedFetch: typeof fetch = () =>
          new Promise<Response>((resolve) => {
            Deferred.doneUnsafe(sent, Effect.succeed(resolve))
          })
        const delayed = yield* Effect.forkChild(
          report(first).pipe(Effect.provideService(FetchHttpClient.Fetch, delayedFetch))
        )

        const reply = yield* Deferred.await(sent)

        assert.strictEqual((yield* report(second)).receipt.reason, "Unauthorized")
        assert.include(yield* Effect.flip(report(first)), { reason: "Denied" })
        assert.deepStrictEqual(reports, ["11", "22", "11", "22"])

        const replacement = yield* Connections.connectToken(owner, {
          origin,
          label: "Metrics",
          key: Redacted.make(key),
          reconnect: account.id
        })

        reply(new Response(null, { status: 401 }))

        assert.strictEqual((yield* Fiber.join(delayed)).receipt.reason, "Unauthorized")
        assert.deepStrictEqual((yield* Connections.list(owner.owner, account.id))[0], replacement)
      }).pipe(Effect.provide([services, runtime]))
    }))
})
