/**
 * Who may make a memory entry active or retire it, and when: the owner always; the cycle agent on low-risk kinds, and
 * on preferences and lessons once about three consistent signals back them; the server's models and Ask only propose.
 *
 * @since 0.0.1
 */
import * as Duration from "effect/Duration"
import type { Author, Origin } from "../Origin.ts"
import type { MemoryKind, MemorySource, MemoryStatus } from "./Memory.ts"

/**
 * How many consistent signals a preference or lesson needs before the cycle agent may make it active.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const PROMOTE_AT = 3

/**
 * How long a proposal waits untouched before it expires.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const PROPOSED_TTL = Duration.days(30)

const isInferred = (kind: MemoryKind) => kind === "preference" || kind === "lesson"

/**
 * The status an entry gets when it arrives. The owner's entries are active; the cycle's are active when the owner
 * said them outright (`chat`) or when they are low risk (facts, ideas, examples), and its preferences and lessons
 * wait for {@link PROMOTE_AT} signals; a brief is the owner's to accept; models, Ask and the server only propose.
 *
 * **Example** (A lesson the cycle saw once waits)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { statusOnArrival } from "@envoyos/tide-domain/memory/Promotion"
 *
 * assert.strictEqual(statusOnArrival("cycle", "lesson", "skip", 1), "proposed")
 * assert.strictEqual(statusOnArrival("owner", "lesson", "owner", 1), "active")
 * ```
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export const statusOnArrival = (
  author: Author,
  kind: MemoryKind,
  source: MemorySource,
  seenCount: number
): MemoryStatus => {
  if (author === "owner") return "active"
  if (author !== "cycle" || kind === "brief") return "proposed"
  if (source === "chat" && kind !== "lesson") return "active"
  if (!isInferred(kind)) return "active"
  return seenCount >= PROMOTE_AT ? "active" : "proposed"
}

/**
 * Whether `author` may make a proposed entry active: allowed, refused until more signals back it, or the owner's
 * call alone.
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export const promotion = (
  entry: { readonly kind: MemoryKind; readonly seenCount: number },
  author: Author
):
  | { readonly _tag: "Allowed" }
  | { readonly _tag: "NotEnoughSignals"; readonly seenCount: number; readonly needed: number }
  | { readonly _tag: "OwnerOnly" } =>
{
  if (author === "owner") return { _tag: "Allowed" }
  if (author !== "cycle" || entry.kind === "brief") return { _tag: "OwnerOnly" }
  if (isInferred(entry.kind) && entry.seenCount < PROMOTE_AT) {
    return { _tag: "NotEnoughSignals", seenCount: entry.seenCount, needed: PROMOTE_AT }
  }
  return { _tag: "Allowed" }
}

/**
 * What `author` retiring `entry` does: retire it, or propose retiring it. An agent never retires what the owner
 * wrote, and the server's models and Ask only propose.
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export const retirement = (entry: { readonly author: Origin }, author: Author): "retire" | "propose" => {
  if (author === "owner") return "retire"
  if (author === "cycle" && entry.author.kind !== "owner") return "retire"
  return "propose"
}

/**
 * An entry's seen count after a reinforcing or contradicting signal: one more, or one less but never below 0.
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export const seenAfter = (seenCount: number, signal: "reinforce" | "contradict"): number =>
  signal === "reinforce" ? seenCount + 1 : Math.max(0, seenCount - 1)
