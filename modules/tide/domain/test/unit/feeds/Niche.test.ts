import { assert, describe, it } from "@effect/vitest"
import { nicheOf } from "@envoyos/tide-domain/feeds/Niche"

describe("nicheOf", () => {
  it.each(
    [
      [15, 15, { posts: 15, onTopic: 15, share: 1, level: "pure" }],
      [14, 15, { posts: 15, onTopic: 14, share: 14 / 15, level: "pure" }],
      [12, 15, { posts: 15, onTopic: 12, share: 0.8, level: "strong" }],
      [9, 12, { posts: 12, onTopic: 9, share: 0.75, level: "strong" }],
      [8, 15, { posts: 15, onTopic: 8, share: 8 / 15, level: "focused" }],
      [5, 10, { posts: 10, onTopic: 5, share: 0.5, level: "focused" }],
      [7, 15, { posts: 15, onTopic: 7, share: 7 / 15, level: "scattered" }]
    ] as const
  )("%i of %i on topic", (onTopic, posts, expected) => {
    const latest = Array.from({ length: posts }, (_, index) => index < onTopic)

    assert.deepStrictEqual(nicheOf(latest), expected)
  })

  it("more than 15 posts: only the latest 15 count", () => {
    const latest = [...Array(15).fill(true), ...Array(10).fill(false)]

    assert.deepStrictEqual(nicheOf(latest), { posts: 15, onTopic: 15, share: 1, level: "pure" })
  })

  it("no posts: no share and no level", () => {
    assert.deepStrictEqual(nicheOf([]), { posts: 0, onTopic: 0, share: null, level: null })
  })
})
