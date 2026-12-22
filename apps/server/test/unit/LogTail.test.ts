/**
 * Tests log paging for the telemetry tail: each entry prints once and a possible gap is reported.
 */
import { assert, it } from "@effect/vitest"
import { record } from "@envoyos/telemetry/Records"

import { logPage } from "../../src/TelemetryOperator.ts"

it("prints new log entries at the cursor timestamp once, including identical occurrences", () => {
  const first = record({ at: 10, operation: "First" })
  const second = record({ at: 10, operation: "Second" })
  const next = record({ at: 11, operation: "Next" })

  const initial = logPage([first])
  const overlap = logPage([second, first, first], initial.cursor)
  const partial = logPage([first], overlap.cursor)
  const repeated = logPage([next, first, second, first], partial.cursor)

  assert.deepStrictEqual(initial.lines, [JSON.stringify(first)])
  assert.deepStrictEqual(overlap.lines, [JSON.stringify(first), JSON.stringify(second)])
  assert.deepStrictEqual(partial.lines, [])
  assert.deepStrictEqual(repeated.lines, [JSON.stringify(next)])
  assert.isFalse(repeated.gap)
})

it("warns when a full log page can hide entries and stays quiet for an unchanged page", () => {
  const rows = Array.from({ length: 100 }, (_, index) => record({ at: 100 - index }))
  const initial = logPage([record({ at: 0 })])
  const burst = logPage(rows, initial.cursor)

  assert.isFalse(logPage(rows).gap)
  assert.isTrue(burst.gap)
  assert.isFalse(logPage(rows, burst.cursor).gap)
  assert.isFalse(logPage(rows, logPage([rows[50]]).cursor).gap)
})
