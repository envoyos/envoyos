/**
 * Who waits for an answer from one of the user's accounts: a person whose reply, quote or mention the account hasn't
 * answered in that conversation, within a week and since the owner last marked them done.
 *
 * @since 0.0.1
 */
import type { XPostId } from "../Ids.ts"

/**
 * A person waits at most this many days; an older post of theirs is past answering.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const WAITING_DAYS = 7

const DAY = 86_400_000

/**
 * A post of theirs that replies to, quotes or mentions the account (epoch milliseconds).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface FromThem {
  readonly postId: XPostId
  readonly at: number
  readonly conversationId: string
}

/**
 * One of the account's replies, in the conversation it answers (epoch milliseconds).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface FromAccount {
  readonly at: number
  readonly conversationId: string
}

/**
 * The oldest post of theirs the account hasn't answered since, within `WAITING_DAYS` and after the owner's last Done,
 * or `null` when none. A post is answered by any reply of the account's in the same conversation after it.
 *
 * **Example** (Answered in the same conversation)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import type { XPostId } from "@envoyos/tide-domain/Ids"
 * import { waitingOf } from "@envoyos/tide-domain/people/Waiting"
 *
 * const waiting = waitingOf({
 *   fromThem: [{ postId: "1" as XPostId, at: 1_000, conversationId: "c" }],
 *   fromAccount: [{ at: 2_000, conversationId: "c" }],
 *   doneAt: null,
 *   now: 3_000
 * })
 * assert.strictEqual(waiting, null)
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const waitingOf = (input: {
  readonly fromThem: ReadonlyArray<FromThem>
  readonly fromAccount: ReadonlyArray<FromAccount>
  readonly doneAt: number | null
  readonly now: number
}): { readonly since: number; readonly postId: XPostId } | null => {
  const horizon = Math.max(input.now - WAITING_DAYS * DAY, input.doneAt ?? -Infinity)
  const open = input.fromThem.filter((post) =>
    post.at > horizon &&
    !input.fromAccount.some((reply) => reply.conversationId === post.conversationId && reply.at > post.at)
  ).sort((a, b) => a.at - b.at || a.postId.localeCompare(b.postId))
  const oldest = open[0]
  return oldest === undefined ? null : { since: oldest.at, postId: oldest.postId }
}
