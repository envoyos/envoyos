import type { SuggestionId, UserId } from "@envoyos/tide-domain/Ids"
import { postUrl } from "@envoyos/tide-domain/notifications/Messages"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { effectiveDraft, isOpen } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { matchMessage } from "@envoyos/tide-domain/telegram/Messages"
import * as ChatUi from "effect/chat/ChatUi"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Accounts } from "../accounts/Accounts.ts"
import { Notifications } from "../notifications/Notifications.ts"
import { PostCards } from "../posts/PostCards.ts"
import { Suggestions } from "../suggestions/Suggestions.ts"

/**
 * Asks the owner about matches still unsure after judging, including when models are off.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class MatchAsk extends Context.Service<MatchAsk, {
  readonly send: (userId: UserId, suggestionId: SuggestionId) => Effect.Effect<void>
}>()("@envoyos/tide-server/MatchAsk") {
  static readonly layer = Layer.effect(
    MatchAsk,
    Effect.gen(function*() {
      const accounts = yield* Accounts
      const suggestions = yield* Suggestions
      const posts = yield* PostCards
      const notifications = yield* Notifications

      const send = Effect.fn("MatchAsk.send")(function*(userId: UserId, suggestionId: SuggestionId) {
        // A capture or the owner may have settled the match while the model was answering.
        const { suggestion } = yield* suggestions.get(userId, suggestionId)
        if (!isOpen(suggestion.status) || suggestion.match?.confidence !== "unsure") return
        const candidates = suggestion.match.candidates ?? []
        if (candidates.length === 0) return

        const account = yield* accounts.get(userId, suggestion.accountId)
        const cards = yield* posts.cards(userId, candidates.map(({ postId }) => postId))
        for (const { postId } of candidates) {
          const card = cards.get(postId)
          if (card === undefined) continue
          yield* notifications.send(userId, {
            kind: "match",
            key: `match:${suggestionId}:${postId}`,
            accountId: account.id,
            markdown: matchMessage({
              account: account.handle,
              posted: card.post.text,
              kept: textOf(effectiveDraft(suggestion))
            }),
            actions: [ChatUi.linkButton({ label: "Open post", url: postUrl(postId) })],
            buttons: [
              { label: "Yes", action: { _tag: "matchYes", suggestionId, postId } },
              { label: "No", action: { _tag: "matchNo", suggestionId, postId } }
            ]
          })
        }
      }, (effect) =>
        effect.pipe(Effect.catchTags({
          NotFound: () => Effect.void,
          Unavailable: (error) => Effect.logWarning("The match question couldn't be sent", error)
        })))

      return MatchAsk.of({ send })
    })
  )
}
