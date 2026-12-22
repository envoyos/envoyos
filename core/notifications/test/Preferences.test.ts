/**
 * How saved notification rules choose the delivery channels for a notification.
 */
import { assert, it } from "@effect/vitest"
import { OwnerId } from "@envoyos/sdk/Identifiers"

import { choose } from "../src/Preferences.ts"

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
