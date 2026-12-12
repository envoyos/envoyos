/**
 * Suggestions: replies, posts, threads and other drafts for one of the user's accounts, from the cycle, Ask, a model
 * or the owner, and their life from proposed to posted. tide never posts them: the owner posts by hand, and tide
 * matches what was posted back to the suggestion.
 *
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { AccountId, ConversationId, ExperimentId, SuggestionId, XPostId, XUserId } from "../Ids.ts"
import { Match } from "../matching/Match.ts"
import { Origin } from "../Origin.ts"
import { Tags } from "../tags/Tags.ts"
import { Draft } from "./Draft.ts"
import { answersPost, SuggestionKind } from "./Kinds.ts"
import { Priority, SuggestionStatus } from "./Lifecycle.ts"
import { Outcome } from "./Outcome.ts"

const Text = (max: number) => Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(max))

/**
 * A tie between a suggestion and something else: it `repurposes` one of the account's posts (by its X id), or it is
 * `partOf` a plan with another suggestion (by its id), such as an announcement and its quote from another account.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SuggestionLink = Schema.Struct({
  type: Schema.Literals(["repurposes", "partOf"]),
  id: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(40))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SuggestionLink = typeof SuggestionLink.Type

/**
 * A suggestion as it stands. `draft` is its author's; `yourDraft` the owner's version beside it, once they edit it.
 * `targetPostId` and `targetAuthorId` name the post a reply, mention reply or quote answers. `suggestedAt` is when the
 * author would post it, `scheduledAt` when the owner will; `postedPostId` and `postedAt` what it became, with how it
 * `match`ed and its `outcome`. `lastNote` is the owner's latest note for the agent.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Suggestion
  extends Schema.Class<Suggestion>("@envoyos/uikit/examples/domain/suggestions/Suggestion/Suggestion")({
    id: SuggestionId,
    accountId: AccountId,
    kind: SuggestionKind,
    status: SuggestionStatus,
    draft: Draft,
    yourDraft: Schema.NullOr(Draft),
    why: Schema.NullOr(Schema.String),
    priority: Priority,
    targetPostId: Schema.NullOr(XPostId),
    targetAuthorId: Schema.NullOr(XUserId),
    suggestedAt: Schema.NullOr(Schema.DateTimeUtc),
    scheduledAt: Schema.NullOr(Schema.DateTimeUtc),
    expiresAt: Schema.DateTimeUtc,
    postedPostId: Schema.NullOr(XPostId),
    postedAt: Schema.NullOr(Schema.DateTimeUtc),
    match: Schema.NullOr(Match),
    outcome: Schema.NullOr(Outcome),
    origin: Origin,
    lastNote: Schema.NullOr(Schema.String),
    /** The Ask conversation it came from, when it did. */
    conversationId: Schema.NullOr(ConversationId).pipe(
      Schema.withDecodingDefaultKey(Effect.succeed(null)),
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    /** Its tags, once the nightly tagger read it. */
    tags: Schema.NullOr(Tags).pipe(
      Schema.withDecodingDefaultKey(Effect.succeed(null)),
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    links: Schema.Array(SuggestionLink).pipe(
      Schema.withDecodingDefaultKey(Effect.succeed([])),
      Schema.withConstructorDefault(Effect.succeed([]))
    ),
    experiment: Schema.NullOr(Schema.Struct({ id: ExperimentId, arm: Schema.String })).pipe(
      Schema.withDecodingDefaultKey(Effect.succeed(null)),
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    createdAt: Schema.DateTimeUtc,
    updatedAt: Schema.DateTimeUtc
  })
{}

/**
 * A new suggestion: its account, kind and a draft of that kind. Replies, mention replies and quotes name the post they
 * answer, and only they do. `priority` is `today` when left out; `expiresAt` the kind's default (`expiryOf`).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SuggestionInput = Schema.Struct({
  account: AccountId,
  kind: SuggestionKind,
  draft: Draft,
  why: Schema.optionalKey(Text(2000)),
  priority: Schema.optionalKey(Priority),
  targetPostId: Schema.optionalKey(XPostId),
  suggestedAt: Schema.optionalKey(Schema.DateTimeUtc),
  expiresAt: Schema.optionalKey(Schema.DateTimeUtc),
  links: Schema.optionalKey(Schema.Array(SuggestionLink).check(Schema.isMaxLength(5))),
  /** The running experiment it is written for, and the arm (`cycle_start` says which). */
  experiment: Schema.optionalKey(Schema.Struct({ id: ExperimentId, arm: Schema.String.check(Schema.isMaxLength(40)) }))
}).check(
  Schema.makeFilter((input) =>
    input.draft.kind === input.kind || { path: ["draft", "kind"], issue: "the draft is of another kind" }
  ),
  Schema.makeFilter((input) =>
    answersPost(input.kind) === (input.targetPostId !== undefined) ||
    { path: ["targetPostId"], issue: "replies, mention replies and quotes name their post, and only they do" }
  )
)

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SuggestionInput = typeof SuggestionInput.Type

/**
 * The author's revision of a suggestion, while it is proposed and the owner hasn't edited it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SuggestionChanges = Schema.Struct({
  draft: Schema.optionalKey(Draft),
  why: Schema.optionalKey(Schema.NullOr(Text(2000))),
  priority: Schema.optionalKey(Priority),
  suggestedAt: Schema.optionalKey(Schema.NullOr(Schema.DateTimeUtc)),
  expiresAt: Schema.optionalKey(Schema.DateTimeUtc)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SuggestionChanges = typeof SuggestionChanges.Type
