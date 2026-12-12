import { assert, describe, it } from "@effect/vitest"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import { byTagOf, type TaggedOutcome } from "@envoyos/tide-domain/results/ByTag"

const post = (
  id: string,
  hook: string,
  impressions: number,
  fields: Partial<TaggedOutcome> = {}
): TaggedOutcome => ({
  postId: id as XPostId,
  kind: "original",
  tags: { hook, format: "take", topics: ["effect"], length: "short" },
  repurposed: false,
  impressions,
  engagements: impressions / 10,
  follows: 0,
  ...fields
})

describe("byTagOf", () => {
  it.each(
    [
      [
        "marks a value with 2 posts as too few",
        [post("1", "question", 100), post("2", "question", 100), post("3", "claim", 100)],
        { value: "question", posts: 2, tooFew: true, medianRelativeImpressions: null, shareAboveMedian: null }
      ],
      [
        "shows a value with 3 posts against the median",
        [post("1", "question", 200), post("2", "question", 200), post("3", "question", 400), post("4", "claim", 100)],
        { value: "question", posts: 3, tooFew: false, medianRelativeImpressions: 1, shareAboveMedian: 1 / 3 }
      ],
      [
        "compares replies with replies",
        [
          post("1", "question", 30, { kind: "reply" }),
          post("2", "question", 30, { kind: "reply" }),
          post("3", "question", 30, { kind: "reply" }),
          post("4", "claim", 3000)
        ],
        { value: "question", posts: 3, tooFew: false, medianRelativeImpressions: 1, shareAboveMedian: 0 }
      ]
    ] as const
  )("%s", (_name, outcomes, expected) => {
    const stat = byTagOf(outcomes).stats.find((each) => each.dimension === "hook" && each.value === expected.value)

    assert.deepStrictEqual(
      {
        value: stat?.value,
        posts: stat?.posts,
        tooFew: stat?.tooFew,
        medianRelativeImpressions: stat?.medianRelativeImpressions,
        shareAboveMedian: stat?.shareAboveMedian
      },
      expected
    )
  })
})
