/**
 * The kinds of suggestion: what each is for, which answer someone else's post, and how long each stays worth posting.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Schema from "effect/Schema"

/**
 * What a suggestion is: a `reply` to a post, a `mentionReply` (answering someone who mentioned the account), a `post`,
 * a `thread`, a `quote`, a `videoIdea`, a `visual` (an image to make), or an `article`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SuggestionKind = Schema.Literals([
  "reply",
  "mentionReply",
  "post",
  "thread",
  "quote",
  "videoIdea",
  "visual",
  "article"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SuggestionKind = typeof SuggestionKind.Type

/**
 * Whether a suggestion of `kind` answers someone else's post (and so names it in `targetPostId`): replies, mention
 * replies and quotes.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const answersPost = (kind: SuggestionKind): boolean =>
  kind === "reply" || kind === "mentionReply" || kind === "quote"

/**
 * Whether a suggestion of `kind` is an original post of the account's (counted against its posts a day): not a reply.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isOriginal = (kind: SuggestionKind): boolean => kind !== "reply" && kind !== "mentionReply"

/**
 * One line per kind: when to use it, and what each draft field means. MCP descriptions, skills, docs and Ask read it.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const KIND_GUIDE: Readonly<Record<SuggestionKind, string>> = {
  reply: "A reply to targetPostId. angle: what to say, in one line; text: an optional ready reply.",
  mentionReply: "A reply to someone who mentioned or replied to the account (targetPostId). angle and optional text.",
  quote: "A quote of targetPostId. text: what the account adds; media: up to 4 images.",
  post: "An original post. text; media: up to 4 images.",
  thread: "A thread of 2 to 25 parts, each text with optional media. Part 1 must stand alone.",
  article: "An X article: a title and parts, each an optional heading and text.",
  videoIdea: "A video to record: hook (the first line said), beats (what happens, in order), optional length.",
  visual: "An image to make, then post: brief (what to make), optional caption and media once made."
}

/**
 * How long a kind stays worth posting: hours from when it is made (`now`), or from when its target was posted.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const DEFAULT_EXPIRY: Readonly<
  Record<SuggestionKind, { readonly from: "now" | "target"; readonly hours: number }>
> = {
  reply: { from: "target", hours: 24 },
  mentionReply: { from: "target", hours: 48 },
  quote: { from: "target", hours: 48 },
  post: { from: "now", hours: 7 * 24 },
  thread: { from: "now", hours: 14 * 24 },
  article: { from: "now", hours: 30 * 24 },
  videoIdea: { from: "now", hours: 30 * 24 },
  visual: { from: "now", hours: 30 * 24 }
}

/**
 * When a suggestion of `kind` made at `now` expires by default: its hours after its target was posted (`now` when the
 * target's time is unknown), or after `now`.
 *
 * **Example** (A reply to a post made 3 hours ago)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { expiryOf } from "@envoyos/tide-domain/suggestions/Kinds"
 * import * as DateTime from "effect/DateTime"
 *
 * const now = DateTime.makeUnsafe("2026-12-11T12:00:00Z")
 * const posted = DateTime.makeUnsafe("2026-12-11T09:00:00Z")
 * assert.strictEqual(DateTime.formatIso(expiryOf("reply", now, posted)), "2026-12-12T09:00:00.000Z")
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const expiryOf = (
  kind: SuggestionKind,
  now: DateTime.Utc,
  targetPostedAt: DateTime.Utc | null
): DateTime.Utc => {
  const { from, hours } = DEFAULT_EXPIRY[kind]
  return DateTime.addDuration(from === "target" ? targetPostedAt ?? now : now, Duration.hours(hours))
}

/**
 * A post's age in its largest whole unit: `"45m"`, `"3h"`, `"2d"`.
 *
 * **Example** (Fifty hours)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { ageLabel } from "@envoyos/tide-domain/suggestions/Kinds"
 *
 * assert.strictEqual(ageLabel(50 * 3_600_000), "2d")
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const ageLabel = (ms: number): string => {
  const minutes = Math.max(0, Math.floor(ms / 60_000))
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`
}
