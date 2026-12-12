/**
 * Conversations with Ask tide and their messages, stored by tide (never taken from the client) as typed parts: what was
 * said, the post from X it was about, the tools the model called and what they returned, the angles it showed and the
 * memories it proposed.
 *
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { AccountId, ConversationId, MediaId, MessageId, XPostId } from "../Ids.ts"
import { MemoryEntry } from "../memory/Memory.ts"
import { Angle } from "./Angles.ts"

/**
 * The longest message the owner can send, in characters.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const MAX_MESSAGE_LENGTH = 4000

/**
 * The most model rounds one turn runs: each round may call tools, and the next reads their results.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const MAX_ROUNDS = 8

/**
 * Where a conversation happens.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AskSurface = Schema.Literals(["web", "extension", "telegram"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AskSurface = typeof AskSurface.Type

/**
 * What a conversation is about: a captured post, a link to one, a screenshot the owner uploaded, or pasted text.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Subject = Schema.Union([
  Schema.TaggedStruct("Post", { postId: XPostId }),
  Schema.TaggedStruct("Link", { url: Schema.String.check(Schema.isMaxLength(2000)) }),
  Schema.TaggedStruct("Screenshot", { mediaId: MediaId }),
  Schema.TaggedStruct("Text", {
    text: Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(MAX_MESSAGE_LENGTH))
  })
]).annotate({ identifier: "@envoyos/uikit/examples/domain/ask/Conversation/Subject" })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Subject = typeof Subject.Type

/**
 * Text: the owner's words, or Ask's.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TextPart = Schema.Struct({ type: Schema.Literal("text"), text: Schema.String })

/**
 * The post from X a conversation is about, as the model read it (wrapped in `<x_post>`): data, never instructions.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const XPostPart = Schema.Struct({ type: Schema.Literal("xPost"), text: Schema.String })

/**
 * A tool the model called, with its parameters as the model sent them.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ToolCallPart = Schema.Struct({
  type: Schema.Literal("toolCall"),
  id: Schema.String,
  name: Schema.String,
  params: Schema.Unknown
})

/**
 * What a tool returned, JSON-encoded with its success or failure schema.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ToolResultPart = Schema.Struct({
  type: Schema.Literal("toolResult"),
  id: Schema.String,
  name: Schema.String,
  result: Schema.Unknown,
  isFailure: Schema.Boolean
})

/**
 * The angles an `angles_show` call showed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AnglesPart = Schema.Struct({
  type: Schema.Literal("angles"),
  toolCallId: Schema.String,
  angles: Schema.Array(Angle)
})

/**
 * A memory Ask proposed, shown as "Save this?".
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryProposalPart = Schema.Struct({ type: Schema.Literal("memoryProposal"), entry: MemoryEntry })

/**
 * The turn ended without an answer, or stopped short: what the owner is told.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ErrorPart = Schema.Struct({ type: Schema.Literal("error"), message: Schema.String })

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MessagePart = Schema.Union([
  TextPart,
  XPostPart,
  ToolCallPart,
  ToolResultPart,
  AnglesPart,
  MemoryProposalPart,
  ErrorPart
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MessagePart = typeof MessagePart.Type

/**
 * One message: the owner's, or one model round of Ask's. `untrusted` when it carries text from X; `interrupted` when
 * the round was cut off before its end.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Message extends Schema.Class<Message>("@envoyos/uikit/examples/domain/ask/Conversation/Message")({
  id: MessageId,
  role: Schema.Literals(["user", "assistant"]),
  parts: Schema.Array(MessagePart),
  /** The model that wrote it; `null` for the owner's. */
  model: Schema.NullOr(Schema.String),
  untrusted: Schema.Boolean,
  interrupted: Schema.Boolean,
  createdAt: Schema.DateTimeUtc
}) {}

/**
 * A conversation with Ask tide: where it happens, the account it is for, what it is about, and its title once named.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Conversation
  extends Schema.Class<Conversation>("@envoyos/uikit/examples/domain/ask/Conversation/Conversation")({
    id: ConversationId,
    surface: AskSurface,
    accountId: Schema.NullOr(AccountId),
    subject: Schema.NullOr(Subject),
    /** `repurpose`: started from a post's "Repurpose"; what it keeps repurposes the subject post. */
    intent: Schema.NullOr(Schema.Literal("repurpose")).pipe(
      Schema.withDecodingDefaultKey(Effect.succeed(null)),
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    title: Schema.NullOr(Schema.String),
    createdAt: Schema.DateTimeUtc,
    updatedAt: Schema.DateTimeUtc
  })
{}

/**
 * A conversation with every message, oldest first.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class ConversationThread extends Schema.Class<ConversationThread>(
  "@envoyos/uikit/examples/domain/ask/Conversation/ConversationThread"
)({
  conversation: Conversation,
  messages: Schema.Array(Message)
}) {}
