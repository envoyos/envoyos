/**
 * What the owner's edits and skips say, as fixed codes a model reads from them and the server counts: a pattern seen
 * often enough becomes a proposed lesson in fixed words.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { Origin } from "../Origin.ts"
import { SkipReason } from "./Lifecycle.ts"

/**
 * What an edit changed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const EditChange = Schema.Literals([
  "shorter",
  "longer",
  "removedEmoji",
  "addedEmoji",
  "changedHook",
  "toneSofter",
  "toneSharper",
  "removedHashtags",
  "removedLinks",
  "simplerWords",
  "other"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type EditChange = typeof EditChange.Type

/**
 * What a model read from a skip or an edit, kept on its event.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Derived = Schema.Struct({
  by: Origin,
  reasons: Schema.optionalKey(Schema.Array(SkipReason).check(Schema.isMaxLength(3))),
  changes: Schema.optionalKey(Schema.Array(EditChange).check(Schema.isMaxLength(5)))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Derived = typeof Derived.Type

/**
 * The lesson a code seen again and again proposes, in fixed words; `other` proposes none.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const LESSON_TEXT: Readonly<Record<SkipReason | EditChange, string | null>> = {
  notMyVoice: "Drafts closer to this account's own voice.",
  wrongTopic: "Stay on this account's pillars.",
  wrongPerson: "Pick the people to answer more carefully for this account.",
  tooLate: "Suggest replies sooner, while the post is fresh.",
  alreadyDone: "Check what was already posted before suggesting it.",
  tooSalesy: "Less selling on this account.",
  tooLong: "Shorter drafts for this account.",
  factuallyWrong: "Check facts before drafting for this account.",
  notNow: null,
  shorter: "Shorter drafts for this account.",
  longer: "Fuller drafts for this account.",
  removedEmoji: "No emoji on this account.",
  addedEmoji: "An emoji or two suits this account.",
  changedHook: "Stronger first lines for this account.",
  toneSofter: "A softer tone on this account.",
  toneSharper: "A sharper tone on this account.",
  removedHashtags: "No hashtags on this account.",
  removedLinks: "Keep links out of drafts for this account.",
  simplerWords: "Simpler words on this account.",
  other: null
}
