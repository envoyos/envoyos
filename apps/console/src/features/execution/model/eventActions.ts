/**
 * Copy of the replay action on one event.
 * @stability unstable
 * @since 0.0.1
 */
import type { RecordAction } from "../../../lib/recordAction.ts"
import type { Event } from "./event.ts"

/**
 * Replay retries the failed deliveries the owner reviewed first. The server skips completed effects.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const eventActions = {
  replay: { label: "Replay event", receipt: "Replay requested", danger: false, available: () => true }
} satisfies Record<string, RecordAction<Event>>
