/**
 * What a Telegram button does. Telegram gives a button 63 bytes and sends them back from the phone, so a button carries
 * only a short random id; the server keeps the action behind it for its owner, with when it expires and, for a move,
 * whether it was used.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Schema from "effect/Schema"
import { AccountId, ConversationId, MemoryId, ReminderId, SuggestionId, XPostId } from "../Ids.ts"
import { SkipReason } from "../suggestions/Lifecycle.ts"

/**
 * An action behind a button: a reply window's Another angle, Keep and Skip; a reason to skip; a reminder's Posted,
 * +1 hour, Tomorrow and Skip; "Is this the post?" Yes and No; Undo of what a cycle learned; a proposal accepted or
 * rejected; an angle from a chat used, kept or asked again; and the morning brief's Ask and "Reply to @x".
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TelegramAction = Schema.Union([
  Schema.TaggedStruct("windowAnother", { suggestionId: SuggestionId }),
  Schema.TaggedStruct("windowKeep", { suggestionId: SuggestionId }),
  Schema.TaggedStruct("windowSkip", { suggestionId: SuggestionId }),
  Schema.TaggedStruct("skipBecause", { suggestionId: SuggestionId, reason: SkipReason }),
  Schema.TaggedStruct("reminderPosted", { reminderId: ReminderId }),
  Schema.TaggedStruct("reminderLater", { reminderId: ReminderId }),
  Schema.TaggedStruct("reminderTomorrow", { reminderId: ReminderId }),
  Schema.TaggedStruct("reminderSkip", { reminderId: ReminderId }),
  Schema.TaggedStruct("matchYes", { suggestionId: SuggestionId, postId: XPostId }),
  Schema.TaggedStruct("matchNo", { suggestionId: SuggestionId, postId: XPostId }),
  Schema.TaggedStruct("learnedUndo", { memoryId: MemoryId, was: Schema.Literals(["created", "promoted"]) }),
  Schema.TaggedStruct("memoryAccept", { memoryId: MemoryId }),
  Schema.TaggedStruct("memoryReject", { memoryId: MemoryId }),
  Schema.TaggedStruct("angleUse", {
    conversationId: ConversationId,
    angleId: Schema.String,
    accountId: Schema.optionalKey(AccountId)
  }),
  Schema.TaggedStruct("angleKeep", {
    conversationId: ConversationId,
    angleId: Schema.String,
    accountId: Schema.optionalKey(AccountId)
  }),
  Schema.TaggedStruct("angleAnother", { conversationId: ConversationId }),
  Schema.TaggedStruct("briefAsk", {}),
  Schema.TaggedStruct("briefReply", { accountId: AccountId, postId: XPostId })
]).annotate({ identifier: "@envoyos/tide-domain/telegram/Actions/TelegramAction" })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TelegramAction = typeof TelegramAction.Type

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TelegramActionTag = TelegramAction["_tag"]

/**
 * Each action's button id: two letters, so the longest callback data (`id`, a separator, a 12-character action id) is
 * 15 bytes of Telegram's 63.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const ACTION_BUTTONS = {
  windowAnother: "wa",
  windowKeep: "wk",
  windowSkip: "ws",
  skipBecause: "sb",
  reminderPosted: "rp",
  reminderLater: "rl",
  reminderTomorrow: "rt",
  reminderSkip: "rs",
  matchYes: "my",
  matchNo: "mn",
  learnedUndo: "lu",
  memoryAccept: "ma",
  memoryReject: "mr",
  angleUse: "au",
  angleKeep: "ak",
  angleAnother: "an",
  briefAsk: "ba",
  briefReply: "br"
} as const satisfies Record<TelegramActionTag, string>

/**
 * The length of an action's id: 12 characters of Crockford's base32, 60 random bits.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const ACTION_ID_LENGTH = 12

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

/**
 * An action id from 60 random bits (the first 8 bytes' top 60), one Crockford base32 character per 5 bits.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const actionIdFrom = (random: Uint8Array): string => {
  let bits = BigInt(0)
  for (const byte of random.slice(0, 8)) bits = (bits << BigInt(8)) | BigInt(byte)
  bits >>= BigInt(4)
  let id = ""
  for (let i = 0; i < ACTION_ID_LENGTH; i++) id += CROCKFORD[Number((bits >> BigInt(55 - i * 5)) & BigInt(31))]
  return id
}

/**
 * How long each action works. A reply window's buttons last as long as its suggestion, so `null` here: the server
 * gives them the suggestion's expiry when it makes them.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const ACTION_LIFETIME: Readonly<Record<TelegramActionTag, Duration.Duration | null>> = {
  windowAnother: null,
  windowKeep: null,
  windowSkip: null,
  skipBecause: Duration.hours(24),
  reminderPosted: Duration.hours(24),
  reminderLater: Duration.hours(24),
  reminderTomorrow: Duration.hours(24),
  reminderSkip: Duration.hours(24),
  matchYes: Duration.days(7),
  matchNo: Duration.days(7),
  learnedUndo: Duration.days(7),
  memoryAccept: Duration.days(30),
  memoryReject: Duration.days(30),
  angleUse: Duration.hours(24),
  angleKeep: Duration.hours(24),
  angleAnother: Duration.hours(24),
  briefAsk: Duration.hours(24),
  briefReply: Duration.hours(24)
}

/**
 * The actions that work once: every move. Asking again (Another, the brief's Ask) can be pressed as often as wanted.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const SINGLE_USE: ReadonlySet<TelegramActionTag> = new Set<TelegramActionTag>([
  "windowKeep",
  "windowSkip",
  "skipBecause",
  "reminderPosted",
  "reminderLater",
  "reminderTomorrow",
  "reminderSkip",
  "matchYes",
  "matchNo",
  "learnedUndo",
  "memoryAccept",
  "memoryReject",
  "angleUse",
  "angleKeep",
  "briefReply"
])

/**
 * When an action made at `now` stops working: its lifetime, or, for a reply window's, `windowEnds` (its suggestion's
 * expiry), else a day.
 *
 * **Example** (A reminder's button, made at noon)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as DateTime from "effect/DateTime"
 * import { actionExpiresAt } from "@envoyos/tide-domain/telegram/Actions"
 *
 * const at = actionExpiresAt(
 *   { _tag: "reminderLater", reminderId: "reminder_01h455vb4pex5vsknk084sn02q" as never },
 *   DateTime.makeUnsafe("2026-12-12T12:00:00Z"),
 *   null
 * )
 * assert.strictEqual(DateTime.formatIso(at), "2026-12-13T12:00:00.000Z")
 * ```
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export const actionExpiresAt = (
  action: TelegramAction,
  now: DateTime.Utc,
  windowEnds: DateTime.Utc | null
): DateTime.Utc => {
  const lifetime = ACTION_LIFETIME[action._tag]
  if (lifetime !== null) return DateTime.addDuration(now, lifetime)
  return windowEnds ?? DateTime.add(now, { hours: 24 })
}
