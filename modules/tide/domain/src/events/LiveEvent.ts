/**
 * Live events, streamed to the signed-in web app over Server-Sent Events (`GET /tide/events`). They are a wake-up,
 * not the record: the web app reads what changed again, and reads everything again after a reconnect, so a missed
 * event never leaves stale data.
 *
 * @since 0.0.1
 */
import * as Duration from "effect/Duration"
import * as Schema from "effect/Schema"
import { AccountId, CaptureId, MemoryId, ReminderId, SuggestionId, XPostId } from "../Ids.ts"
import { MemoryStatus } from "../memory/Memory.ts"
import { SuggestionStatus } from "../suggestions/Lifecycle.ts"

/**
 * How often the server sends a `Heartbeat`. A client that hears nothing for a few intervals treats the stream as
 * dropped: proxies can keep a dead connection open without ever closing it.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const heartbeatInterval = Duration.seconds(25)

/**
 * Every live event. Each is only ever sent to the user it is about.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LiveEvent = Schema.TaggedUnion({
  /** Sent every {@link heartbeatInterval}, so the client knows the stream is alive. */
  Heartbeat: { at: Schema.DateTimeUtc },
  Refresh: {},
  DevicePaired: {},
  /** A suggestion was made for one of the user's accounts, by the user or an agent. */
  SuggestionCreated: { accountId: AccountId, suggestionId: SuggestionId, status: SuggestionStatus },
  /** One of the user's suggestions changed: edited, kept, scheduled, skipped, restored, expired, posted. */
  SuggestionChanged: { accountId: AccountId, suggestionId: SuggestionId, status: SuggestionStatus },
  /** One of the user's captures was parsed; `accounts` are the user's accounts it held records of. */
  CaptureParsed: { captureId: CaptureId, accounts: Schema.Array(AccountId) },
  /** A post one of the user's accounts made was matched to the suggestion it came from. */
  SuggestionPosted: { accountId: AccountId, suggestionId: SuggestionId, postId: XPostId },
  /** A reminder of a scheduled suggestion went out on Telegram. */
  ReminderSent: { accountId: AccountId, suggestionId: SuggestionId, reminderId: ReminderId },
  /** One of the user's memory entries was made or changed: by them, their agent, or expiry. */
  MemoryChanged: { memoryId: MemoryId, status: MemoryStatus },
  /** Who waits for one of the user's accounts changed: a capture showed a reply either way, or the owner said done. */
  WaitingChanged: { accountId: AccountId },
  /** A fresh post by someone in a circle opened a reply window, with its suggestion. */
  WindowOpened: { accountId: AccountId, postId: XPostId, suggestionId: SuggestionId }
}).annotate({ identifier: "@envoyos/tide-domain/events/LiveEvent/LiveEvent" })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type LiveEvent = typeof LiveEvent.Type
