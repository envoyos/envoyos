/**
 * Inbox messages and their delivery history.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

const otherFields = [Schema.Record(Schema.String, Schema.Unknown)] as const

/**
 * The inbox folders. `unread` holds only messages the owner has not opened.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Folder = Schema.Literals(["all", "unread"])

/**
 * An inbox folder.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Folder = typeof Folder.Type

/**
 * One inbox message, with its content beside its state. `status` is `Unread` or `Read`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Notice = Schema.StructWithRest(
  Schema.Struct({
    id: Schema.String,
    title: Schema.String,
    status: Schema.String,
    summary: Schema.optional(Schema.String),
    app: Schema.optional(Schema.String),
    updated: Schema.optional(Schema.Number),
    resource: Schema.optional(Schema.Unknown)
  }),
  otherFields
)

/**
 * A decoded inbox message.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Notice = typeof Notice.Type

/**
 * One page of the inbox, newest first. `next` is the cursor of the following page, or `null` on the last page.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface InboxPage {
  readonly items: ReadonlyArray<Notice>
  readonly next: string | null
}

/**
 * One delivery attempt of a message to a channel. A message with no channel stays in the inbox only.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Delivery = Schema.StructWithRest(
  Schema.Struct({
    id: Schema.optional(Schema.String),
    channel: Schema.optional(Schema.NullOr(Schema.String)),
    label: Schema.optional(Schema.NullOr(Schema.String)),
    state: Schema.optional(Schema.NullOr(Schema.String)),
    reason: Schema.optional(Schema.NullOr(Schema.String)),
    at: Schema.Number,
    due: Schema.optional(Schema.NullOr(Schema.Number)),
    finished: Schema.optional(Schema.NullOr(Schema.Number))
  }),
  otherFields
)

/**
 * A decoded delivery attempt.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Delivery = typeof Delivery.Type
