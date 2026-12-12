/**
 * Ask's angles: two or three ways to answer a post (a reply, a quote, a post or a thread), each with why it works,
 * shown as cards the owner uses, keeps or edits; and the events that carry them and memory proposals to the web.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { MemoryEntry } from "../memory/Memory.ts"
import type { Draft } from "../suggestions/Draft.ts"

const Text = (max: number) => Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(max))

/**
 * What kind of post an angle is.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AngleKind = Schema.Literals(["reply", "quote", "post", "thread"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AngleKind = typeof AngleKind.Type

/**
 * An angle as the model writes it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AngleInput = Schema.Struct({
  kind: AngleKind.annotate({ description: "reply or quote answer the post; post and thread stand alone." }),
  text: Text(4000).annotate({ description: "The ready text, in the owner's voice; a thread's first post." }),
  parts: Schema.optionalKey(
    Schema.Array(Text(4000)).check(Schema.isMinLength(2), Schema.isMaxLength(25)).annotate({
      description: "A thread's posts in order, the first being text. Only for a thread."
    })
  ),
  why: Text(300).annotate({ description: "One line on why this angle works for this account." })
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AngleInput = typeof AngleInput.Type

/**
 * An angle as stored and shown: its id is `<toolCallId>:<index>`, so keeping it reads it from the stored call.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Angle = Schema.Struct({ id: Schema.String, ...AngleInput.fields })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Angle = typeof Angle.Type

/**
 * The name of the AG-UI `CUSTOM` event that shows angles.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const ANGLES_EVENT = "tide.angles"

/**
 * The angles one `angles_show` call showed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AnglesEvent = Schema.Struct({ toolCallId: Schema.String, angles: Schema.Array(Angle) })

/**
 * The name of the AG-UI `CUSTOM` event that asks "Save this?" of a memory proposal.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const MEMORY_EVENT = "tide.memoryProposal"

/**
 * A memory Ask proposed, waiting for the owner.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryProposalEvent = Schema.Struct({ entry: MemoryEntry })

/**
 * The draft an angle becomes: a reply's angle is its first 280 characters with the whole as its ready text; a thread
 * needs two posts, so one sent without them is a post.
 *
 * **Example** (A reply)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { draftOfAngle } from "@envoyos/tide-domain/ask/Angles"
 *
 * const draft = draftOfAngle({ kind: "reply", text: "Same here.", why: "Agrees, then adds" })
 * assert.deepStrictEqual(draft, { kind: "reply", angle: "Same here.", text: "Same here." })
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const draftOfAngle = (angle: AngleInput): Draft => {
  switch (angle.kind) {
    case "reply":
      return { kind: "reply", angle: angle.text.slice(0, 280).trim(), text: angle.text }
    case "quote":
      return { kind: "quote", text: angle.text }
    case "post":
      return { kind: "post", text: angle.text }
    case "thread":
      return angle.parts === undefined
        ? { kind: "post", text: angle.text }
        : { kind: "thread", parts: angle.parts.map((text) => ({ text })) }
  }
}
