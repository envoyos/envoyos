/**
 * A suggestion's life: seven statuses, the moves between them, and the rules the server and the preview both apply.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Schema from "effect/Schema"
import type { Draft } from "./Draft.ts"

/**
 * Where a suggestion is in its life:
 * - `proposed`: waiting for the owner;
 * - `kept`: the owner wants it, with no time yet; `scheduled`: with a time and a reminder;
 * - `posted`: a capture showed the post, or the owner said so;
 * - `skipped` (with reasons), `expired` (its time ran out while open), `withdrawn` (its author took it back).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SuggestionStatus = Schema.Literals([
  "proposed",
  "kept",
  "scheduled",
  "posted",
  "skipped",
  "expired",
  "withdrawn"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SuggestionStatus = typeof SuggestionStatus.Type

/**
 * The statuses that still wait to be posted: they can expire, be scheduled and be matched.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OpenStatus = Schema.Literals(["proposed", "kept", "scheduled"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OpenStatus = typeof OpenStatus.Type

/**
 * How soon its author thinks a suggestion should be posted.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Priority = Schema.Literals(["now", "today", "week"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Priority = typeof Priority.Type

/**
 * Why the owner skipped a suggestion: fixed codes so feedback can count them, beside an optional note.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SkipReason = Schema.Literals([
  "notMyVoice",
  "wrongTopic",
  "wrongPerson",
  "tooLate",
  "alreadyDone",
  "tooSalesy",
  "tooLong",
  "factuallyWrong",
  "notNow",
  "other"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SkipReason = typeof SkipReason.Type

/**
 * How long a skipped suggestion can be restored.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const RESTORE_WINDOW = Duration.days(7)

/**
 * Every move a suggestion may make. `scheduled` to `scheduled` is a new time; `posted` goes back to the last open
 * status when the owner says it was not this post; `skipped` back to `proposed` is an undo.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const TRANSITIONS: Readonly<Record<SuggestionStatus, ReadonlyArray<SuggestionStatus>>> = {
  proposed: ["kept", "scheduled", "posted", "skipped", "expired", "withdrawn"],
  kept: ["scheduled", "posted", "skipped", "expired"],
  scheduled: ["kept", "scheduled", "posted", "skipped", "expired"],
  posted: ["proposed", "kept", "scheduled"],
  skipped: ["proposed"],
  expired: [],
  withdrawn: []
}

/**
 * Whether a suggestion may move from `from` to `to`.
 *
 * **Example** (A skipped suggestion can't be posted)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { canMove } from "@envoyos/tide-domain/suggestions/Lifecycle"
 *
 * assert.isTrue(canMove("kept", "scheduled"))
 * assert.isFalse(canMove("skipped", "posted"))
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const canMove = (from: SuggestionStatus, to: SuggestionStatus): boolean => TRANSITIONS[from].includes(to)

/**
 * Whether a suggestion in `status` still waits to be posted.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isOpen = (status: SuggestionStatus): status is OpenStatus =>
  status === "proposed" || status === "kept" || status === "scheduled"

/**
 * The draft as it stands: the owner's version when they made one, else the author's.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const effectiveDraft = (suggestion: { readonly draft: Draft; readonly yourDraft: Draft | null }): Draft =>
  suggestion.yourDraft ?? suggestion.draft

/**
 * When a suggestion scheduled at `at` expires: its own `expiresAt`, moved to the end of the scheduled day (in
 * `timeZone`) when that comes later, so the expiry sweep never closes it before its reminder.
 *
 * **Example** (A post planned past its week)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { expiryWhenScheduled } from "@envoyos/tide-domain/suggestions/Lifecycle"
 * import * as DateTime from "effect/DateTime"
 *
 * const expiresAt = DateTime.makeUnsafe("2026-12-12T18:00:00Z")
 * const at = DateTime.makeUnsafe("2026-12-20T09:00:00Z")
 * assert.strictEqual(DateTime.formatIso(expiryWhenScheduled(expiresAt, at, "UTC")), "2026-12-20T23:59:59.999Z")
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const expiryWhenScheduled = (expiresAt: DateTime.Utc, at: DateTime.Utc, timeZone: string): DateTime.Utc =>
  DateTime.max(expiresAt, DateTime.toUtc(DateTime.endOf(DateTime.makeZonedUnsafe(at, { timeZone }), "day")))

const OPENED_BY: Readonly<Record<string, OpenStatus>> = {
  created: "proposed",
  restored: "proposed",
  kept: "kept",
  unscheduled: "kept",
  scheduled: "scheduled"
}

/**
 * The open status a posted suggestion returns to: the one the last move before its latest `posted` event left it in.
 * `events` are oldest first.
 *
 * **Example** (Kept, then posted)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { lastOpenStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
 *
 * const events = [{ data: { kind: "created" } }, { data: { kind: "kept" } }, { data: { kind: "posted" } }]
 * assert.strictEqual(lastOpenStatus(events), "kept")
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const lastOpenStatus = (events: ReadonlyArray<{ readonly data: { readonly kind: string } }>): OpenStatus => {
  const posted = events.findLastIndex((event) => event.data.kind === "posted")
  for (let index = posted - 1; index >= 0; index--) {
    const status = OPENED_BY[events[index]!.data.kind]
    if (status !== undefined) return status
  }
  return "proposed"
}

/**
 * Whether a suggestion skipped at `skippedAt` may still be restored at `now`: within `RESTORE_WINDOW`.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const restorable = (skippedAt: DateTime.Utc, now: DateTime.Utc): boolean =>
  DateTime.isLessThanOrEqualTo(now, DateTime.addDuration(skippedAt, RESTORE_WINDOW))
