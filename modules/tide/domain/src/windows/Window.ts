/**
 * Reply windows: a fresh post by someone in one of the owner's circles, judged once, drafted and pinged while it is
 * young enough to answer well. Only a post that passes the gate reaches a model.
 *
 * @since 0.0.1
 */
import * as Duration from "effect/Duration"
import * as Schema from "effect/Schema"
import { AccountId, SuggestionId } from "../Ids.ts"
import { PostCard } from "../library/PostCard.ts"

/**
 * What became of a window: pinged, skipped (the gate, the model, or a failure), over the pings cap or the budget, or
 * held by quiet hours or a pause.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const WindowDecision = Schema.Literals(["ping", "skip", "over_cap", "quiet"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type WindowDecision = typeof WindowDecision.Type

/**
 * A post older than this when a capture first shows it opens no window.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const WINDOW_MAX_AGE = Duration.minutes(30)

/**
 * How long after the post a reply still lands well: Home counts down to it.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const WINDOW_TARGET_AGE = Duration.hours(2)

/**
 * Why a gate stops a fresh post before any model is asked.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type GateReason = "tooOld" | "isReply" | "notInCircle" | "replyNever" | "answered" | "pingsOff"

/**
 * Why a fresh post opens no window, checked before any model is asked; `null` when it may. Their replies open none,
 * and neither does anyone outside a circle or marked never to reply to.
 *
 * **Example** (A careful person's fresh post passes)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { windowGate } from "@envoyos/tide-domain/windows/Window"
 *
 * const gate = windowGate({
 *   postAgeMs: 60_000,
 *   isReply: false,
 *   circle: "peers",
 *   reply: "careful",
 *   alreadyAnswered: false,
 *   pingsOn: true
 * })
 * assert.strictEqual(gate, null)
 * ```
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export const windowGate = (input: {
  readonly postAgeMs: number
  readonly isReply: boolean
  readonly circle: string | null
  readonly reply: "never" | "careful" | "always" | null
  readonly alreadyAnswered: boolean
  readonly pingsOn: boolean
}): GateReason | null => {
  if (input.postAgeMs >= Duration.toMillis(WINDOW_MAX_AGE)) return "tooOld"
  if (input.isReply) return "isReply"
  if (input.circle === null) return "notInCircle"
  if (input.reply === "never") return "replyNever"
  if (input.alreadyAnswered) return "answered"
  if (!input.pingsOn) return "pingsOff"
  return null
}

/**
 * An open window: pinged, its suggestion still open. Home counts down to `closesAt` (the post's time plus
 * `WINDOW_TARGET_AGE`), then to the suggestion's `expiresAt`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class OpenWindow extends Schema.Class<OpenWindow>("@envoyos/tide-domain/windows/Window/OpenWindow")({
  accountId: AccountId,
  post: PostCard,
  suggestionId: SuggestionId,
  seenAt: Schema.DateTimeUtc,
  pingedAt: Schema.DateTimeUtc,
  closesAt: Schema.DateTimeUtc,
  expiresAt: Schema.DateTimeUtc
}) {}
