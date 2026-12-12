import { assert, it } from "@effect/vitest"
import { due, preview, type Rule } from "@envoyos/workflows/scheduling/Recurrence"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"

it.effect("skips a nonexistent time and fires only the first repeated wall time", () =>
  Effect.gen(function*() {
    const cron = (expression: string): Rule => ({ kind: "cron", expression, timezone: "America/New_York" })

    yield* TestClock.setTime(Date.parse("2026-03-07T08:00Z"))
    const spring = yield* preview(cron("30 2 * * *"), yield* Clock.currentTimeMillis)
    assert.strictEqual(spring[0], Date.parse("2026-03-09T06:30Z"))

    yield* TestClock.setTime(Date.parse("2026-10-31T06:00Z"))
    const autumn = yield* preview(cron("30 1 * * *"), yield* Clock.currentTimeMillis)
    assert.deepStrictEqual(autumn.slice(0, 2), [Date.parse("2026-11-01T05:30Z"), Date.parse("2026-11-02T06:30Z")])

    const impossible = yield* Effect.flip(preview(cron("0 0 31 2 *"), yield* Clock.currentTimeMillis))
    assert.strictEqual(impossible.reason, "Invalid")
  }))

it.effect("bounds catch-up without shifting the interval or repeating a delayed run", () =>
  Effect.gen(function*() {
    const interval = { rule: { kind: "interval", everyMs: 60000 }, catchUpLimit: 2 } as const
    const times = (misfire: "skip" | "catch_up_once" | "catch_up_all") => due({ ...interval, misfire }, 1000, 210000)
    assert.deepStrictEqual(yield* times("skip"), { times: [], nextAt: 241000 })
    assert.deepStrictEqual(yield* times("catch_up_once"), { times: [1000], nextAt: 241000 })
    assert.deepStrictEqual(yield* times("catch_up_all"), { times: [1000, 61000], nextAt: 241000 })

    const delayed = { rule: { kind: "once", at: 5000 }, misfire: "catch_up_once", catchUpLimit: 1 } as const
    assert.deepStrictEqual(yield* due(delayed, 5000, 8000), { times: [5000], nextAt: null })
  }))
