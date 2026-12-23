import { assert, describe, it } from "@effect/vitest"

import { statusKindOf, toneOf } from "../src/status.tsx"

describe("statusKindOf", () => {
  it("maps only exact known states", () => {
    const table = [
      ["cancelling", "waiting"],
      ["timed_out", "failed"],
      ["Timed out", "failed"],
      ["running", "running"],
      ["completed", "success"],
      ["reconciling", "warning"],
      ["in-progress", "progress"],
      ["canceled", "canceled"],
      ["Cancelled", "canceled"],
      ["offline", "offline"],
      ["highway", "neutral"],
      ["unavailable", "neutral"]
    ] as const

    assert.deepStrictEqual(
      table.map(([value]) => [value, statusKindOf(value)]),
      table.map((row) => [...row])
    )
  })
})

describe("toneOf", () => {
  it("gives presence the badge tones of the states they mirror", () => {
    assert.deepStrictEqual(
      [toneOf("online"), toneOf("away"), toneOf("offline")],
      [toneOf("success"), toneOf("waiting"), toneOf("neutral")]
    )
  })
})
