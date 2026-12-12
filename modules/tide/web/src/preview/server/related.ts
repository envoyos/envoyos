// What the mock API answers beside a new suggestion, as the server's `Related` reads it: the open suggestions and own
// posts that read alike, how old the post it answers is, and how many replies that post has.
import { Related } from "@envoyos/tide-domain/api/SuggestionsApi"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import { similarity } from "@envoyos/tide-domain/matching/Similarity"
import { type Draft, textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { ageLabel } from "@envoyos/tide-domain/suggestions/Kinds"
import { effectiveDraft, isOpen } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { World } from "../world/World.ts"

const ALIKE = 0.5
const LISTED = 5
const POSTED_WINDOW_MS = 60 * 86_400_000

const closest = <A extends { readonly similarity: number }>(items: ReadonlyArray<A>) =>
  items.filter((item) => item.similarity >= ALIKE).toSorted((a, b) => b.similarity - a.similarity).slice(0, LISTED)

/** The facts beside a suggestion of `draft` answering `targetPostId`, at `now`. */
export const relatedOf = (world: World, draft: Draft, targetPostId: XPostId | null, now: number): Related => {
  const text = textOf(draft)
  const target = targetPostId === null ? undefined : world.posts.get(targetPostId)?.card.post

  return new Related({
    similarOpen: closest(
      world.suggestions.flatMap(({ suggestion }) =>
        isOpen(suggestion.status)
          ? [{
            id: suggestion.id,
            kind: suggestion.kind,
            accountId: suggestion.accountId,
            similarity: similarity(text, textOf(effectiveDraft(suggestion)))
          }]
          : []
      )
    ),
    similarPosted: closest(
      [...world.posts.values()].flatMap(({ card: { post }, own }) =>
        own !== null && post.repostOf === null && now - post.createdAt.epochMilliseconds <= POSTED_WINDOW_MS
          ? [{ postId: post.id, accountId: own, at: post.createdAt, similarity: similarity(text, post.text) }]
          : []
      )
    ),
    targetAge: target === undefined ? null : ageLabel(now - target.createdAt.epochMilliseconds),
    targetReplies: target?.counts.replies ?? null
  })
}
