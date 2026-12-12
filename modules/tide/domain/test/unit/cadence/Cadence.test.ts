import { assert, describe, it } from "@effect/vitest"
import { maxNewSuggestionsOf, progressLine, progressOf } from "@envoyos/tide-domain/cadence/Cadence"

describe("maxNewSuggestionsOf", () => {
  it.each(
    [
      [
        "a full cadence: two days of its originals, replies not counted",
        { posts: 3, replies: 15, threads: 2, long: 4 },
        0,
        7
      ],
      ["a full cadence, 2 originals waiting", { posts: 3, replies: 15, threads: 2, long: 4 }, 2, 5],
      ["replies only: none", { posts: 0, replies: 15, threads: 0, long: 0 }, 0, 0],
      ["no cadence: 6", null, 0, 6],
      ["no cadence, 4 waiting: 2", null, 4, 2],
      ["open originals above the budget: 0", { posts: 1, replies: 1, threads: 0, long: 0 }, 9, 0]
    ] as const
  )("%s", (_name, cadence, open, expected) => {
    assert.strictEqual(maxNewSuggestionsOf(cadence, open), expected)
  })
})

describe("progressOf and progressLine", () => {
  it("counts the day's posts and replies, the week's threads and the month's long pieces in words", () => {
    const progress = progressOf(
      { posts: 3, replies: 15, threads: 2, long: 1 },
      { posts: 2, replies: 9, threadsThisWeek: 1, longThisMonth: 0 }
    )

    assert.strictEqual(
      progressLine("x", progress),
      "@x: 2 of 3 posts, 9 of 15 replies, 1 of 2 threads this week, 0 of 1 long piece this month"
    )
  })
})
