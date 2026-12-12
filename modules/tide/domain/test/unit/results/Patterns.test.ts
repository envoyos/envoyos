import { assert, describe, it } from "@effect/vitest"
import { lengthOf, patternsOf, type PostOutcome } from "@envoyos/tide-domain/results/Patterns"

const POST: PostOutcome = {
  format: "text",
  topics: [],
  length: 50,
  hour: 9,
  weekday: 1,
  hasLink: false,
  isReply: false,
  impressions: 100,
  engagements: 10
}

describe("patternsOf", () => {
  it("no posts: zero medians, no groups", () => {
    assert.deepStrictEqual(patternsOf([]), {
      overall: { posts: 0, medianImpressions: 0, medianEngagementRate: 0 },
      groups: []
    })
  })

  it("three alike: one group per trait, each as the account", () => {
    const { groups } = patternsOf([POST, POST, POST])

    assert.deepStrictEqual(groups.map((group) => [group.dimension, group.value, group.posts, group.lift]), [
      ["format", "text", 3, 1],
      ["length", "short", 3, 1],
      ["hour", "9", 3, 1],
      ["weekday", "1", 3, 1],
      ["link", "noLink", 3, 1],
      ["kind", "original", 3, 1]
    ])
  })

  it("a group of two: not shown", () => {
    const outcomes = [POST, POST, POST, { ...POST, format: "video" as const }, { ...POST, format: "video" as const }]

    assert.isUndefined(patternsOf(outcomes).groups.find((group) => group.value === "video"))
  })

  it("a topic doing three times the median: lift 3, first", () => {
    const outcomes = [
      ...[100, 100, 100, 100].map((impressions) => ({ ...POST, impressions })),
      ...[300, 300, 300].map((impressions) => ({ ...POST, topics: ["Effect"], impressions }))
    ]

    const [best] = patternsOf(outcomes).groups

    assert.deepStrictEqual(best, {
      dimension: "topic",
      value: "Effect",
      posts: 3,
      medianImpressions: 300,
      medianEngagementRate: 10 / 300,
      lift: 3
    })
  })

  it("an even number of posts: the median between the middle two", () => {
    const outcomes = [100, 200, 300, 400].map((impressions) => ({ ...POST, impressions }))

    assert.strictEqual(patternsOf(outcomes).overall.medianImpressions, 250)
  })

  it("a post with no impressions: an engagement rate of 0", () => {
    assert.strictEqual(patternsOf([{ ...POST, impressions: 0 }]).overall.medianEngagementRate, 0)
  })
})

describe("lengthOf", () => {
  it.each([[0, "short"], [99, "short"], [100, "medium"], [279, "medium"], [280, "long"]] as const)(
    "%i characters: %s",
    (length, expected) => {
      assert.strictEqual(lengthOf(length), expected)
    }
  )
})
