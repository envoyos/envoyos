/**
 * Page cursors over the event outbox: the position of the last event read, in the `event_page` order of occurred
 * time, then ID. A position stays valid after retention deletes the event it names.
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"

const Position = Schema.fromJsonString(Schema.Tuple([Schema.Int, Uuid]))

/**
 * The cursor for the event at `occurred` with `id`, in base64url.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const encode = (occurred: number, id: string) =>
  Buffer.from(Schema.encodeSync(Position)([occurred, id])).toString("base64url")

/**
 * Reads a cursor back as `[occurred, id]`. Fails with the schema error when it is not one `encode` made.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const decode = (cursor: string) =>
  Effect.suspend(() => Schema.decodeUnknownEffect(Position)(Buffer.from(cursor, "base64url").toString()))
