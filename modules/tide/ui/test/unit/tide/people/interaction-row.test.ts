import { assert, describe, it } from "@effect/vitest"
import { interactionSentence } from "../../../../src/tide/people/interaction-row.tsx"

describe("interactionSentence", () => {
  it.each(
    [
      ["fromThem", "liked", "They liked a post of @maya"],
      ["fromThem", "replied", "They replied to @maya"],
      ["fromThem", "reply", "They replied to @maya"],
      ["fromThem", "like", "They liked a post of @maya"],
      ["fromThem", "follow", "They followed @maya"],
      ["fromAccount", "reply", "@maya replied to them"],
      ["fromAccount", "bookmark", "@maya bookmarked their post"],
      ["fromAccount", "somethingNew", "@maya somethingNew"]
    ] as const
  )("%s %s: %s", (direction, kind, expected) => {
    assert.strictEqual(interactionSentence({ direction, kind }, "maya"), expected)
  })
})
