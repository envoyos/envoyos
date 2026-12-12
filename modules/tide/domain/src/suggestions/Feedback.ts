/**
 * What the owner's answers to the agents' suggestions say, since a time: how many were made, kept, scheduled, posted,
 * skipped, expired, withdrawn, edited and noted; the skips with their reasons, the edits as drafts, the notes, what was
 * posted and how it did, what expired unanswered, and the best and worst final outcomes. The agents read it before
 * proposing more.
 *
 * @since 0.0.1
 */
import type * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"
import { AccountId, SuggestionId, XPostId } from "../Ids.ts"
import { Match } from "../matching/Match.ts"
import { Draft } from "./Draft.ts"
import type { SuggestionEvent } from "./Events.ts"
import { SuggestionKind } from "./Kinds.ts"
import { effectiveDraft, SkipReason } from "./Lifecycle.ts"
import { Outcome } from "./Outcome.ts"
import type { Suggestion } from "./Suggestion.ts"

const BestOrWorst = Schema.Struct({
  id: SuggestionId,
  kind: SuggestionKind,
  accountId: AccountId,
  postId: Schema.NullOr(XPostId),
  draft: Draft,
  relativeImpressions: Schema.Number
})

/**
 * The feedback since `since`, grouped for an agent. `skips` holds the newest 20 and `edits` the newest 10;
 * `bestAndWorst` the 3 best and 3 worst final outcomes by impressions over the account's median.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SuggestionFeedback = Schema.Struct({
  since: Schema.DateTimeUtc,
  counts: Schema.Struct({
    created: Schema.Int,
    kept: Schema.Int,
    scheduled: Schema.Int,
    posted: Schema.Int,
    skipped: Schema.Int,
    expired: Schema.Int,
    withdrawn: Schema.Int,
    edited: Schema.Int,
    noted: Schema.Int
  }),
  skips: Schema.Array(Schema.Struct({
    id: SuggestionId,
    kind: SuggestionKind,
    accountId: AccountId,
    draft: Draft,
    reasons: Schema.Array(SkipReason),
    note: Schema.NullOr(Schema.String),
    at: Schema.DateTimeUtc
  })),
  edits: Schema.Array(Schema.Struct({
    id: SuggestionId,
    kind: SuggestionKind,
    accountId: AccountId,
    before: Draft,
    after: Draft,
    at: Schema.DateTimeUtc
  })),
  notes: Schema.Array(Schema.Struct({
    id: SuggestionId,
    accountId: AccountId,
    text: Schema.String,
    at: Schema.DateTimeUtc
  })),
  posted: Schema.Array(Schema.Struct({
    id: SuggestionId,
    kind: SuggestionKind,
    accountId: AccountId,
    postId: Schema.NullOr(XPostId),
    match: Match,
    outcome: Schema.NullOr(Outcome),
    editedBeforePosting: Schema.Boolean
  })),
  expired: Schema.Array(Schema.Struct({
    id: SuggestionId,
    kind: SuggestionKind,
    accountId: AccountId,
    why: Schema.NullOr(Schema.String)
  })),
  bestAndWorst: Schema.Struct({ best: Schema.Array(BestOrWorst), worst: Schema.Array(BestOrWorst) })
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SuggestionFeedback = typeof SuggestionFeedback.Type

/**
 * The most skips, edits and best or worst outcomes feedback lists.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const FEEDBACK_LIMITS = { skips: 20, edits: 10, bestAndWorst: 3 } as const

type Row = { readonly event: SuggestionEvent; readonly suggestion: Suggestion }

// The latest row of each suggestion's, newest first.
const latestPerSuggestion = <R extends Row>(rows: ReadonlyArray<R>): ReadonlyArray<R> => {
  const seen = new Set<string>()
  return rows.filter(({ suggestion }) => {
    if (seen.has(suggestion.id)) return false
    seen.add(suggestion.id)
    return true
  })
}

/**
 * The feedback since `since` from `rows`: each event since then with its suggestion as it stands. Events of the owner's
 * own suggestions don't count: they teach the agents nothing. A suggestion is listed once among notes (its latest note,
 * unless cleared) and once among the posted (however many `posted` events filled it).
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const feedbackOf = (since: DateTime.Utc, rows: ReadonlyArray<Row>): SuggestionFeedback => {
  const counted = rows
    .filter(({ suggestion }) => suggestion.origin.kind !== "owner")
    .toSorted((a, b) =>
      b.event.at.epochMilliseconds - a.event.at.epochMilliseconds || (b.event.id < a.event.id ? -1 : 1)
    )
  const ofKind = <K extends SuggestionEvent["data"]["kind"]>(kind: K) =>
    counted.flatMap((row) =>
      row.event.data.kind === kind
        ? [{ ...row, data: row.event.data as Extract<SuggestionEvent["data"], { readonly kind: K }> }]
        : []
    )
  const ranked = latestPerSuggestion(counted)
    .flatMap(({ suggestion }) => {
      const relativeImpressions = suggestion.outcome?.relative?.impressions
      return suggestion.outcome?.final === true && relativeImpressions != null &&
          suggestion.postedAt !== null && suggestion.postedAt.epochMilliseconds >= since.epochMilliseconds
        ? [{
          id: suggestion.id,
          kind: suggestion.kind,
          accountId: suggestion.accountId,
          postId: suggestion.postedPostId,
          draft: effectiveDraft(suggestion),
          relativeImpressions
        }]
        : []
    })
    .toSorted((a, b) => b.relativeImpressions - a.relativeImpressions)
  const best = ranked.slice(0, FEEDBACK_LIMITS.bestAndWorst)

  return {
    since,
    counts: {
      created: ofKind("created").length,
      kept: ofKind("kept").length,
      scheduled: ofKind("scheduled").length,
      posted: latestPerSuggestion(ofKind("posted")).length,
      skipped: ofKind("skipped").length,
      expired: ofKind("expired").length,
      withdrawn: ofKind("withdrawn").length,
      edited: ofKind("edited").length,
      noted: ofKind("noted").length
    },
    skips: ofKind("skipped").slice(0, FEEDBACK_LIMITS.skips).map(({ data, event, suggestion }) => ({
      id: suggestion.id,
      kind: suggestion.kind,
      accountId: suggestion.accountId,
      draft: effectiveDraft(suggestion),
      reasons: data.reasons,
      note: data.note,
      at: event.at
    })),
    edits: ofKind("edited").slice(0, FEEDBACK_LIMITS.edits).map(({ data, event, suggestion }) => ({
      id: suggestion.id,
      kind: suggestion.kind,
      accountId: suggestion.accountId,
      before: data.before,
      after: data.after,
      at: event.at
    })),
    notes: latestPerSuggestion(ofKind("noted")).flatMap(({ data, event, suggestion }) =>
      data.text === null ? [] : [{ id: suggestion.id, accountId: suggestion.accountId, text: data.text, at: event.at }]
    ),
    posted: latestPerSuggestion(ofKind("posted")).map(({ data, suggestion }) => ({
      id: suggestion.id,
      kind: suggestion.kind,
      accountId: suggestion.accountId,
      postId: suggestion.postedPostId ?? data.postId,
      match: suggestion.match ?? data.match,
      outcome: suggestion.outcome,
      // The owner's version exists only if they edited it while it was open, so before it was posted.
      editedBeforePosting: suggestion.yourDraft !== null
    })),
    expired: ofKind("expired").map(({ suggestion }) => ({
      id: suggestion.id,
      kind: suggestion.kind,
      accountId: suggestion.accountId,
      why: suggestion.why
    })),
    bestAndWorst: {
      best,
      worst: ranked.slice(best.length).toReversed().slice(0, FEEDBACK_LIMITS.bestAndWorst)
    }
  }
}
