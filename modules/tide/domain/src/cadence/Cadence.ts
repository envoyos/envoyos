/**
 * An account's cadence (posts and replies a day, threads a week, long pieces a month), how far today got, and how
 * many new suggestions a cycle may write from it.
 *
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { AccountId } from "../Ids.ts"

const Count = (maximum: number) => Schema.Int.check(Schema.isBetween({ minimum: 0, maximum }))

/**
 * The cadence the owner sets: posts and replies a day, threads a week, and long pieces (articles, video ideas and
 * visuals) a month. A cadence stored before `long` existed reads as none a month.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Cadence = Schema.Struct({
  posts: Count(20),
  replies: Count(100),
  threads: Count(14),
  long: Count(30).pipe(Schema.withDecodingDefaultKey(Effect.succeed(0)))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Cadence = typeof Cadence.Type

/**
 * Done against the target.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Count {
  readonly done: number
  readonly target: number
}

/**
 * Posts and replies today, threads this week and long pieces this month, each against the cadence.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Progress {
  readonly posts: Count
  readonly replies: Count
  readonly threads: Count
  readonly long: Count
}

/**
 * What the account did, counted on the owner's clock: today's posts and replies, this week's threads and this month's
 * long pieces.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Done {
  readonly posts: number
  readonly replies: number
  readonly threadsThisWeek: number
  readonly longThisMonth: number
}

/**
 * Progress against the cadence.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const progressOf = (cadence: Cadence, done: Done): Progress => ({
  posts: { done: done.posts, target: cadence.posts },
  replies: { done: done.replies, target: cadence.replies },
  threads: { done: done.threadsThisWeek, target: cadence.threads },
  long: { done: done.longThisMonth, target: cadence.long }
})

/**
 * New original suggestions a cycle may write without a cadence, less the originals already proposed.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const DEFAULT_MAX_NEW = 6

/**
 * New original suggestions a cycle may write for an account: about two days of its cadence's posts, threads and long
 * pieces, less the originals already proposed and waiting, never below zero. Without a cadence, `DEFAULT_MAX_NEW` less
 * what waits. Replies aren't counted: they follow conversations, and Home orders them by priority.
 *
 * **Example** (Three posts and fifteen replies a day, two originals waiting)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { maxNewSuggestionsOf } from "@envoyos/tide-domain/cadence/Cadence"
 *
 * assert.strictEqual(maxNewSuggestionsOf({ posts: 3, replies: 15, threads: 0, long: 0 }, 2), 4)
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const maxNewSuggestionsOf = (cadence: Cadence | null, openProposed: number): number => {
  if (cadence === null) return Math.max(0, DEFAULT_MAX_NEW - openProposed)
  const twoDays = Math.ceil(2 * cadence.posts + 2 * cadence.threads / 7 + 2 * cadence.long / 30)
  return Math.max(0, twoDays - openProposed)
}

const counted = (count: Count, singular: string, plural: string) =>
  `${count.done} of ${count.target} ${count.target === 1 ? singular : plural}`

/**
 * Progress in words, the day's posts and replies first, then this week's threads and this month's long pieces when the
 * cadence asks for any: "@x: 2 of 3 posts, 9 of 15 replies".
 *
 * **Example** (Posts and replies)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { progressLine } from "@envoyos/tide-domain/cadence/Cadence"
 *
 * const progress = {
 *   posts: { done: 2, target: 3 },
 *   replies: { done: 9, target: 15 },
 *   threads: { done: 0, target: 0 },
 *   long: { done: 0, target: 0 }
 * }
 * assert.strictEqual(progressLine("x", progress), "@x: 2 of 3 posts, 9 of 15 replies")
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const progressLine = (handle: string, progress: Progress): string => {
  const parts = [
    counted(progress.posts, "post", "posts"),
    counted(progress.replies, "reply", "replies"),
    ...(progress.threads.target === 0 ? [] : [`${counted(progress.threads, "thread", "threads")} this week`]),
    ...(progress.long.target === 0 ? [] : [`${counted(progress.long, "long piece", "long pieces")} this month`])
  ]
  return `@${handle}: ${parts.join(", ")}`
}

/**
 * The cadence in words: "3 posts and 15 replies a day, 2 threads a week".
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const cadenceLine = (cadence: Cadence): string => {
  const plural = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`
  return [
    `${plural(cadence.posts, "post", "posts")} and ${plural(cadence.replies, "reply", "replies")} a day`,
    ...(cadence.threads === 0 ? [] : [`${plural(cadence.threads, "thread", "threads")} a week`]),
    ...(cadence.long === 0 ? [] : [`${plural(cadence.long, "long piece", "long pieces")} a month`])
  ].join(", ")
}

/**
 * Progress and cadence for one account: `null` without a cadence.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class AccountProgress
  extends Schema.Class<AccountProgress>("@envoyos/tide-domain/cadence/Cadence/AccountProgress")({
    accountId: AccountId,
    cadence: Schema.NullOr(Cadence),
    progress: Schema.NullOr(Schema.Struct({
      posts: Schema.Struct({ done: Schema.Int, target: Schema.Int }),
      replies: Schema.Struct({ done: Schema.Int, target: Schema.Int }),
      threads: Schema.Struct({ done: Schema.Int, target: Schema.Int }),
      long: Schema.Struct({ done: Schema.Int, target: Schema.Int })
    }))
  })
{}
