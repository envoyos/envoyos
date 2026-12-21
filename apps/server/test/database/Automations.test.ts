import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Clock, Deferred, Effect, Fiber } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import { tick } from "../../src/modules/events/Automations.ts"
import { publishInstalled } from "../../src/modules/events/Publish.ts"
import { change, overview } from "../../src/modules/events/Rules.ts"
import { receiver } from "../fixtures/Model.ts"
import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Installed events", (it) => {
  it.effect("deduplicates publication, expires approvals, caps starts and fences stale grants", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { services, actor } = yield* receiver
      yield* TestClock.setTime(Date.UTC(2026, 11, 19, 9))
      yield* Effect.gen(function*() {
        const db = yield* Database
        const id = actor.owner
        yield* db.insert(owner).values({ id })
        const grants = ["events.publish"]
        const [app] = yield* db.insert(installations).values({
          id: InstallationId.make(randomUUID()),
          slug: "journal",
          origin: "https://journal.example.org",
          publisher: "test",
          digest: randomUUID(),
          credential: randomUUID(),
          grants,
          healthy: true,
          status: "active",
          revision: 1,
          release: {
            version: "1.0.0",
            manifestDigest: "test",
            image: "test",
            apiMajor: 1,
            schema: { min: 1, max: 1 },
            features: ["postgres"],
            manifest: {
              id: "journal",
              name: "Journal",
              description: "Journal",
              version: "1.0.0",
              format: 1,
              capabilities: { required: grants, optional: [] },
              events: [{ name: "entry.created", version: 1, resource: "entry", fields: ["title"] }]
            }
          }
        }).returning()
        const definition = {
          source: app.id,
          topic: "journal.entry.created",
          version: 1,
          name: "Notify",
          daily: 3,
          maxCost: 0,
          steps: [{ _tag: "approval", minutes: 1 }, { _tag: "notify", title: "Created" }]
        } as const
        const save = change(id, { _tag: "save", revision: 0, definition })
        yield* change(id, {
          _tag: "preview",
          definition: { ...definition, filter: { field: "event.secret", equals: "x" } }
        }).pipe(expectFailure({ _tag: "EventError", reason: "Invalid" }))
        const saved = yield* save
        if (!("id" in saved)) return assert.fail("Expected a saved rule")

        // Only resuming makes held executions due, so only resuming wakes the task.
        const pause = (paused: boolean) => change(id, { _tag: "pause", id: saved.id, revision: 1, paused })
        assert.notInclude(yield* wakes(pause(true)), "automations")
        assert.include(yield* wakes(pause(false)), "automations")

        const publish = (key = randomUUID(), fields: Record<string, string> = { title: "first" }) =>
          publishInstalled(actor, app, "entry.created", {
            key,
            id: "entry",
            version: 1,
            revision: 1,
            name: "entry.created",
            fields
          })
        // Commit a newer event while the earlier trigger is still invisible to the dispatcher.
        const inserted = yield* Deferred.make<void>()
        const release = yield* Deferred.make<void>()
        const earlier = yield* db.transaction((tx) => Effect.gen(function*() {
          const pending = yield* publishInstalled(actor, app, "entry.created", {
            key: randomUUID(),
            id: "earlier",
            version: 1,
            revision: 1,
            name: "entry.created",
            fields: {}
          }, tx)
          yield* Deferred.succeed(inserted, undefined)
          yield* Deferred.await(release)
          return pending
        })).pipe(Effect.forkChild)
        yield* Deferred.await(inserted)
        const key = randomUUID()
        const event = yield* publish(key)
        assert.equal(yield* publish(key), event)
        yield* publish(key, { title: "other" }).pipe(expectFailure({ _tag: "ServiceError", reason: "Conflict" }))
        yield* publish(randomUUID(), { secret: "private" }).pipe(
          expectFailure({ _tag: "ServiceError", reason: "Denied" })
        )
        const find = (event: string) =>
          overview(id).pipe(Effect.map(({ recent }) => recent.find((r) => r.event === event)!))
        yield* TestClock.setTime(Math.max(yield* Clock.currentTimeMillis, (yield* find(event)).due) + 2000)
        yield* tick
        const first = yield* find(event)
        assert.equal(first.state, "approval")
        const approve = (run: string) => change(id, { _tag: "decide", id: run, step: 0, approve: true })
        yield* approve(first.id)
        yield* tick
        assert.equal((yield* find(event)).state, "completed")
        yield* Deferred.succeed(release, undefined)
        const second = yield* Fiber.join(earlier)
        yield* tick
        yield* approve((yield* find(second)).id)
        yield* TestClock.adjust("61 seconds")
        yield* tick
        assert.equal((yield* find(second)).state, "expired")
        const third = yield* publish()
        yield* tick
        yield* approve((yield* find(third)).id)
        const fourth = yield* publish()
        yield* db.update(installations).set({ revision: 2, grants: [] }).where(eq(installations.id, app.id))
        yield* publish().pipe(expectFailure({ _tag: "ServiceError", reason: "Denied" }))
        yield* tick
        assert.equal((yield* find(third)).state, "denied")
        assert.equal((yield* find(fourth)).state, "limited")
      }).pipe(Effect.provide([runtime, services, FetchHttpClient.layer, NodeServices.layer]))
    }))
})
