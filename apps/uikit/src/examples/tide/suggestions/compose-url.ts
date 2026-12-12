import type { XPostId } from "../../domain/Ids.ts"
import type { SuggestionKind } from "../../domain/suggestions/Kinds.ts"

/**
 * Where "Open on X" goes. A reply opens the post it answers, so it is typed there by hand from the angle; a quote
 * opens X's composer with the text and the quoted post; anything else opens the composer with the text. X posts
 * nothing until the user does.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const composeUrl = (kind: SuggestionKind, text: string, targetPostId: XPostId | null): string => {
  if ((kind === "reply" || kind === "mentionReply") && targetPostId !== null) {
    return `https://x.com/i/status/${targetPostId}`
  }
  const params = new URLSearchParams({ text })
  if (kind === "quote" && targetPostId !== null) {
    params.set("url", `https://x.com/i/status/${targetPostId}`)
  }
  return `https://x.com/intent/post?${params.toString()}`
}
