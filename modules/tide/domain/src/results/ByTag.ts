/**
 * What works, by tag: for each hook, format, topic, length, and whether a post was repurposed, how its posts did
 * against the account's median for the same kind (originals against originals, replies against replies).
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import type { XPostId } from "../Ids.ts"
import { median } from "./Median.ts"

/**
 * A group needs this many posts before its numbers mean anything: fewer show as "too few".
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const MIN_GROUP_POSTS = 3

/**
 * One of the account's own posts, its tags (`null` when not tagged yet) and its latest numbers.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface TaggedOutcome {
  readonly postId: XPostId
  readonly kind: "original" | "reply"
  readonly tags: {
    readonly hook: string
    readonly format: string
    readonly topics: ReadonlyArray<string>
    readonly length: string
  } | null
  readonly repurposed: boolean
  readonly impressions: number
  readonly engagements: number
  readonly follows: number
}

/**
 * A tag's dimension.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TagDimension = Schema.Literals(["hook", "format", "topic", "length", "repurposed"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TagDimension = typeof TagDimension.Type

/**
 * How the posts with one tag value did. Relative values are against the account's median for the post's kind;
 * `shareAboveMedian` is the share of them above it (0 to 1). With fewer than `MIN_GROUP_POSTS` posts, `tooFew` and no
 * numbers.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TagStat = Schema.Struct({
  dimension: TagDimension,
  value: Schema.String,
  posts: Schema.Int,
  tooFew: Schema.Boolean,
  medianRelativeImpressions: Schema.NullOr(Schema.Number),
  medianRelativeEngagement: Schema.NullOr(Schema.Number),
  followsPerThousand: Schema.NullOr(Schema.Number),
  shareAboveMedian: Schema.NullOr(Schema.Number)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TagStat = typeof TagStat.Type

/**
 * An account's stats by tag over a window: its posts and medians overall, and each tag value's stats.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class ByTag extends Schema.Class<ByTag>("@envoyos/tide-domain/results/ByTag/ByTag")({
  overall: Schema.Struct({
    posts: Schema.Int,
    tagged: Schema.Int,
    medianImpressions: Schema.NullOr(Schema.Number),
    medianEngagements: Schema.NullOr(Schema.Number)
  }),
  stats: Schema.Array(TagStat)
}) {}

const ORDER: ReadonlyArray<TagDimension> = ["hook", "format", "topic", "length", "repurposed"]

const valuesOf = (outcome: TaggedOutcome, dimension: TagDimension): ReadonlyArray<string> => {
  if (dimension === "repurposed") return [outcome.repurposed ? "repurposed" : "original"]
  if (outcome.tags === null) return []
  if (dimension === "topic") return [...new Set(outcome.tags.topics.map((topic) => topic.trim().toLowerCase()))]
  return [outcome.tags[dimension].trim().toLowerCase()]
}

/**
 * The account's stats by tag: a post counts in every topic it has, and a value with fewer than `MIN_GROUP_POSTS` posts
 * is `tooFew`. Within each dimension, values with numbers come first, the best median relative impressions first.
 *
 * **Example** (Two posts on one hook: too few)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import type { XPostId } from "@envoyos/tide-domain/Ids"
 * import { byTagOf } from "@envoyos/tide-domain/results/ByTag"
 *
 * const post = (id: string) => ({
 *   postId: id as XPostId,
 *   kind: "original" as const,
 *   tags: { hook: "question", format: "take", topics: [], length: "short" },
 *   repurposed: false,
 *   impressions: 100,
 *   engagements: 5,
 *   follows: 0
 * })
 * const hook = byTagOf([post("1"), post("2")]).stats.find((stat) => stat.dimension === "hook")
 * assert.strictEqual(hook?.tooFew, true)
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const byTagOf = (
  outcomes: ReadonlyArray<TaggedOutcome>
): { readonly overall: ByTag["overall"]; readonly stats: ReadonlyArray<TagStat> } => {
  const usual = new Map((["original", "reply"] as const).map((kind) => {
    const ofKind = outcomes.filter((outcome) => outcome.kind === kind)
    return [kind, {
      impressions: median(ofKind.map((outcome) => outcome.impressions)),
      engagements: median(ofKind.map((outcome) => outcome.engagements))
    }]
  }))
  const relative = (value: number, base: number | null | undefined) =>
    base === null || base === undefined || base === 0 ? null : value / base

  const stats = ORDER.flatMap((dimension) => {
    const groups = new Map<string, Array<TaggedOutcome>>()
    for (const outcome of outcomes) {
      for (const value of valuesOf(outcome, dimension)) groups.set(value, [...(groups.get(value) ?? []), outcome])
    }
    return [...groups].map(([value, members]): TagStat => {
      if (members.length < MIN_GROUP_POSTS) {
        return {
          dimension,
          value,
          posts: members.length,
          tooFew: true,
          medianRelativeImpressions: null,
          medianRelativeEngagement: null,
          followsPerThousand: null,
          shareAboveMedian: null
        }
      }
      const impressions = members.flatMap((member) => {
        const r = relative(member.impressions, usual.get(member.kind)?.impressions)
        return r === null ? [] : [r]
      })
      const engagements = members.flatMap((member) => {
        const r = relative(member.engagements, usual.get(member.kind)?.engagements)
        return r === null ? [] : [r]
      })
      const seen = members.reduce((sum, member) => sum + member.impressions, 0)
      return {
        dimension,
        value,
        posts: members.length,
        tooFew: false,
        medianRelativeImpressions: median(impressions),
        medianRelativeEngagement: median(engagements),
        followsPerThousand: seen === 0 ? null : members.reduce((sum, member) => sum + member.follows, 0) / seen * 1000,
        shareAboveMedian: impressions.length === 0 ? null : impressions.filter((r) => r > 1).length / impressions.length
      }
    }).sort((a, b) =>
      Number(a.tooFew) - Number(b.tooFew) ||
      (b.medianRelativeImpressions ?? -1) - (a.medianRelativeImpressions ?? -1) ||
      b.posts - a.posts ||
      a.value.localeCompare(b.value)
    )
  })

  return {
    overall: {
      posts: outcomes.length,
      tagged: outcomes.filter((outcome) => outcome.tags !== null).length,
      medianImpressions: median(outcomes.map((outcome) => outcome.impressions)),
      medianEngagements: median(outcomes.map((outcome) => outcome.engagements))
    },
    stats
  }
}
