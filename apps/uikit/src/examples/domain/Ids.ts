/**
 * Identifiers shared by the server, the web app, the extension and the MCP server.
 *
 * tide's own ids are TypeIDs: a lowercase prefix, an underscore and a base32 UUIDv7 (`account_01jd…`), so an id says
 * what it identifies and sorts by creation time. X's ids are its own numeric strings, branded apart so a post id is
 * never taken for a user id.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

/**
 * A TypeID string with the given prefix. Brand it per entity, so ids of different entities never mix.
 *
 * The suffix must encode an RFC 9562 UUID, as every id tide makes does: its 11th character carries the version (1 to
 * 8) and its 14th the variant (`10`). Any other suffix can't be turned into a UUID, so it is refused here, as
 * malformed, rather than failing deeper down.
 *
 * **Example** (An account id)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as Schema from "effect/Schema"
 * import { typeId } from "./Ids.ts"
 *
 * const is = Schema.is(typeId("account"))
 * assert.isTrue(is("account_01m9d3xr80f8dr5gymwqvafe69"))
 * assert.isFalse(is("person_01m9d3xr80f8dr5gymwqvafe69"))
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const typeId = (prefix: string) =>
  Schema.String.check(
    Schema.isPattern(
      new RegExp(`^${prefix}_[0-7][0-9a-hjkmnp-tv-z]{9}[2-9a-h][0-9a-hjkmnp-tv-z]{2}[89abrstv][0-9a-hjkmnp-tv-z]{12}$`)
    )
  )

/**
 * A person who signs in to tide with passkeys and owns X accounts, devices and everything captured or written for
 * them.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const UserId = typeId("user").pipe(
  Schema.brand("UserId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/UserId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type UserId = typeof UserId.Type

/**
 * An X account a user manages in tide.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const AccountId = typeId("account").pipe(
  Schema.brand("AccountId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/AccountId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type AccountId = typeof AccountId.Type

/**
 * A passkey that signs in to the web app.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const PasskeyId = typeId("passkey").pipe(
  Schema.brand("PasskeyId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/PasskeyId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type PasskeyId = typeof PasskeyId.Type

/**
 * A signed-in session: one browser on one device.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const SessionId = typeId("session").pipe(
  Schema.brand("SessionId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/SessionId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type SessionId = typeof SessionId.Type

/**
 * A device that calls tide with a bearer token: the extension, an agent's machine, a phone.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const DeviceId = typeId("device").pipe(
  Schema.brand("DeviceId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/DeviceId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type DeviceId = typeof DeviceId.Type

/**
 * One upload of captured X responses and UI events from the extension.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const CaptureId = typeId("capture").pipe(
  Schema.brand("CaptureId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/CaptureId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type CaptureId = typeof CaptureId.Type

/**
 * Someone on X that tide keeps a record of: an author, a mention, a follower.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const PersonId = typeId("person").pipe(
  Schema.brand("PersonId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/PersonId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type PersonId = typeof PersonId.Type

/**
 * A post, reply or quote that tide or the agent suggests, for a person to post by hand.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const SuggestionId = typeId("suggestion").pipe(
  Schema.brand("SuggestionId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/SuggestionId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type SuggestionId = typeof SuggestionId.Type

/**
 * A rebuild: stored captures read again by the current parser.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const RebuildId = typeId("rebuild").pipe(
  Schema.brand("RebuildId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/RebuildId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type RebuildId = typeof RebuildId.Type

/**
 * A scheduled Telegram reminder to post a suggestion.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const ReminderId = typeId("reminder").pipe(
  Schema.brand("ReminderId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/ReminderId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type ReminderId = typeof ReminderId.Type

/**
 * A one-time invite to join tide.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const InviteId = typeId("invite").pipe(
  Schema.brand("InviteId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/InviteId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type InviteId = typeof InviteId.Type

/**
 * An entry of a user's security log.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const AuditEventId = typeId("audit").pipe(
  Schema.brand("AuditEventId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/AuditEventId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type AuditEventId = typeof AuditEventId.Type

/**
 * An image tide keeps itself in object storage: a copy of the user's own post's image, or one drafted for a
 * suggestion.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const MediaId = typeId("media").pipe(
  Schema.brand("MediaId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/MediaId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type MediaId = typeof MediaId.Type

/**
 * One change in a suggestion's life: who moved it from what to what, when.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const SuggestionEventId = typeId("sevent").pipe(
  Schema.brand("SuggestionEventId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/SuggestionEventId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type SuggestionEventId = typeof SuggestionEventId.Type

/**
 * One thing tide knows about the user, an account, a person on X or a post: a fact, a preference, a lesson,
 * a brief field, an example or an idea.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const MemoryId = typeId("memory").pipe(
  Schema.brand("MemoryId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/MemoryId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type MemoryId = typeof MemoryId.Type

/**
 * One change in a memory entry's life: made, reinforced, edited, promoted, retired.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const MemoryEventId = typeId("mevent").pipe(
  Schema.brand("MemoryEventId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/MemoryEventId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type MemoryEventId = typeof MemoryEventId.Type

/**
 * One working session of the user's agent: it reads the context, suggests and learns.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const CycleId = typeId("cycle").pipe(
  Schema.brand("CycleId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/CycleId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type CycleId = typeof CycleId.Type

/**
 * An experiment on one account: one tag or time against another, run through the suggestions the cycle writes.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const ExperimentId = typeId("experiment").pipe(
  Schema.brand("ExperimentId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/ExperimentId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type ExperimentId = typeof ExperimentId.Type

/**
 * One conversation with Ask tide.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const ConversationId = typeId("conversation").pipe(
  Schema.brand("ConversationId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/ConversationId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type ConversationId = typeof ConversationId.Type

/**
 * One message in a conversation with Ask tide: the owner's, or one model round's.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const MessageId = typeId("message").pipe(
  Schema.brand("MessageId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/MessageId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type MessageId = typeof MessageId.Type

/**
 * A post's id on X (its numeric `rest_id`).
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const XPostId = Schema.String.check(Schema.isPattern(/^[0-9]{1,20}$/)).pipe(
  Schema.brand("XPostId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/XPostId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type XPostId = typeof XPostId.Type

/**
 * A user's id on X (its numeric `rest_id`), which stays the same when the handle changes.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const XUserId = Schema.String.check(Schema.isPattern(/^[0-9]{1,20}$/)).pipe(
  Schema.brand("XUserId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/XUserId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type XUserId = typeof XUserId.Type

/**
 * A client-generated UUID that makes a write idempotent: the same request id returns the first result, so the
 * extension can retry an upload without storing it twice.
 *
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export const RequestId = Schema.String.check(Schema.isUUID()).pipe(
  Schema.brand("RequestId"),
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Ids/RequestId" })
)

/**
 * @stability unstable
 * @category ids
 * @since 0.0.1
 */
export type RequestId = typeof RequestId.Type
