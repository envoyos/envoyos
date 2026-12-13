/**
 * The tools that write and read suggestions, and settle what the owner posted.
 *
 * @since 0.0.1
 */
import * as Tool from "effect/ai/Tool"
import * as Schema from "effect/Schema"
import * as Struct from "effect/Struct"
import { Created } from "../api/SuggestionsApi.ts"
import { CycleId, ExperimentId, SuggestionId, XPostId } from "../Ids.ts"
import { SuggestionFeedback } from "../suggestions/Feedback.ts"
import { SuggestionKind } from "../suggestions/Kinds.ts"
import { Priority, SuggestionStatus } from "../suggestions/Lifecycle.ts"
import { Suggestion, SuggestionChanges, SuggestionInput } from "../suggestions/Suggestion.ts"
import { DraftParameter, inline } from "./Parameters.ts"
import { AccountRef, ListOf, Paging, ShortSuggestion, Since } from "./Shapes.ts"
import { ToolFailure } from "./ToolFailure.ts"

const CycleIdParam = inline(CycleId)
const SuggestionIdParam = inline(SuggestionId)
const XPostIdParam = inline(XPostId)

const Why = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(500))

/**
 * `tide_suggestions_create`: a suggestion for the owner to post by hand, answered with what it relates to.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const SuggestionsCreate = Tool.make("tide_suggestions_create", {
  description: "Suggest something for the owner to post by hand. Each kind's draft fields: tide://guide/kinds. " +
    "reply, mentionReply and quote name targetPostId; an open one fails Conflict openTarget with existingId " +
    "(update that). Read related; dryRun saves nothing.",
  parameters: SuggestionInput.mapFields(
    Struct.assign({
      account: AccountRef,
      draft: DraftParameter,
      targetPostId: Schema.optionalKey(XPostIdParam),
      dryRun: Schema.optionalKey(Schema.Boolean)
    }),
    { unsafePreserveChecks: true }
  ),
  success: Created,
  failure: ToolFailure
})

/**
 * `tide_suggestions_update`: the author's revision while the suggestion is proposed and the owner hasn't edited it.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const SuggestionsUpdate = Tool.make("tide_suggestions_update", {
  description: "Revise your proposed suggestion. Conflict editedByOwner: the owner changed it, leave it.",
  parameters: Schema.Struct({
    id: SuggestionIdParam,
    ...SuggestionChanges.fields,
    draft: Schema.optionalKey(DraftParameter)
  }),
  success: Suggestion,
  failure: ToolFailure
}).annotate(Tool.Idempotent, true)

/**
 * `tide_suggestions_withdraw`: takes back one of the author's open proposals, with why.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const SuggestionsWithdraw = Tool.make("tide_suggestions_withdraw", {
  description: "Withdraw your proposal that no longer makes sense (target gone, topic passed, already said), with why.",
  parameters: Schema.Struct({ id: SuggestionIdParam, why: Why }),
  success: Suggestion,
  failure: ToolFailure
})

/**
 * `tide_suggestions_list`: suggestions by account, id, status, kind, priority or cycle, newest first.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const SuggestionsList = Tool.make("tide_suggestions_list", {
  description: "Suggestions newest first, by account, ids, status, kind, priority, cycle or experiment; full items " +
    "carry their match and outcome.",
  parameters: Schema.Struct({
    account: Schema.optionalKey(AccountRef),
    ids: Schema.optionalKey(Schema.Array(SuggestionIdParam).check(Schema.isMaxLength(50))),
    statuses: Schema.optionalKey(Schema.Array(SuggestionStatus)),
    kinds: Schema.optionalKey(Schema.Array(SuggestionKind)),
    priorities: Schema.optionalKey(Schema.Array(Priority)),
    cycle: Schema.optionalKey(CycleIdParam),
    experiment: Schema.optionalKey(inline(ExperimentId)),
    ...Paging
  }),
  success: ListOf(ShortSuggestion, Suggestion),
  failure: ToolFailure
}).annotate(Tool.Readonly, true)

/**
 * `tide_suggestions_feedback`: what the owner's answers said since a time (the running cycle's `since` by default).
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const SuggestionsFeedback = Tool.make("tide_suggestions_feedback", {
  description: "The owner's answers since your cycle's since: skips with reasons, edits, notes, posts and outcomes.",
  parameters: Schema.Struct({ account: Schema.optionalKey(AccountRef), since: Since }),
  success: SuggestionFeedback,
  failure: ToolFailure
}).annotate(Tool.Readonly, true)

/**
 * `tide_posted_confirm`: settles an unsure match on one of its candidates.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const PostedConfirm = Tool.make("tide_posted_confirm", {
  description: "Confirm an unsure match: the suggestion became this candidate post. Only when the text leaves no " +
    "doubt; say why.",
  parameters: Schema.Struct({ id: SuggestionIdParam, postId: XPostIdParam, why: Why }),
  success: Suggestion,
  failure: ToolFailure
})

/**
 * `tide_posted_reject`: a candidate post that is not what the suggestion became; never matched again.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const PostedReject = Tool.make("tide_posted_reject", {
  description: "Reject a candidate post for a suggestion: it is not what the suggestion became.",
  parameters: Schema.Struct({ id: SuggestionIdParam, postId: XPostIdParam }),
  success: Suggestion,
  failure: ToolFailure
})
