/**
 * How calendar windows are resolved and proposed reservations are assessed against a balance.
 */
import { assert, it } from "@effect/vitest"

import { assess, calendar } from "../src/Policy.ts"

it.each(
  [
    {
      name: "a day from midnight to the next midnight",
      period: "day",
      now: Date.parse("2026-12-19T15:30:00.000Z"),
      start: "2026-12-19T00:00:00.000Z",
      resetsAt: "2026-12-20T00:00:00.000Z"
    },
    {
      name: "the 31st into the next year",
      period: "day",
      now: Date.parse("2026-12-31T23:59:59.999Z"),
      start: "2026-12-31T00:00:00.000Z",
      resetsAt: "2027-01-01T00:00:00.000Z"
    },
    {
      name: "a Saturday in the week that began on Monday",
      period: "week",
      now: Date.parse("2026-12-19T15:30:00.000Z"),
      start: "2026-12-14T00:00:00.000Z",
      resetsAt: "2026-12-21T00:00:00.000Z"
    },
    {
      name: "a Sunday as the last day of its week",
      period: "week",
      now: Date.parse("2026-12-20T23:59:59.999Z"),
      start: "2026-12-14T00:00:00.000Z",
      resetsAt: "2026-12-21T00:00:00.000Z"
    },
    {
      name: "Monday midnight as the start of a new week",
      period: "week",
      now: Date.parse("2026-12-21T00:00:00.000Z"),
      start: "2026-12-21T00:00:00.000Z",
      resetsAt: "2026-12-28T00:00:00.000Z"
    },
    {
      name: "a week that spans the new year",
      period: "week",
      now: Date.parse("2027-01-01T12:00:00.000Z"),
      start: "2026-12-28T00:00:00.000Z",
      resetsAt: "2027-01-04T00:00:00.000Z"
    },
    {
      name: "December into January",
      period: "month",
      now: Date.parse("2026-12-31T23:59:59.999Z"),
      start: "2026-12-01T00:00:00.000Z",
      resetsAt: "2027-01-01T00:00:00.000Z"
    },
    {
      name: "the 31st of a month followed by a shorter one",
      period: "month",
      now: Date.parse("2027-01-31T12:00:00.000Z"),
      start: "2027-01-01T00:00:00.000Z",
      resetsAt: "2027-02-01T00:00:00.000Z"
    }
  ] as const
)("resolves $name", ({ period, now, start, resetsAt }) => {
  assert.deepEqual(calendar(period, now), { start: Date.parse(start), resetsAt: Date.parse(resetsAt) })
})

const balance = {
  scope: "installation:journal",
  unit: "requests",
  enforcement: "enforced",
  limit: 100,
  settled: 40,
  held: 10,
  unresolved: 0,
  resetsAt: null
} as const

it.each(
  [
    {
      name: "stays quiet below the limit by default",
      balance,
      requested: 49,
      expected: { projected: 99, remaining: 50, exceeded: false, blocked: false, warning: false }
    },
    {
      name: "warns on reaching the limit by default",
      balance,
      requested: 50,
      expected: { projected: 100, remaining: 50, exceeded: false, blocked: false, warning: true }
    },
    {
      name: "stays quiet below the notification threshold",
      balance: { ...balance, notifyAt: 80 },
      requested: 29,
      expected: { projected: 79, remaining: 50, exceeded: false, blocked: false, warning: false }
    },
    {
      name: "warns at the notification threshold",
      balance: { ...balance, notifyAt: 80 },
      requested: 30,
      expected: { projected: 80, remaining: 50, exceeded: false, blocked: false, warning: true }
    },
    {
      name: "blocks an enforced limit when exceeded",
      balance,
      requested: 51,
      expected: { projected: 101, remaining: 50, exceeded: true, blocked: true, warning: true }
    },
    {
      name: "warns without blocking an observed limit",
      balance: { ...balance, enforcement: "observed" },
      requested: 51,
      expected: { projected: 101, remaining: 50, exceeded: true, blocked: false, warning: true }
    },
    {
      name: "reports no remaining allowance once overspent",
      balance: { ...balance, settled: 120 },
      requested: 0,
      expected: { projected: 130, remaining: 0, exceeded: true, blocked: true, warning: true }
    },
    {
      name: "stays quiet for an empty request under a zero limit",
      balance: { ...balance, limit: 0, settled: 0, held: 0 },
      requested: 0,
      expected: { projected: 0, remaining: 0, exceeded: false, blocked: false, warning: false }
    },
    {
      name: "blocks and warns for any request under a zero limit",
      balance: { ...balance, limit: 0, settled: 0, held: 0 },
      requested: 1,
      expected: { projected: 1, remaining: 0, exceeded: true, blocked: true, warning: true }
    }
  ] as const
)("$name", ({ balance, requested, expected }) => {
  assert.containsSubset(assess(balance, requested), { ...balance, requested, ...expected })
})
