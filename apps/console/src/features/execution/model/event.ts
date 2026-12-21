/**
 * The events the Events and Activity screens list.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

const otherFields = [Schema.Record(Schema.String, Schema.Unknown)] as const

/**
 * One published event. Payloads never leave the server, so only the resource reference is here.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Event = Schema.StructWithRest(
  Schema.Struct({
    id: Schema.String,
    app: Schema.String,
    name: Schema.String,
    occurred: Schema.Number,
    trace: Schema.String
  }),
  otherFields
)

/**
 * A decoded event.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Event = typeof Event.Type

/**
 * One page of events, newest first. `next` is the cursor of the following page, or `null` on the last page.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface EventsPage {
  readonly items: ReadonlyArray<Event>
  readonly next: string | null
}

/**
 * One subscriber's delivery of an event.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Delivery = Schema.StructWithRest(
  Schema.Struct({ subscriber: Schema.String, state: Schema.String }),
  otherFields
)

/**
 * A decoded delivery.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Delivery = typeof Delivery.Type
