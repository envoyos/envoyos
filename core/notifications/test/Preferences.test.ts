/**
 * How saved notification rules choose the delivery channels for a notification, and when a delivery is due.
 */
import { assert, it } from "@effect/vitest"
import { OwnerId } from "@envoyos/sdk/Identifiers"

import { choose, due } from "../src/Preferences.ts"

const owner = OwnerId.make("00000000-0000-4000-8000-000000000001")

const notification = {
  app: "journal",
  category: "review",
  title: "Review",
  summary: "One entry waits",
  urgency: "normal",
  dedupe: "entry"
} as const

// Each saved rule names its scope in the timezone, so the chosen rule is easy to read.
const rule = (app: string, category: string) => ({
  owner,
  app,
  category,
  rule: { channels: ["email" as const], timezone: app + "+" + category, urgentBypass: false }
})

it.each(
  [
    {
      name: "app and category over every other scope",
      rows: [rule("*", "*"), rule("*", "review"), rule("journal", "*"), rule("journal", "review")],
      timezone: "journal+review"
    },
    {
      name: "app over category and the owner default",
      rows: [rule("*", "*"), rule("*", "review"), rule("journal", "*"), rule("journal", "other")],
      timezone: "journal+*"
    },
    {
      name: "category over the owner default",
      rows: [rule("*", "*"), rule("*", "review"), rule("tasks", "*"), rule("tasks", "review")],
      timezone: "*+review"
    },
    {
      name: "the owner default when nothing narrower matches",
      rows: [rule("*", "*"), rule("*", "other"), rule("tasks", "review")],
      timezone: "*+*"
    }
  ] as const
)("chooses $name", ({ rows, timezone }) => {
  assert.strictEqual(choose(rows, notification).timezone, timezone)
})

it("turns every channel off without a saved rule", () => {
  assert.deepEqual(choose([], notification), { channels: [], timezone: "UTC", urgentBypass: false })
})

const at = (iso: string) => Date.parse(iso)

const utc = { channels: ["email" as const], timezone: "UTC", urgentBypass: false }

// 23 December 2026 is a Wednesday.
it.each([
  {
    name: "a weekly digest on a weekday later this week",
    rule: { ...utc, digest: { weekday: 5, minute: 540 } },
    created: "2026-12-23T10:00Z",
    expected: "2026-12-25T09:00Z"
  },
  {
    name: "a weekly digest whose time passed today, a week later",
    rule: { ...utc, digest: { weekday: 3, minute: 540 } },
    created: "2026-12-23T10:00Z",
    expected: "2026-12-30T09:00Z"
  },
  {
    name: "a daily digest whose time passed today, tomorrow",
    rule: { ...utc, digest: { minute: 540 } },
    created: "2026-12-23T10:00Z",
    expected: "2026-12-24T09:00Z"
  },
  {
    name: "a quiet window across midnight, before midnight, at its end the next morning",
    rule: { ...utc, quiet: { start: 1320, end: 420 } },
    created: "2026-12-23T23:30Z",
    expected: "2026-12-24T07:00Z"
  },
  {
    name: "a quiet window across midnight, after midnight, at its end that morning",
    rule: { ...utc, quiet: { start: 1320, end: 420 } },
    created: "2026-12-24T02:00Z",
    expected: "2026-12-24T07:00Z"
  },
  {
    name: "a digest time that falls in the spring-forward gap, at the same time after the clocks change",
    rule: { ...utc, timezone: "America/New_York", digest: { minute: 150 } },
    created: "2027-03-14T05:00Z",
    expected: "2027-03-14T07:30Z"
  }
])("delivers $name", ({ rule, created, expected }) => {
  assert.strictEqual(due(rule, "email", "normal", at(created), at(created)), at(expected))
})

it("lets an urgent alert through quiet hours only when the rule allows it", () => {
  const quiet = { ...utc, quiet: { start: 1320, end: 420 } }
  const now = at("2026-12-23T23:30Z")

  assert.strictEqual(due({ ...quiet, urgentBypass: true }, "email", "urgent", now, now), now)
  assert.strictEqual(due(quiet, "email", "urgent", now, now), at("2026-12-24T07:00Z"))
  assert.strictEqual(due({ ...quiet, urgentBypass: true }, "email", "high", now, now), at("2026-12-24T07:00Z"))
})

it("mutes a channel the rule leaves out", () => {
  assert.isNull(due(utc, "push", "urgent", 0, 0))
})
