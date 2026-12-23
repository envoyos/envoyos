import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { Wakeups } from "@envoyos/database/Wakeups"
import { credential } from "@envoyos/integrations/Access"
import { connectOAuth } from "@envoyos/integrations/connections/OAuth"
import * as Invoke from "@envoyos/integrations/executions/Invoke"
import * as OAuth from "@envoyos/integrations/providers/OAuth"
import { bindings, connections } from "@envoyos/integrations/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Clock, Deferred, Effect, Fiber, Layer, Queue, Redacted } from "effect"
import { TestClock } from "effect/testing"

import { callback, get, invocation, list, type Receiver, withProviders } from "../fixtures/ConnectedAccounts.ts"
import { calendarAccount, calendars } from "../fixtures/GoogleCalendar.ts"
import { providerReceiver } from "../fixtures/IntegrationProviders.ts"
import { Postgres } from "../setup/Postgres.ts"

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

layer(Postgres.layer, { timeout: "90 seconds" })("OAuth token refresh", (it) => {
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

  it.effect("refreshes a built-in OAuth token the provider rejects early and retries the read", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { slot } = yield* calendarAccount(receiver)

        receiver.failures.expireCalendar = true
        const read = yield* Invoke.invoke(receiver.owner, "alpha", invocation(slot))

        assert.strictEqual(read.receipt.state, "completed")
        assert.lengthOf(receiver.refreshes, 1)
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
})
