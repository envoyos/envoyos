/**
 * How each person and each of the user's accounts answer each other: 30-day counts both ways, and whether the person
 * waits for an answer. The server counts; agents decide what the counts mean.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { AccountId, XPostId, XUserId } from "../Ids.ts"

/**
 * One person's counts with one account over 30 days, and the post of theirs waiting for an answer, if any.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class PersonStats
  extends Schema.Class<PersonStats>("@envoyos/uikit/examples/domain/people/PeopleStats/PersonStats")({
    accountId: AccountId,
    xUserId: XUserId,
    theirReplies30d: Schema.Int,
    yourReplies30d: Schema.Int,
    theirMentions30d: Schema.Int,
    theirLikes30d: Schema.Int,
    yourQuotes30d: Schema.Int,
    lastFromThemAt: Schema.NullOr(Schema.DateTimeUtc),
    lastFromYouAt: Schema.NullOr(Schema.DateTimeUtc),
    waitingSince: Schema.NullOr(Schema.DateTimeUtc),
    waitingPostId: Schema.NullOr(XPostId),
    computedAt: Schema.DateTimeUtc
  })
{}

const times = (n: number) => n === 1 ? "once" : n === 2 ? "twice" : `${n} times`

/**
 * Replies both ways in words, for a person's page: "You replied 8 times, they replied twice".
 *
 * **Example** (Never on one side)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { reciprocityLine } from "./PeopleStats.ts"
 *
 * assert.strictEqual(
 *   reciprocityLine({ yourReplies30d: 0, theirReplies30d: 1 }),
 *   "You haven't replied, they replied once"
 * )
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const reciprocityLine = (
  stats: { readonly yourReplies30d: number; readonly theirReplies30d: number }
): string => {
  const { theirReplies30d: theirs, yourReplies30d: yours } = stats
  if (yours === 0 && theirs === 0) return "No replies either way in 30 days"
  const you = yours === 0 ? "You haven't replied" : `You replied ${times(yours)}`
  const they = theirs === 0 ? "they haven't replied" : `they replied ${times(theirs)}`
  return `${you}, ${they}`
}
