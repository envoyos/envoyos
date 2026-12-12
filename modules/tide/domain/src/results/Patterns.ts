/**
 * What works for an account: its posts grouped by format, topic, length, hour, weekday, link and original or reply,
 * each group's median against the account's.
 *
 * @since 0.0.1
 */

/**
 * One of the account's posts with its outcome: what it was, when (in the user's time zone), and how it did.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PostOutcome {
  readonly format: "text" | "image" | "video" | "link" | "article" | "poll"
  readonly topics: ReadonlyArray<string>
  readonly length: number
  /** 0 to 23. */
  readonly hour: number
  /** 0 (Sunday) to 6. */
  readonly weekday: number
  readonly hasLink: boolean
  readonly isReply: boolean
  readonly impressions: number
  readonly engagements: number
}

/**
 * A group of posts sharing one trait, and how it did against the account: `lift` is the group's median impressions
 * over the account's (1 is the same, 2 twice as many).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PatternGroup {
  readonly dimension: "format" | "topic" | "length" | "hour" | "weekday" | "link" | "kind"
  readonly value: string
  readonly posts: number
  readonly medianImpressions: number
  readonly medianEngagementRate: number
  readonly lift: number
}

/**
 * The fewest posts a group needs to be shown: fewer say nothing.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const MIN_GROUP_POSTS = 3

const median = (values: ReadonlyArray<number>): number => {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

const rateOf = (outcome: PostOutcome) => outcome.impressions === 0 ? 0 : outcome.engagements / outcome.impressions

/**
 * A post's length as a group: `short` under 100 characters, `medium` under 280, `long` beyond.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const lengthOf = (length: number) => length < 100 ? "short" : length < 280 ? "medium" : "long"

/**
 * The account's medians and every group with at least `MIN_GROUP_POSTS` posts, the best lift first.
 *
 * **Example** (Videos do twice as well)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { patternsOf } from "@envoyos/tide-domain/results/Patterns"
 *
 * const post = { topics: [], length: 50, hour: 9, weekday: 1, hasLink: false, isReply: false, engagements: 0 }
 * const outcomes = [
 *   ...[100, 100, 100].map((impressions) => ({ ...post, format: "text" as const, impressions })),
 *   ...[200, 200, 200].map((impressions) => ({ ...post, format: "video" as const, impressions }))
 * ]
 * assert.strictEqual(patternsOf(outcomes).groups.find((group) => group.value === "video")?.lift, 200 / 150)
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const patternsOf = (outcomes: ReadonlyArray<PostOutcome>) => {
  const overall = {
    posts: outcomes.length,
    medianImpressions: median(outcomes.map((outcome) => outcome.impressions)),
    medianEngagementRate: median(outcomes.map(rateOf))
  }

  const traits = (outcome: PostOutcome): ReadonlyArray<readonly [PatternGroup["dimension"], string]> => [
    ["format", outcome.format],
    ...outcome.topics.map((topic) => ["topic", topic] as const),
    ["length", lengthOf(outcome.length)],
    ["hour", String(outcome.hour)],
    ["weekday", String(outcome.weekday)],
    ["link", outcome.hasLink ? "link" : "noLink"],
    ["kind", outcome.isReply ? "reply" : "original"]
  ]
  const grouped = new Map<
    string,
    { dimension: PatternGroup["dimension"]; value: string; members: Array<PostOutcome> }
  >()
  for (const outcome of outcomes) {
    for (const [dimension, value] of traits(outcome)) {
      const key = `${dimension}:${value}`
      const group = grouped.get(key) ?? { dimension, value, members: [] }
      group.members.push(outcome)
      grouped.set(key, group)
    }
  }

  const groups: Array<PatternGroup> = []
  for (const { dimension, members, value } of grouped.values()) {
    if (members.length < MIN_GROUP_POSTS) continue
    const medianImpressions = median(members.map((member) => member.impressions))
    groups.push({
      dimension,
      value,
      posts: members.length,
      medianImpressions,
      medianEngagementRate: median(members.map(rateOf)),
      lift: overall.medianImpressions === 0 ? 0 : medianImpressions / overall.medianImpressions
    })
  }
  groups.sort((a, b) => b.lift - a.lift || b.posts - a.posts)
  return { overall, groups }
}
