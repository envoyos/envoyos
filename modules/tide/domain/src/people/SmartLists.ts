/**
 * The smart lists of people around one of the user's accounts, as rules over what tide saw of each person: who the
 * account is close to, who it reads but never answers, who answers it, who is drifting away, who just followed and
 * who is worth a look.
 *
 * @since 0.0.1
 */

/**
 * Every smart list, in the order the app shows them.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const SMART_LISTS = [
  "innerCircle",
  "mutuals",
  "readNotEngaged",
  "engagesUnanswered",
  "goingCold",
  "newFollowers",
  "notableFollowers",
  "unfollowed",
  "rising"
] as const

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SmartList = (typeof SMART_LISTS)[number]

/**
 * The windows and thresholds the lists use. "Recent" is the last 21 days, "earlier" the 30 days before them.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const THRESHOLDS = {
  /** Interactions both ways, recently, for a mutual to be in the inner circle. */
  innerCircle: 5,
  /** Their posts read recently with no interaction from the account: read, not engaged. */
  readNotEngaged: 5,
  /** Their interactions with the account recently, none returned: engages, unanswered. */
  engagesUnanswered: 2,
  /** Interactions both ways earlier, and none recently: going cold. */
  goingCold: 3,
  /** Days since they followed the account: a new follower. */
  newFollowerDays: 7,
  /** Days since they unfollowed the account. */
  unfollowedDays: 30,
  /** Followers to be notable, or fewer (`notableInNiche`) when their posts are in the account's niche. */
  notable: 5000,
  notableInNiche: 1000,
  /** Follower growth over 30 days to be rising: this share, and at least `risingMin` people. */
  risingShare: 0.1,
  risingMin: 100
} as const

/**
 * What tide saw of one person around one account. Interaction counts are likes, reposts, replies, quotes, mentions and
 * follows: `fromThem` theirs on the account, `fromAccount` the account's on them.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PersonSignals {
  /** The account follows them. */
  readonly follows: boolean
  /** They follow the account. */
  readonly followedBy: boolean
  readonly followers: number
  /** Their followers 30 days ago (the earliest count since), `null` when tide hadn't seen them then. */
  readonly followersBefore: number | null
  readonly fromThem: { readonly recent: number; readonly earlier: number }
  readonly fromAccount: { readonly recent: number; readonly earlier: number }
  /** Their posts the account kept on screen, recently. */
  readonly read: number
  /** When they last followed and unfollowed the account (epoch milliseconds), as tide saw it. */
  readonly followedAt: number | null
  readonly unfollowedAt: number | null
  /** Most of their posts tide saw are on the account's pillars. */
  readonly inNiche: boolean
}

const DAY = 86_400_000

/**
 * Whether a person with `signals` is in `list`, as of `now` (epoch milliseconds).
 *
 * **Example** (A follower who replies and is never answered)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { isInList } from "@envoyos/tide-domain/people/SmartLists"
 *
 * const signals = {
 *   follows: false,
 *   followedBy: true,
 *   followers: 300,
 *   followersBefore: null,
 *   fromThem: { recent: 3, earlier: 0 },
 *   fromAccount: { recent: 0, earlier: 0 },
 *   read: 0,
 *   followedAt: null,
 *   unfollowedAt: null,
 *   inNiche: false
 * }
 * assert.isTrue(isInList("engagesUnanswered", signals, Date.now()))
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isInList = (list: SmartList, signals: PersonSignals, now: number): boolean => {
  const mutual = signals.follows && signals.followedBy
  const recent = signals.fromThem.recent + signals.fromAccount.recent
  const earlier = signals.fromThem.earlier + signals.fromAccount.earlier
  switch (list) {
    case "innerCircle":
      return mutual && recent >= THRESHOLDS.innerCircle
    case "mutuals":
      return mutual
    case "readNotEngaged":
      return signals.read >= THRESHOLDS.readNotEngaged && signals.fromAccount.recent === 0
    case "engagesUnanswered":
      return signals.fromThem.recent >= THRESHOLDS.engagesUnanswered && signals.fromAccount.recent === 0
    case "goingCold":
      return earlier >= THRESHOLDS.goingCold && recent === 0
    case "newFollowers":
      return signals.followedBy && signals.followedAt !== null &&
        now - signals.followedAt <= THRESHOLDS.newFollowerDays * DAY
    case "notableFollowers":
      return signals.followedBy &&
        (signals.followers >= THRESHOLDS.notable || (signals.inNiche && signals.followers >= THRESHOLDS.notableInNiche))
    case "unfollowed":
      return !signals.followedBy && signals.unfollowedAt !== null &&
        now - signals.unfollowedAt <= THRESHOLDS.unfollowedDays * DAY
    case "rising": {
      if (signals.followersBefore === null || signals.followersBefore === 0) return false
      const gained = signals.followers - signals.followersBefore
      return gained >= THRESHOLDS.risingMin && gained / signals.followersBefore >= THRESHOLDS.risingShare
    }
  }
}

/**
 * Every smart list a person with `signals` is in, as of `now`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const listsOf = (signals: PersonSignals, now: number): ReadonlyArray<SmartList> =>
  SMART_LISTS.filter((list) => isInList(list, signals, now))
