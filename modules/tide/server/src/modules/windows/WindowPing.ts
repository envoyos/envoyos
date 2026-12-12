import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { openInX, windowPingMessage } from "@envoyos/tide-domain/notifications/Messages"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import type { XPost } from "@envoyos/tide-domain/x/XPost"
import type { XUser } from "@envoyos/tide-domain/x/XUser"
import * as ChatUi from "effect/chat/ChatUi"
import type * as DateTime from "effect/DateTime"
import type { Message } from "../notifications/Notifications.ts"

/**
 * The suggested reply and actions for a fresh post in a circle.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const windowPing = (input: {
  readonly account: Account
  readonly author: XUser
  readonly post: XPost
  readonly suggestion: Suggestion
  readonly closesAt: DateTime.Utc
  readonly now: DateTime.Utc
}): Message => {
  const angle = input.suggestion.draft.kind === "reply" ? input.suggestion.draft.angle : textOf(input.suggestion.draft)
  const { expiresAt: windowEnds, id: suggestionId } = input.suggestion
  const open = openInX(input.suggestion)
  return {
    kind: "replyWindow",
    key: `window:${input.account.id}:${input.post.id}`,
    accountId: input.account.id,
    markdown: windowPingMessage({
      account: input.account.handle,
      author: input.author.handle,
      text: input.post.text,
      angle,
      minutesLeft: Math.max(0, Math.round((input.closesAt.epochMilliseconds - input.now.epochMilliseconds) / 60_000))
    }),
    actions: open === null ? [] : [ChatUi.linkButton({ label: "Open in X", url: open })],
    buttons: [
      { label: "Another angle", action: { _tag: "windowAnother", suggestionId }, windowEnds },
      { label: "Keep", action: { _tag: "windowKeep", suggestionId }, windowEnds },
      { label: "Skip", action: { _tag: "windowSkip", suggestionId }, windowEnds }
    ]
  }
}
