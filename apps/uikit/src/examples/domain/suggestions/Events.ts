/**
 * Every signal in a suggestion's life, kept for good: what was made, revised, edited, noted, kept, scheduled, skipped,
 * restored, expired, withdrawn, posted, unposted and measured. Feedback for the agents is read from these.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { SuggestionEventId, SuggestionId, XPostId } from "../Ids.ts"
import { Match } from "../matching/Match.ts"
import { Origin } from "../Origin.ts"
import { Draft } from "./Draft.ts"
import { Derived } from "./EditChange.ts"
import { OpenStatus, Priority, SkipReason } from "./Lifecycle.ts"
import { Outcome } from "./Outcome.ts"

/**
 * The fields an author's revision changed, before or after.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DraftPatch = Schema.Struct({
  draft: Schema.optionalKey(Draft),
  why: Schema.optionalKey(Schema.NullOr(Schema.String)),
  priority: Schema.optionalKey(Priority),
  expiresAt: Schema.optionalKey(Schema.DateTimeUtc),
  suggestedAt: Schema.optionalKey(Schema.NullOr(Schema.DateTimeUtc))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DraftPatch = typeof DraftPatch.Type

/**
 * What happened, by kind:
 * - `created` with its draft; `updated` (the author's revision) with the fields before and after; `edited` (the
 *   owner's version) with the effective drafts before and after; `noted` (`null` clears the note);
 * - `kept`, `scheduled` at a time, `unscheduled`, `skipped` with reasons and a note, `restored`, `expired`,
 *   `withdrawn` with why;
 * - `posted` with its post (none yet when the owner said so first) and how it matched; `unposted` when the owner said
 *   it was not this post, with the open status it returned to (`null` for a candidate rejected while open), so the
 *   pair is never matched again; `measured` with the outcome a stage filled.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SuggestionEventData = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("created"), draft: Draft }),
  Schema.Struct({ kind: Schema.Literal("updated"), before: DraftPatch, after: DraftPatch }),
  Schema.Struct({
    kind: Schema.Literal("edited"),
    before: Draft,
    after: Draft,
    /** What a model read the edit as changing (`feedbackReasons`). */
    derived: Schema.optionalKey(Derived)
  }),
  Schema.Struct({ kind: Schema.Literal("noted"), text: Schema.NullOr(Schema.String) }),
  Schema.Struct({ kind: Schema.Literal("kept") }),
  Schema.Struct({ kind: Schema.Literal("scheduled"), at: Schema.DateTimeUtc }),
  Schema.Struct({ kind: Schema.Literal("unscheduled") }),
  Schema.Struct({
    kind: Schema.Literal("skipped"),
    reasons: Schema.Array(SkipReason),
    note: Schema.NullOr(Schema.String),
    /** The reasons a model read when the owner gave none (`feedbackReasons`). */
    derived: Schema.optionalKey(Derived)
  }),
  Schema.Struct({ kind: Schema.Literal("restored") }),
  Schema.Struct({ kind: Schema.Literal("expired") }),
  Schema.Struct({ kind: Schema.Literal("withdrawn"), why: Schema.String }),
  Schema.Struct({
    kind: Schema.Literal("posted"),
    postId: Schema.NullOr(XPostId),
    match: Match,
    /** Why the agent confirmed an unsure match. */
    why: Schema.optionalKey(Schema.String)
  }),
  Schema.Struct({ kind: Schema.Literal("unposted"), postId: Schema.NullOr(XPostId), to: Schema.NullOr(OpenStatus) }),
  Schema.Struct({ kind: Schema.Literal("measured"), outcome: Outcome })
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SuggestionEventData = typeof SuggestionEventData.Type

/**
 * The kinds of event, as the log's `kind` column holds them.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SuggestionEventKind = Schema.Literals([
  "created",
  "updated",
  "edited",
  "noted",
  "kept",
  "scheduled",
  "unscheduled",
  "skipped",
  "restored",
  "expired",
  "withdrawn",
  "posted",
  "unposted",
  "measured"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SuggestionEventKind = typeof SuggestionEventKind.Type

/**
 * One event of a suggestion's: when, by whom, and what.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class SuggestionEvent
  extends Schema.Class<SuggestionEvent>("@envoyos/uikit/examples/domain/suggestions/Events/SuggestionEvent")({
    id: SuggestionEventId,
    suggestionId: SuggestionId,
    at: Schema.DateTimeUtc,
    by: Origin,
    data: SuggestionEventData
  })
{}
