import { assert, it } from "@effect/vitest"
import { Effect, Fiber } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { MigrationError } from "../src/Database.ts"
import { probe, reach } from "../src/Readiness.ts"

it.effect("shares concurrent checks, expires success, cancels a blocked read and recovers", () =>
  Effect.gen(function*() {
    let reads = 0
    let cancelled = false
    const read = Effect.suspend(() => {
      reads++
      return reads === 2
        ? Effect.never.pipe(Effect.onInterrupt(() =>
          Effect.sync(() => {
            cancelled = true
          })
        ))
        : Effect.void
    })
    const check = yield* probe(
      read,
      Effect.succeed({ used: 5, max: 5, pending: 2 }),
      5,
      Effect.succeed(true),
      true,
      Effect.succeed(47)
    )
    const samples = yield* Effect.all([check, check, check], { concurrency: "unbounded" })
    assert.equal(reads, 1)
    assert.isTrue(samples[0].ready)
    assert.equal(samples[0].poolPending, 2)
    assert.equal(samples[0].poolCheckoutMs, 47)
    yield* TestClock.adjust("2100 millis")
    const stalled = yield* Effect.forkChild(check)
    yield* TestClock.adjust("1300 millis")
    const failure = yield* Fiber.join(stalled)
    assert.isTrue(cancelled)
    assert.isFalse(failure.ready)
    assert.equal(failure.database, "saturated")
    assert.equal(failure.lastSuccess, samples[0].sampledAt)
    yield* TestClock.adjust("2100 millis")
    assert.isTrue((yield* check).ready)
  }))

it.effect("requires a matching journal, the signed minimum and only required issuers", () => Effect.gen(function*() {
  const stats = Effect.succeed({ used: 1, max: 5 })
  const offline = Effect.succeed(false)
  const optional = yield* probe(Effect.void, stats, 5, offline, false)
  assert.isTrue((yield* optional).ready)
  assert.equal((yield* optional).issuer, "unavailable")
  assert.isFalse((yield* (yield* probe(Effect.void, stats, 5, offline, true))).ready)
  assert.equal((yield* (yield* probe(Effect.void, stats, 6, undefined, false))).database, "undersized")
  const mismatch = yield* probe(Effect.fail(new MigrationError({ reason: "Divergent" })), stats, 5, undefined, false)
  assert.equal((yield* mismatch).database, "migration")
  assert.isNull((yield* mismatch).lastSuccess)
}))

it.effect("reports an issuer that answers 503 as unavailable", () =>
  Effect.gen(function*() {
    const urls: Array<string> = []
    const client = HttpClient.make((request) => {
      urls.push(request.url)
      return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 503 })))
    })
    const check = yield* probe(
      Effect.void,
      Effect.succeed({ used: 1, max: 5 }),
      5,
      reach(client, "https://api.example.org"),
      true
    )
    const status = yield* check

    assert.deepStrictEqual(urls, ["https://api.example.org/health/ready"])
    assert.strictEqual(status.issuer, "unavailable")
    assert.isFalse(status.ready)
  }))
