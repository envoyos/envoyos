import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import type { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { disconnect as disconnectConnection } from "@envoyos/integrations/connections/Disconnect"
import * as Sync from "@envoyos/integrations/Sync"
import { expectFailure } from "@envoyos/testing/Failures"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"

import { invocation, type Receiver, withProviders } from "../fixtures/ConnectedAccounts.ts"
import { calendarAccount, calendars } from "../fixtures/GoogleCalendar.ts"
import { outsideTransaction } from "../fixtures/Isolation.ts"
import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

// Subscribes alpha's work binding to a sync that pages every minute.
const calendarSync = Effect.fnUntraced(function*(receiver: Receiver) {
  const accounts = yield* calendars(receiver)
  const sync = yield* Sync.create(receiver.owner, "alpha", { ...invocation(accounts.first), interval: 60000 })

  return { ...accounts, sync, snapshot: Sync.snapshot(receiver.owner, "alpha", sync.id) }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Integration syncs", (it) => {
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
})
