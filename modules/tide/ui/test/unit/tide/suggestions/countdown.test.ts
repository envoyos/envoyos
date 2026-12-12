import { assert, describe, it } from "@effect/vitest"

import { countdownOf } from "../../../../src/tide/suggestions/countdown.tsx"

// A post at 10:00: its window closes at 12:00, its suggestion expires at 10:00 the next day.
const CLOSES = Date.parse("2026-12-12T12:00:00Z")
const EXPIRES = Date.parse("2026-12-13T10:00:00Z")

describe("countdownOf", () => {
  it.each(
    [
      ["counts to the close an hour after the post", "2026-12-12T11:00:00Z", { phase: "open", until: CLOSES }],
      ["turns quiet 15 minutes before the close", "2026-12-12T11:45:00Z", { phase: "closing", until: CLOSES }],
      ["is still open 15 minutes and a second before", "2026-12-12T11:44:59Z", { phase: "open", until: CLOSES }],
      ["counts to the expiry once closed", "2026-12-12T12:00:00Z", { phase: "closed", until: EXPIRES }],
      ["is expired at the expiry", "2026-12-13T10:00:00Z", { phase: "expired", until: null }]
    ] as const
  )("%s", (_, at, expected) => {
    assert.deepStrictEqual(countdownOf(Date.parse(at), CLOSES, EXPIRES), expected)
  })
})
