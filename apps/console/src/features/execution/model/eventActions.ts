/**
 * Copy of the replay action on one event.
 * @stability unstable
 * @since 0.0.1
 */
import type { RecordAction } from "../../../lib/recordAction.ts"
import type { Delivery, Event } from "./event.ts"

/**
 * Send an event again. The server retries only the deliveries that failed.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const eventActions = {
  replay: {
    label: "Send again",
    question: "Send this event again?",
    receipt: "Event sent again",
    danger: false,
    available: () => true
  }
} satisfies Record<string, RecordAction<Event>>

/**
 * The subscribers that did not get an event, which are the ones the server sends it to again.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const undelivered = (deliveries: ReadonlyArray<Pick<Delivery, "subscriber" | "state">>) =>
  deliveries.flatMap(({ subscriber, state }) => state === "failed" || state === "quarantined" ? [subscriber] : [])
