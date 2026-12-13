/**
 * The agent's cycles: one pass over everything new, from `tide_cycle_start` to `tide_cycle_finish`. One runs per user at a time;
 * one left running for 3 hours is abandoned by the next start.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Schema from "effect/Schema"
import { AccountId, CycleId, ExperimentId } from "../Ids.ts"

/**
 * What started a cycle: a T3 Code automation, the owner asking, a conversation, the server's fallback, or the weekly
 * review.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CycleTrigger = Schema.Literals(["automation", "manual", "chat", "fallback", "weekly"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type CycleTrigger = typeof CycleTrigger.Type

/**
 * Where a cycle is: `abandoned` when the next start found it running for 3 hours or more.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CycleStatus = Schema.Literals(["running", "finished", "abandoned"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type CycleStatus = typeof CycleStatus.Type

/**
 * What a cycle wrote, per account (`accountId: null` for memory about every account): suggestions created, updated
 * and withdrawn, memory written, promoted and retired.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CycleCounts = Schema.Struct({
  accounts: Schema.Array(Schema.Struct({
    accountId: Schema.NullOr(AccountId),
    suggestions: Schema.Struct({ created: Schema.Int, updated: Schema.Int, withdrawn: Schema.Int }),
    memory: Schema.Struct({ written: Schema.Int, promoted: Schema.Int, retired: Schema.Int })
  }))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type CycleCounts = typeof CycleCounts.Type

/**
 * A cycle: what started it, from which client (`"<name> <version>"`, or `"server"`), what it looked at (everything
 * since `since`), and how it ended.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Cycle extends Schema.Class<Cycle>("@envoyos/tide-domain/cycles/Cycle/Cycle")({
  id: CycleId,
  trigger: CycleTrigger,
  client: Schema.String,
  status: CycleStatus,
  since: Schema.DateTimeUtc,
  startedAt: Schema.DateTimeUtc,
  finishedAt: Schema.NullOr(Schema.DateTimeUtc),
  summary: Schema.NullOr(Schema.String),
  counts: Schema.NullOr(CycleCounts)
}) {}

/**
 * What is new on one account since the cycle's `since`, and how many new suggestions it may get this cycle.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccountNews = Schema.Struct({
  accountId: AccountId,
  handle: Schema.String,
  openSuggestions: Schema.Int,
  /** Posts X showed the account. */
  feedPosts: Schema.Int,
  /** Replies, mentions and quotes of the account. */
  mentions: Schema.Int,
  /** People waiting for an answer from the account (`tide_people_waiting`). */
  peopleWaiting: Schema.Int,
  /** Reply windows pinged whose suggestion is still open. */
  openWindows: Schema.Int,
  posted: Schema.Int,
  skipped: Schema.Int,
  edited: Schema.Int,
  noted: Schema.Int,
  /** Proposed memory for this account and for every account. */
  proposedMemory: Schema.Int,
  /** New originals this cycle may write: about two days of the cadence's, less those waiting (`maxNewSuggestionsOf`). */
  maxNewSuggestions: Schema.Int,
  /** The running experiment: write for `nextArm` (with `experiment` on tide_suggestions_create); due ones end weekly. */
  experiment: Schema.NullOr(Schema.Struct({
    id: ExperimentId,
    question: Schema.String,
    variable: Schema.String,
    arms: Schema.Array(Schema.Struct({ name: Schema.String, value: Schema.String, count: Schema.Int })),
    nextArm: Schema.String,
    due: Schema.Boolean
  }))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccountNews = typeof AccountNews.Type

/**
 * A cycle just started: the cycle, the stale one it abandoned (if any), and what is new on each account.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class CycleStarted extends Schema.Class<CycleStarted>("@envoyos/tide-domain/cycles/Cycle/CycleStarted")({
  cycle: Cycle,
  abandoned: Schema.NullOr(CycleId),
  accounts: Schema.Array(AccountNews),
  /** Whether any account's running experiment is due to finish. */
  experimentsDue: Schema.Boolean
}) {}

/**
 * How long a cycle may run before the next start abandons it.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const ABANDON_AFTER = Duration.hours(3)

/**
 * How far back the first cycle looks.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const FIRST_SINCE = Duration.hours(24)

/**
 * What `since` is for a new cycle: the last finished cycle's start, or `FIRST_SINCE` ago for the first.
 *
 * **Example** (The first cycle)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { sinceOf } from "@envoyos/tide-domain/cycles/Cycle"
 * import * as DateTime from "effect/DateTime"
 *
 * const since = sinceOf(null, DateTime.makeUnsafe("2026-12-11T20:00:00Z"))
 * assert.strictEqual(DateTime.formatIso(since), "2026-12-10T20:00:00.000Z")
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const sinceOf = (lastFinishedStartedAt: DateTime.Utc | null, now: DateTime.Utc): DateTime.Utc =>
  lastFinishedStartedAt ?? DateTime.subtractDuration(now, FIRST_SINCE)

/**
 * What a start does, by the running cycle's age: `start` when none runs, `abandonAndStart` when it has run for
 * `ABANDON_AFTER` or more, `busy` otherwise.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const startDecision = (
  running: { readonly startedAt: DateTime.Utc } | null,
  now: DateTime.Utc
): "start" | "abandonAndStart" | "busy" => {
  if (running === null) return "start"
  const staleAt = DateTime.addDuration(running.startedAt, ABANDON_AFTER)
  return DateTime.isLessThanOrEqualTo(staleAt, now) ? "abandonAndStart" : "busy"
}

/**
 * Whether the owner should hear that no cycle finished: some cycle finished once, and the last one `hours` ago or
 * more.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isMissed = (lastFinishedAt: DateTime.Utc | null, now: DateTime.Utc, hours: number): boolean =>
  lastFinishedAt !== null &&
  DateTime.isLessThanOrEqualTo(DateTime.addDuration(lastFinishedAt, Duration.hours(hours)), now)
