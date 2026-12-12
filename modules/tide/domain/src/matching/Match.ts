/**
 * Matching a post an account made back to the suggestion it came from: by the post it answers (a reply's target, a
 * quote's), else by its text (a post, a thread's first parts, an article's title). A text match short of sure, or two
 * suggestions alike, waits for the owner to confirm or reject it; a rejected pair is never offered again.
 *
 * @since 0.0.1
 */
import * as Duration from "effect/Duration"
import * as Schema from "effect/Schema"
import type { SuggestionId } from "../Ids.ts"
import { XPostId } from "../Ids.ts"
import { type Draft, textOf } from "../suggestions/Draft.ts"
import type { SuggestionKind } from "../suggestions/Kinds.ts"
import { similarity } from "./Similarity.ts"

/**
 * How a suggestion was matched to its post: by the post it answers (`target`, `quote`), by its text (`thread`,
 * `text`), or by the owner saying so (`owner`). `similarity` is the texts' (kept for information on a target match).
 * An `unsure` match keeps the posts it could be, for the owner to confirm or reject.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Match = Schema.Struct({
  by: Schema.Literals(["target", "quote", "thread", "text", "owner"]),
  similarity: Schema.NullOr(Schema.Number),
  confidence: Schema.Literals(["sure", "unsure"]),
  candidates: Schema.optionalKey(Schema.Array(Schema.Struct({ postId: XPostId, similarity: Schema.Number })))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Match = typeof Match.Type

/**
 * Which suggestions a post may match (made up to 30 days before it, or up to 10 minutes after), and the similarity
 * each kind needs to be sure or unsure.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const MATCHING = {
  window: Duration.days(30),
  lead: Duration.minutes(10),
  post: { sure: 0.8, unsure: 0.5 },
  thread: { first: 0.6, sure: 0.8, rest: 0.6 },
  article: { sure: 0.7, unsure: 0.5 }
} as const

/**
 * A post one of the user's accounts made: its text as X shows it, what it replies to or quotes, its article's title,
 * when (epoch milliseconds), and the account's own replies under it (a thread's later parts), oldest first.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface OwnPost {
  readonly id: XPostId
  readonly text: string
  readonly replyTo: XPostId | null
  readonly quoteOf: XPostId | null
  readonly articleTitle: string | null
  readonly at: number
  readonly chain: ReadonlyArray<string>
}

/**
 * A suggestion a post may have come from: its effective draft, the post it answers, when it was made, and whether the
 * owner already said it was posted (with no post yet).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Candidate {
  readonly id: SuggestionId
  readonly kind: SuggestionKind
  readonly draft: Draft
  readonly targetPostId: XPostId | null
  readonly createdAt: number
  readonly postedWithoutPost: boolean
}

/**
 * What a post matched: one suggestion, surely; suggestions it may have come from, each with its similarity; or none.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Verdict =
  | { readonly _tag: "Sure"; readonly id: SuggestionId; readonly match: Match }
  | {
    readonly _tag: "Unsure"
    readonly candidates: ReadonlyArray<{ readonly id: SuggestionId; readonly similarity: number }>
  }
  | { readonly _tag: "None" }

interface Scored {
  readonly candidate: Candidate
  readonly by: Match["by"]
  readonly similarity: number
  readonly sure: boolean
}

// How `post` matches one candidate by its own kind's rule, or undefined when it doesn't.
const scoreOf = (post: OwnPost, candidate: Candidate): Scored | undefined => {
  const { draft } = candidate
  const scored = (by: Match["by"], score: number, sure: boolean) => ({ candidate, by, similarity: score, sure })
  switch (draft.kind) {
    case "reply":
    case "mentionReply":
      return post.replyTo !== null && post.replyTo === candidate.targetPostId
        ? scored("target", similarity(textOf(draft), post.text), true)
        : undefined
    case "quote":
      return post.quoteOf !== null && post.quoteOf === candidate.targetPostId
        ? scored("quote", similarity(draft.text, post.text), true)
        : undefined
    case "post": {
      if (post.replyTo !== null || post.quoteOf !== null) return undefined
      const score = similarity(draft.text, post.text)
      return score < MATCHING.post.unsure ? undefined : scored("text", score, score >= MATCHING.post.sure)
    }
    case "thread": {
      if (post.replyTo !== null) return undefined
      const score = similarity(draft.parts[0]!.text, post.text)
      if (score < MATCHING.thread.first) return undefined
      const second = draft.parts[1]
      const chained = second !== undefined && post.chain[0] !== undefined &&
        similarity(second.text, post.chain[0]) >= MATCHING.thread.rest
      return scored("thread", score, score >= MATCHING.thread.sure || chained)
    }
    case "article": {
      if (post.articleTitle === null) return undefined
      const score = similarity(draft.title, post.articleTitle)
      return score < MATCHING.article.unsure ? undefined : scored("text", score, score >= MATCHING.article.sure)
    }
    default:
      // A video or an image to make is posted in a shape no text matches: only the owner says it was posted.
      return undefined
  }
}

// Better first: a higher similarity, then the newer suggestion.
const byStrength = (a: Scored, b: Scored) =>
  b.similarity - a.similarity || b.candidate.createdAt - a.candidate.createdAt

const sure = (scored: Scored): Verdict => ({
  _tag: "Sure",
  id: scored.candidate.id,
  match: { by: scored.by, similarity: scored.similarity, confidence: "sure" }
})

/**
 * Which suggestion `post` came from, if any. `rejected` holds the pairs the owner refused, as
 * `"<suggestionId> <postId>"`.
 *
 * - A reply or a quote of a suggestion's target is sure, whatever its words; the best of several wins.
 * - Otherwise one text match is sure or unsure by its kind's thresholds; two or more are unsure together, unless one
 *   of them is a sure match the owner already said was posted.
 *
 * **Example** (A reply in other words)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { SuggestionId, XPostId } from "@envoyos/tide-domain/Ids"
 * import { matchOf } from "@envoyos/tide-domain/matching/Match"
 *
 * const target = XPostId.make("42")
 * const verdict = matchOf(
 *   { id: XPostId.make("43"), text: "We do this too", replyTo: target, quoteOf: null, articleTitle: null, at: 60_000, chain: [] },
 *   [{
 *     id: SuggestionId.make("suggestion_01m9d3xr80f8dr5gymwqvafe69"),
 *     kind: "reply",
 *     draft: { kind: "reply", angle: "Share how the team handles retries" },
 *     targetPostId: target,
 *     createdAt: 0,
 *     postedWithoutPost: false
 *   }],
 *   new Set()
 * )
 * assert.strictEqual(verdict._tag, "Sure")
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const matchOf = (
  post: OwnPost,
  candidates: ReadonlyArray<Candidate>,
  rejected: ReadonlySet<string>
): Verdict => {
  const window = Duration.toMillis(MATCHING.window)
  const lead = Duration.toMillis(MATCHING.lead)
  const scored = candidates
    .filter((candidate) =>
      candidate.createdAt - lead <= post.at && post.at <= candidate.createdAt + window &&
      !rejected.has(`${candidate.id} ${post.id}`)
    )
    .flatMap((candidate) => scoreOf(post, candidate) ?? [])
    .sort(byStrength)

  const targeted = scored.find((each) => each.by === "target" || each.by === "quote")
  if (targeted !== undefined) return sure(targeted)

  const [best] = scored
  if (best === undefined) return { _tag: "None" }
  if (scored.length === 1) {
    return best.sure
      ? sure(best)
      : { _tag: "Unsure", candidates: [{ id: best.candidate.id, similarity: best.similarity }] }
  }

  const said = scored.filter((each) => each.sure && each.candidate.postedWithoutPost)
  if (said.length === 1) return sure(said[0]!)
  return {
    _tag: "Unsure",
    candidates: scored.map((each) => ({ id: each.candidate.id, similarity: each.similarity }))
  }
}
