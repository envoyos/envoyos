import { assert, it } from "@effect/vitest"
import { AccessDenied } from "@envoyos/sdk/Access"
import { InstallationId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { Effect, Fiber, Stream } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import * as Cache from "../src/Cache.ts"
import { InstalledSession } from "../src/Installed.ts"
import * as Live from "../src/Live.ts"

it.effect("isolates matching IDs, recovers a missing cursor and closes on revocation", () =>
  Effect.gen(function*() {
    const installation = InstallationId.make(randomUUID())
    const operation = "notes.read"
    const topic = "note.updated"
    const live = Live.make({ id: "notes", events: [{ name: topic, resource: "note", version: 1, fields: [] }] })
    const resource = { app: "notes", id: "same", kind: "note", revision: 1 }
    const cache = Cache.make<string>({ id: "notes" })
    let revoked = false
    let checks = 0
    const guests = { a: PrincipalId.make(randomUUID()), b: PrincipalId.make(randomUUID()) }
    const session = (id: keyof typeof guests): typeof InstalledSession.Service => ({
      installation,
      name: "Notes",
      actor: { id: guests[id], kind: "guest", fresh: false },
      revision: 1,
      csrf: "proof",
      invoke: () => Effect.die("unexpected provider call"),
      check: () => Effect.sync(() => {
        checks++
        return { decision: revoked && id === "a" ? "deny" as const : "allow" as const, reason: "test", source: "test" }
      })
    })
    const read = (actor: keyof typeof guests, kind: string, value: string, app = "notes") =>
      cache.read(
        { resource: { ...resource, app, kind }, operation, variant: "title" },
        Effect.void,
        Effect.succeed(value)
      )
        .pipe(Effect.provideService(InstalledSession, session(actor)))

    assert.equal(yield* read("a", "note", "A"), "A")
    assert.equal(yield* read("b", "note", "B"), "B")
    assert.equal(yield* read("a", "folder", "C"), "C")
    assert.instanceOf(yield* Effect.flip(read("a", "note", "foreign", "tasks")), AccessDenied)
    yield* cache.invalidate(resource)
    assert.equal((yield* cache.stats).size, 1)
    assert.equal(yield* read("a", "folder", "unrelated"), "C")
    assert.equal(yield* read("a", "note", "Updated"), "Updated")

    // A load that races an invalidation returns its value, and the next read loads again.
    const summary = (load: Effect.Effect<string>) =>
      cache.read({ resource, operation, variant: "summary" }, Effect.void, load).pipe(
        Effect.provideService(InstalledSession, session("b"))
      )
    assert.equal(yield* summary(cache.invalidate(resource).pipe(Effect.as("withdrawn"))), "withdrawn")
    assert.equal(yield* summary(Effect.succeed("reloaded")), "reloaded")

    const foreign = yield* live.subscribe({ ...resource, app: "tasks" }, operation, Effect.die("foreign read")).pipe(
      Stream.runCollect,
      Effect.provideService(InstalledSession, session("a"))
    )
    assert.deepStrictEqual(foreign, [{ revoked: true }])
    assert.instanceOf(yield* Effect.flip(live.publish({ ...resource, app: "tasks" }, topic)), AccessDenied)

    // An idle subscription with no wake-up checks access and reads the revision once on open, then once a minute.
    let allowed = true
    let reads = 0
    checks = 0
    const idle = yield* live.subscribe(
      resource,
      operation,
      Effect.sync(() => {
        reads++
        return allowed ? 1 : null
      }),
      1
    ).pipe(
      Stream.runCollect,
      Effect.provideService(InstalledSession, session("b")),
      Effect.forkChild
    )
    yield* TestClock.adjust("59 seconds")
    assert.deepStrictEqual({ reads, checks }, { reads: 1, checks: 1 })
    allowed = false
    yield* TestClock.adjust("1 second")
    assert.deepStrictEqual(yield* Fiber.join(idle), [{ revoked: true }])
    assert.deepStrictEqual({ reads, checks }, { reads: 2, checks: 2 })

    let revision = 3
    const received: Array<unknown> = []
    yield* live.subscribe(resource, operation, Effect.sync(() => revision), 1).pipe(
      Stream.runForEach((message) => Effect.gen(function*() {
        received.push(message)
        if ("revoked" in message) return
        if (received.length === 2) revoked = true
        revision++
        yield* live.publish({ ...resource, revision }, topic)
      })),
      Effect.provideService(InstalledSession, session("a"))
    )

    assert.deepStrictEqual(received, [
      { refresh: true },
      { app: "notes", resource: "note", id: "same", revision: 4, name: topic },
      { revoked: true }
    ])
    assert.instanceOf(yield* Effect.flip(read("a", "note", "forbidden")), AccessDenied)
    assert.equal(yield* read("b", "note", "B2"), "B2")
  }))
