/** Example suggestions in the states the Suggestions pages switch between. Every one is invented. */
import { SuggestionId } from "../../examples/domain/Ids.ts"
import type { PostCard } from "../../examples/domain/library/PostCard.ts"
import type { Draft } from "../../examples/domain/suggestions/Draft.ts"
import type { SuggestionKind } from "../../examples/domain/suggestions/Kinds.ts"
import { Suggestion } from "../../examples/domain/suggestions/Suggestion.ts"
import type { PreviewImage } from "../../examples/tide/suggestions/draft-preview.tsx"
import type { MatchCandidate } from "../../examples/tide/suggestions/match-question.tsx"

import { ARTICLE, POST, POST_EDITED, QUOTE, REPLY, suggestion, THREAD, THREAD_LONG, VISUAL } from "./tide.ts"
import { ago, card, hours, LINK_POST, person, post, REPLY_POST, TEXT_POST, textOf } from "./x.ts"

/** A copy of another sample under its own id. */
const variant = (id: string, base: Suggestion, fields: Partial<ConstructorParameters<typeof Suggestion>[0]>) =>
  new Suggestion({ ...base, id: SuggestionId.make(`suggestion_01jf8zq3m27ab8c4d5e6f7g8h${id}`), ...fields })

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const MENTION_REPLY = suggestion("a", {
  kind: "mentionReply",
  draft: {
    kind: "mentionReply",
    angle: "Thank Lena, and say which of the three migration steps you'd do first if you started again.",
    text: "Thanks Lena. If I started again I'd do the error channel first, the rest follows from it."
  },
  why: "Lena replied under your post and her replies usually bring you new followers.",
  targetPostId: REPLY_POST.post.id,
  priority: "now",
  expiresAt: ago(-hours(5))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const VIDEO_IDEA = suggestion("b", {
  kind: "videoIdea",
  draft: {
    kind: "videoIdea",
    hook: "I deleted forty try/catch blocks in one afternoon.",
    beats: [
      "Show the old handler with its three nested try blocks.",
      "Cut to the typed version, the error channel on screen.",
      "End on the test that used to be flaky, now green."
    ],
    length: "45 seconds"
  },
  why: "Short videos about a before and after reach more of your followers than any text post.",
  suggestedAt: ago(-hours(8))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const POST_NOW = variant("c", POST, { priority: "now" })

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const POST_WEEK = variant("d", POST, { priority: "week" })

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const POST_KEPT = variant("e", POST, { status: "kept" })

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const POST_SCHEDULED = variant("f", POST, { status: "scheduled", scheduledAt: ago(-hours(20)) })

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const POST_WITHDRAWN = variant("g", POST, { status: "withdrawn" })

const own = person({ handle: "envoy_builds", name: "Envoy" })
const OWN_CANDIDATES: ReadonlyArray<PostCard> = [
  card(
    own,
    post(
      own,
      textOf(
        "Typed errors aren't about catching more bugs. They're about reading a function and knowing what can go wrong."
      )
    )
  ),
  card(
    own,
    post(own, textOf("Typed errors tell you what can go wrong before you call the function. That's the point."))
  )
]

/**
 * A post matched to captured ones, short of sure.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const POST_UNSURE = variant("h", POST, {
  match: {
    by: "text",
    similarity: 0.74,
    confidence: "unsure",
    candidates: OWN_CANDIDATES.map((candidate, index) => ({
      postId: candidate.post.id,
      similarity: index === 0 ? 0.74 : 0.58
    }))
  }
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const MATCH_CANDIDATES: ReadonlyArray<MatchCandidate> = OWN_CANDIDATES.map((candidate, index) => ({
  card: candidate,
  similarity: index === 0 ? 0.74 : 0.58
}))

/**
 * A thread at X's most: 25 posts.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const THREAD_25 = suggestion("j", {
  kind: "thread",
  draft: {
    kind: "thread",
    parts: Array.from({ length: 25 }, (_, index) => ({
      text: index === 0 ? "25 small lessons from a year of building in public." : `${index}. Lesson number ${index}.`
    }))
  },
  expiresAt: ago(-hours(48))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const POSTED = variant("k", POST, { status: "posted", postedAt: ago(hours(1)) })

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const SKIPPED = variant("m", REPLY, { status: "skipped" })

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const EXPIRED = variant("n", THREAD_LONG, { status: "expired" })

/**
 * One suggestion of each kind, in the order the kit lists them.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const KINDS: ReadonlyArray<readonly [SuggestionKind, string, Suggestion]> = [
  ["reply", "Reply", REPLY],
  ["mentionReply", "Mention reply", MENTION_REPLY],
  ["quote", "Quote", QUOTE],
  ["post", "Post", POST],
  ["thread", "Thread", THREAD],
  ["article", "Article", ARTICLE],
  ["videoIdea", "Video idea", VIDEO_IDEA],
  ["visual", "Visual", VISUAL]
]

/**
 * The post a reply, mention reply or quote answers, for the samples above.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const targetOf = (value: Suggestion): PostCard | null => {
  if (value.targetPostId === null) return null
  if (value.targetPostId === REPLY_POST.post.id) return REPLY_POST
  if (value.targetPostId === LINK_POST.post.id) return LINK_POST
  return TEXT_POST
}

/** What the owner wrote instead, per kind, for the "yours and the agent's" switch. */
export const OWNER_VERSIONS: Readonly<Record<SuggestionKind, Draft>> = {
  reply: { kind: "reply", angle: "Tell the story of the refactor where the error type caught what the tests missed." },
  mentionReply: {
    kind: "mentionReply",
    angle: "Thank Lena and ask what she'd cut first.",
    text: "Thanks Lena, what would you cut first?"
  },
  quote: { kind: "quote", text: "The reading list for anyone building agents in TypeScript." },
  post: POST_EDITED.yourDraft ?? POST.draft,
  thread: {
    kind: "thread",
    parts: [{ text: "Five things I'd tell myself before a first launch." }, { text: "1. Write the changelog first." }]
  },
  article: {
    kind: "article",
    title: "What I learned from reading my own feed for a month",
    parts: [{ heading: "The first line", text: "The posts I remembered had a number, a name or a mistake up front." }]
  },
  videoIdea: {
    kind: "videoIdea",
    hook: "Forty try/catch blocks gone in one afternoon.",
    beats: ["The old handler.", "The typed version.", "The green test."],
    length: "30 seconds"
  },
  visual: { kind: "visual", caption: "Signup, before and after.", brief: "Two phone screens: six steps, then two." }
}

export const VISUAL_IMAGES: ReadonlyArray<PreviewImage> = [
  { id: "visual-1", url: "https://picsum.photos/id/1015/1200/800" },
  { id: "visual-2", url: "https://picsum.photos/id/1025/1200/800" }
]
