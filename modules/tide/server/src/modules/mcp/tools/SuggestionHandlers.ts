import { ToolCaller } from "@envoyos/tide-domain/tools/Caller"
import { shortSuggestion } from "@envoyos/tide-domain/tools/Shapes"
import {
  PostedConfirm,
  PostedReject,
  SuggestionsCreate,
  SuggestionsFeedback,
  SuggestionsList,
  SuggestionsUpdate,
  SuggestionsWithdraw
} from "@envoyos/tide-domain/tools/SuggestionTools"
import * as Toolkit from "effect/ai/Toolkit"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { Accounts } from "../../accounts/Accounts.ts"
import { Conversations } from "../../ask/Conversations.ts"
import { Cycles } from "../../cycles/Cycles.ts"
import { Posting } from "../../suggestions/Posting.ts"
import { SuggestionFeedback } from "../../suggestions/SuggestionFeedback.ts"
import { Suggestions } from "../../suggestions/Suggestions.ts"
import { References } from "../References.ts"

/** Feedback without a cycle to start from looks this far back. */
const FEEDBACK_WITHOUT_CYCLE = Duration.days(7)

/**
 * `tide_suggestions_list` and `tide_suggestions_feedback`, the suggestion group's reads.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SuggestionReads = Toolkit.make(
  SuggestionsList.addDependency(ToolCaller),
  SuggestionsFeedback.addDependency(ToolCaller)
)

/**
 * Creating, revising and withdrawing suggestions, and settling unsure matches.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SuggestionWrites = Toolkit.make(
  SuggestionsCreate.addDependency(ToolCaller),
  SuggestionsUpdate.addDependency(ToolCaller),
  SuggestionsWithdraw.addDependency(ToolCaller),
  PostedConfirm.addDependency(ToolCaller),
  PostedReject.addDependency(ToolCaller)
)

const SuggestionTools = Toolkit.merge(SuggestionReads, SuggestionWrites)

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SuggestionHandlers = SuggestionTools.toLayer(Effect.gen(function*() {
  const suggestions = yield* Suggestions
  const feedback = yield* SuggestionFeedback
  const posting = yield* Posting
  const cycles = yield* Cycles
  const accounts = yield* Accounts
  const references = yield* References
  const conversations = yield* Conversations

  return SuggestionTools.of({
    tide_suggestions_create: Effect.fnUntraced(function*({ account, dryRun, ...input }) {
      const caller = yield* ToolCaller
      const { id } = yield* references.account(caller.userId, account)
      // In a conversation started to repurpose a post, what Ask writes repurposes it.
      const thread = caller.origin.kind === "ask"
        ? yield* conversations.thread(caller.userId, caller.origin.conversationId).pipe(Effect.orDie)
        : undefined
      const subject = thread?.conversation.intent === "repurpose" ? thread.conversation.subject : null
      const links = subject?._tag === "Post"
        ? [...(input.links ?? []), { type: "repurposes" as const, id: subject.postId }]
        : input.links
      return yield* suggestions.create(
        caller.userId,
        caller.origin,
        { ...input, account: id, ...(links === undefined ? {} : { links }) },
        { dryRun: dryRun ?? false }
      )
    }),
    tide_suggestions_update: Effect.fnUntraced(function*({ id, ...changes }) {
      const caller = yield* ToolCaller
      return yield* suggestions.update(caller.userId, caller.origin, id, changes)
    }),
    tide_suggestions_withdraw: Effect.fnUntraced(function*({ id, why }) {
      const caller = yield* ToolCaller
      return yield* suggestions.withdraw(caller.userId, caller.origin, id, why)
    }),
    tide_suggestions_list: Effect.fnUntraced(function*({ account, cycle, detail, ...query }) {
      const { userId } = yield* ToolCaller
      const found = account === undefined ? undefined : (yield* references.account(userId, account)).id
      const page = yield* suggestions.list(userId, { ...query, account: found, cycle })
      if (detail === "full") return page
      const handles = new Map(
        (yield* accounts.list(userId, { archived: true })).map((each) => [each.id as string, each.handle])
      )
      return {
        items: page.items.map((suggestion) => shortSuggestion(suggestion, handles.get(suggestion.accountId) ?? "")),
        nextPageToken: page.nextPageToken
      }
    }),
    tide_suggestions_feedback: Effect.fnUntraced(function*({ account, since }) {
      const caller = yield* ToolCaller
      const found = account === undefined ? undefined : (yield* references.account(caller.userId, account)).id
      // The running cycle's own `since`, so feedback covers exactly what it is looking at.
      const cycleId = caller.origin.kind === "cycle" ? caller.origin.cycleId : undefined
      const running = cycleId === undefined
        ? null
        : (yield* cycles.list(caller.userId, 1)).find((cycle) => cycle.id === cycleId) ?? null
      const from = since ?? running?.since ??
        DateTime.subtractDuration(yield* DateTime.now, FEEDBACK_WITHOUT_CYCLE)
      return yield* feedback.feedback(caller.userId, { account: found, since: from })
    }),
    tide_posted_confirm: Effect.fnUntraced(function*({ id, postId, why }) {
      const caller = yield* ToolCaller
      return yield* posting.confirmPost(caller.userId, caller.origin, id, postId, why)
    }),
    tide_posted_reject: Effect.fnUntraced(function*({ id, postId }) {
      const caller = yield* ToolCaller
      return yield* posting.rejectPost(caller.userId, caller.origin, id, postId)
    })
  })
}))
